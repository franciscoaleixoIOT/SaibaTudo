# -*- coding: utf-8 -*-
"""
Treinador local: leitura do JSONL, texto pelo template de chat, máscara só na resposta, pulo (nunca truncamento) e medição de tokens.
SEM GPU e SEM carregar o modelo: um tokenizador falso basta. Dois testes opcionais usam só CPU: o tokenizador real do Qwen3-4B (se já
estiver no cache local do Hugging Face) e um modelo MINÚSCULO de pesos aleatórios para a perda restrita à resposta.
"""
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _servicos as S  # noqa: E402,F401  (põe backend/retrain no sys.path)
import treinar_qlora_local as T  # noqa: E402


class TokFalso:
    """Uma palavra (ou marcador <|...|>, ou quebra de linha) = um token. Template no formato ChatML do Qwen."""
    pad_token_id = 0
    eos_token = "<|im_end|>"

    def __init__(self, aceita_thinking=True, pensamento_no_prompt=False):
        self.vocab, self.aceita, self.pensamento, self.chamadas = {}, aceita_thinking, pensamento_no_prompt, []

    def _pedacos(self, texto):
        import re
        return re.findall(r"<\|[a-z_]+\|>|\n|[^\s<]+|<", texto)

    def __call__(self, texto, add_special_tokens=False):
        return {"input_ids": [self.vocab.setdefault(p, len(self.vocab) + 1) for p in self._pedacos(texto)]}

    def apply_chat_template(self, mensagens, tokenize=False, add_generation_prompt=False, **kw):
        if kw and not self.aceita:
            raise TypeError("apply_chat_template() got an unexpected keyword argument 'enable_thinking'")
        self.chamadas.append(kw)
        texto = "".join(f"<|im_start|>{m['role']}\n{m['content']}<|im_end|>\n" for m in mensagens)
        if add_generation_prompt:
            texto += "<|im_start|>assistant\n" + ("<think>\n\n</think>\n\n" if self.pensamento else "")
        return texto


def msgs(resposta="A CBS é federal [oficial-ibs-cbs-iva-dual-001]", user="Pergunta: o que é a CBS ?"):
    return [{"role": "system", "content": "Você explica a reforma"}, {"role": "user", "content": user}, {"role": "assistant", "content": resposta}]


class Leitura(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="reforma-treino-"))

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def arquivo(self, texto):
        p = self.tmp / "d.jsonl"
        p.write_text(texto, encoding="utf-8")
        return p

    def test_le_messages_e_ignora_linha_em_branco(self):
        p = self.arquivo(json.dumps({"tipo": "conceito", "idioma": "pt-BR", "messages": msgs()}, ensure_ascii=False) + "\n\n" + json.dumps({"messages": msgs("Outra resposta")}) + "\n")
        linhas = T.ler_jsonl(p)
        self.assertEqual(len(linhas), 2)
        self.assertEqual(linhas[0]["messages"][2]["content"], "A CBS é federal [oficial-ibs-cbs-iva-dual-001]")

    def test_erra_alto_com_o_numero_da_linha(self):
        casos = {
            "linha 2: JSON inválido": json.dumps({"messages": msgs()}) + "\n{quebrado\n",
            "linha 1: esperava messages": json.dumps({"instruction": "x", "input": "y", "output": "z"}) + "\n",
            "linha 1: esperava messages com": json.dumps({"messages": msgs()[:2]}) + "\n",
            "linha 1: mensagem sem conteúdo": json.dumps({"messages": msgs(resposta="  ")}) + "\n",
            "nenhum exemplo": "\n\n",
        }
        for trecho, conteudo in casos.items():
            with self.assertRaises(ValueError) as e:
                T.ler_jsonl(self.arquivo(conteudo))
            self.assertIn(trecho, str(e.exception))

    def test_sha_e_ultimo_checkpoint(self):
        p = self.arquivo("abc")
        self.assertEqual(T.sha256_arquivo(p), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
        self.assertIsNone(T.ultimo_checkpoint(self.tmp))
        for n in ("checkpoint-25", "checkpoint-100", "checkpoint-50", "checkpoint-final", "final"):
            (self.tmp / n).mkdir()
        self.assertEqual(T.ultimo_checkpoint(self.tmp).name, "checkpoint-100")


class Mascara(unittest.TestCase):
    def test_perda_so_na_resposta_do_assistente(self):
        tok = TokFalso()
        ex, status, n_prompt, n_resp = T.codificar(tok, msgs(), max_length=200)
        self.assertEqual(status, "ok")
        prompt, resposta = T.textos_do_exemplo(tok, msgs())
        self.assertTrue(prompt.endswith("<|im_start|>assistant\n"))
        self.assertEqual(resposta, "A CBS é federal [oficial-ibs-cbs-iva-dual-001]<|im_end|>\n")
        p_ids, r_ids = tok(prompt)["input_ids"], tok(resposta)["input_ids"]
        self.assertEqual((n_prompt, n_resp), (len(p_ids), len(r_ids)))
        self.assertEqual(ex["input_ids"], p_ids + r_ids)                       # o prompt tem os mesmos ids da inferência
        self.assertEqual(ex["labels"][:n_prompt], [T.IGNORAR] * n_prompt)       # sistema, usuário e cabeçalho do assistente: sem perda
        self.assertEqual(ex["labels"][n_prompt:], r_ids)                        # a resposta e o fim de turno: com perda
        self.assertEqual(ex["attention_mask"], [1] * (n_prompt + n_resp))
        self.assertIn(tok.vocab["<|im_end|>"], ex["labels"][n_prompt:])         # o modelo aprende a parar
        self.assertTrue(all(k == {"enable_thinking": False} for k in tok.chamadas))

    def test_template_sem_enable_thinking(self):
        ex, status, *_ = T.codificar(TokFalso(aceita_thinking=False), msgs(), max_length=200)
        self.assertEqual(status, "ok")
        self.assertTrue(ex["labels"][-1] != T.IGNORAR)

    def test_template_que_poe_bloco_de_raciocinio_so_no_prompt(self):
        tok = TokFalso(pensamento_no_prompt=True)
        prompt, resposta = T.textos_do_exemplo(tok, msgs())
        self.assertTrue(prompt.endswith("<think>\n\n</think>\n\n"))              # o prompt é o do serviço, sem reescrita
        self.assertEqual(resposta, "A CBS é federal [oficial-ibs-cbs-iva-dual-001]<|im_end|>\n")

    def test_resposta_que_nao_cabe_e_pulada_nunca_truncada(self):
        tok = TokFalso()
        _, _, n_prompt, n_resp = T.codificar(tok, msgs(), max_length=10_000)
        justo = n_prompt + n_resp
        ex, status, *_ = T.codificar(tok, msgs(), max_length=justo)
        self.assertEqual((status, len(ex["input_ids"])), ("ok", justo))          # cabe exatamente: entra inteiro
        for limite in (justo - 1, n_prompt + 1):
            ex, status, *_ = T.codificar(tok, msgs(), max_length=limite)
            self.assertEqual((ex, status), (None, "resposta_cortada"))
        for limite in (n_prompt, n_prompt - 3):
            self.assertEqual(T.codificar(tok, msgs(), max_length=limite)[:2], (None, "prompt_nao_cabe"))

    def test_resposta_acima_do_teto_do_servico_e_pulada(self):
        tok = TokFalso()
        longa = msgs(resposta=" ".join(f"palavra{i}" for i in range(30)))
        self.assertEqual(T.codificar(tok, longa, max_length=10_000, max_resposta=29)[:2], (None, "resposta_acima_do_teto"))
        self.assertEqual(T.codificar(tok, longa, max_length=10_000, max_resposta=30)[1], "ok")
        self.assertEqual(T.codificar(tok, longa, max_length=10_000, max_resposta=0)[1], "ok")   # 0 desliga

    def test_preparar_conta_os_pulados_e_mede_todos(self):
        tok = TokFalso()
        linhas = [{"messages": msgs()}, {"messages": msgs(resposta=" ".join(["muito"] * 80))}, {"messages": msgs(user=" ".join(["contexto"] * 200))},
                  {"messages": msgs("Resposta curta")}]
        exemplos, stats, medidas = T.preparar(tok, linhas, max_length=60)
        self.assertEqual(dict(stats), {"ok": 2, "resposta_cortada": 1, "prompt_nao_cabe": 1})
        self.assertEqual((len(exemplos), len(medidas)), (2, 4))
        self.assertEqual(medidas[3][2], 2)  # "Resposta curta": 2 tokens de texto (sem o fim de turno)
        self.assertEqual(medidas[3][1], 4)
        for ex in exemplos:  # nenhum exemplo de treino termina sem o fim de turno: nada foi cortado
            self.assertEqual(ex["labels"][-2], tok.vocab["<|im_end|>"])
            self.assertLessEqual(len(ex["input_ids"]), 60)

    def test_relatorio_de_tokens(self):
        medidas = [(100, 10, 8), (200, 20, 18), (300, 30, 28), (400, 500, 498)]
        r = T.relatorio_tokens(medidas, limites=(250, 1000), max_resposta=420)
        self.assertEqual(r["prompt"], {"p50": 200, "p95": 400, "max": 400})
        self.assertEqual(r["resposta"], {"p50": 20, "p95": 500, "max": 500})
        self.assertEqual(r["total"], {"p50": 220, "p95": 900, "max": 900})
        self.assertEqual(r["cabem_inteiros_por_max_length"], {"250": 2, "1000": 4})
        self.assertEqual(r["respostas_acima_do_teto_do_servico"], {"teto_tokens": 420, "exemplos": 1})
        self.assertEqual([T.percentil(list(range(1, 101)), p) for p in (50, 95, 100)], [50, 95, 100])
        self.assertEqual(T.percentil([], 50), 0)

    def test_lote_completado_com_rotulo_ignorado(self):
        lote = T.colar_lote([{"input_ids": [5, 6, 7], "attention_mask": [1, 1, 1], "labels": [-100, 6, 7]},
                             {"input_ids": [8], "attention_mask": [1], "labels": [8]}], pad_id=0)
        self.assertEqual(lote["input_ids"], [[5, 6, 7], [8, 0, 0]])
        self.assertEqual(lote["attention_mask"], [[1, 1, 1], [1, 0, 0]])
        self.assertEqual(lote["labels"], [[-100, 6, 7], [8, -100, -100]])

    def test_argumentos_padrao_da_receita_de_8_gb(self):
        a = T.montar_argumentos([])
        self.assertEqual((a.base_model, a.optim, a.save_steps, a.max_resposta, a.logits), ("Qwen/Qwen3-4B-Instruct-2507", "adamw_bnb_8bit", 25, 750, "resposta"))
        self.assertFalse(a.sem_gc)
        a = T.montar_argumentos(["--gpu_mem", "5.5", "--cpu_offload", "on", "--resume", "ultimo", "--max_length", "2816"])
        self.assertEqual((a.gpu_mem, a.cpu_offload, a.resume, a.max_length), (5.5, "on", "ultimo", 2816))


def _tokenizador_real():
    """O tokenizador do Qwen3-4B, só se já estiver no cache local (nunca baixa nada). CPU."""
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    try:
        from transformers import AutoTokenizer

        return AutoTokenizer.from_pretrained(T.BASE_PADRAO, local_files_only=True)
    except Exception:  # noqa: BLE001
        return None


class TokenizadorReal(unittest.TestCase):
    def test_prompt_mais_resposta_e_o_texto_do_template(self):
        tok = _tokenizador_real()
        if tok is None:
            self.skipTest("tokenizador do Qwen3-4B fora do cache local")
        m = msgs()
        prompt, resposta = T.textos_do_exemplo(tok, m)
        self.assertEqual(prompt + resposta, tok.apply_chat_template(m, tokenize=False))
        self.assertTrue(prompt.endswith("<|im_start|>assistant\n"))
        self.assertEqual(resposta, m[2]["content"] + "<|im_end|>\n")
        ex, status, n_prompt, _ = T.codificar(tok, m, max_length=512)
        self.assertEqual(status, "ok")
        self.assertEqual(tok.decode(ex["input_ids"][:n_prompt]), prompt)
        self.assertEqual(tok.decode([i for i in ex["labels"] if i != T.IGNORAR]), resposta)
        self.assertEqual(T.codificar(tok, m, max_length=n_prompt + 3)[:2], (None, "resposta_cortada"))


class PerdaNaResposta(unittest.TestCase):
    def test_mesma_perda_do_modelo_com_a_cabeca_so_na_resposta(self):
        try:
            import torch
            from transformers import AutoConfig, AutoModelForCausalLM
        except Exception:  # noqa: BLE001
            self.skipTest("torch/transformers ausentes")
        torch.manual_seed(0)
        cfg = AutoConfig.for_model("qwen3", vocab_size=97, hidden_size=32, intermediate_size=64, num_hidden_layers=2, num_attention_heads=4,
                                   num_key_value_heads=2, head_dim=8, max_position_embeddings=128)
        modelo = AutoModelForCausalLM.from_config(cfg)  # ~25 mil pesos aleatórios, na CPU: não é o modelo do app
        ids = torch.randint(1, 97, (2, 24))
        mascara = torch.ones_like(ids)
        rotulos = ids.clone()
        rotulos[0, :15] = T.IGNORAR
        rotulos[1, :18] = T.IGNORAR
        rotulos[1, 22:] = T.IGNORAR  # preenchimento do lote
        padrao = modelo(input_ids=ids, attention_mask=mascara, labels=rotulos).loss
        restrita = T.perda_so_na_resposta(modelo, ids, mascara, rotulos)
        self.assertAlmostEqual(padrao.item(), restrita.item(), places=5)
        restrita.backward()
        self.assertTrue(any(p.grad is not None and float(p.grad.abs().sum()) > 0 for p in modelo.parameters()))
        self.assertIsNone(T.perda_so_na_resposta(modelo, ids, mascara, torch.full_like(ids, T.IGNORAR)))  # lote sem rótulo: usa a perda padrão
        self.assertIsNone(T.perda_so_na_resposta(torch.nn.Linear(2, 2), ids, mascara, rotulos))           # modelo de outra forma: idem


class TabelasDeVocabulario(unittest.TestCase):
    def test_so_a_tabela_congelada_do_tamanho_do_vocabulario_volta_a_bf16(self):
        try:
            import torch
        except ImportError:
            self.skipTest("sem torch")
        m = torch.nn.Module()
        m.vocab = torch.nn.Embedding(120, 8)
        m.vocab.weight.requires_grad_(False)
        m.pequena = torch.nn.Embedding(10, 8)
        m.pequena.weight.requires_grad_(False)
        m.lora = torch.nn.Linear(8, 120, bias=False)  # treinável, do tamanho do vocabulário: não pode ser tocada
        nomes = T.tabelas_de_vocabulario_em_bf16(m, torch, minimo_linhas=100)
        self.assertEqual(nomes, ["vocab.weight"])
        self.assertEqual((m.vocab.weight.dtype, m.pequena.weight.dtype, m.lora.weight.dtype), (torch.bfloat16, torch.float32, torch.float32))


if __name__ == "__main__":
    unittest.main()
