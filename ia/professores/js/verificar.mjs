// Veredito do verificador EXATO de produção de cada app para uma lista de respostas. Nada é reimplementado aqui:
//   reforma   api/_lib/fidelidade.js   verificarFidelidade({ pergunta, contexto, trechos, resposta, idioma })   (como api/ask.js chama:
//             com o idioma pedido, resposta em outro idioma sai `idioma_errado`; sem idioma válido o veredito é erro, nunca aprovação)
//   quimica   api/_lib/fidelidade.js   verificarFidelidade(resposta, { q, context, trechos })           (como ask-handler.js chama)
//   achavaga  model/gate_verificador.mjs avaliarItens([{ tarefa, entrada, vaga, gerado }])              (gate; usa api/_lib/verificador.js)
//             e api/_lib/verificador.js verificarSaidaIa(...) com os mesmos argumentos de api/ia.js (para o motivo e os detalhes)
// Uso: node verificar.mjs <reforma|quimica|achavaga> <pasta do app>   (stdin: [{ chave, verificacao, resposta, idioma }])
import { escrever, importarDoApp, lerStdin } from './comum.mjs';

const [app, appDir] = process.argv.slice(2);
const itens = JSON.parse(await lerStdin());

const VEREDITOS = {
  async reforma() {
    const { verificarFidelidade } = await importarDoApp(appDir, 'api/_lib/fidelidade.js');
    return (v, resposta, idioma) => {
      if (!['pt-BR', 'en', 'es', 'de', 'fr'].includes(idioma)) throw new Error(`idioma ausente ou inválido: ${idioma}`);
      const r = verificarFidelidade({ pergunta: v.q, contexto: v.context, trechos: v.trechos, resposta, idioma });
      return r.ok ? { ok: true, fontes: r.fontes ?? [] } : { ok: false, motivo: r.motivo, detalhe: r.detalhe ?? null };
    };
  },
  async quimica() {
    const { verificarFidelidade } = await importarDoApp(appDir, 'api/_lib/fidelidade.js');
    return (v, resposta) => {
      const r = verificarFidelidade(resposta, { q: v.q, context: v.context, trechos: v.trechos });
      return r.ok ? { ok: true, fontes: r.fontes ?? [] } : { ok: false, motivo: r.motivo, detalhe: (r.itens ?? []).join(' | ') || null };
    };
  },
  async achavaga() {
    const { verificarSaidaIa } = await importarDoApp(appDir, 'api/_lib/verificador.js');
    const { avaliarItens } = await importarDoApp(appDir, 'model/gate_verificador.mjs');
    return (v, resposta) => {
      const item = { tarefa: v.tarefa, entrada: v.entrada, vaga: v.vaga, campo: v.campo || undefined, objetivo: v.objetivo ?? null, gerado: resposta };
      // gate do app em modo estrito: na tarefa 'sugerir_campo' (lista), NENHUMA opção pode ser descartada pelos verificadores de produção
      const gate = avaliarItens([item], { estrito: true });
      const gateOk = gate.aprovados === 1;
      const extra = gate.sugestoes ? { opcoes: { lidas: gate.sugestoes.lidas, aprovadas: gate.sugestoes.aprovadas } } : {};
      if (v.campo) {
        // o que a pessoa veria em produção: lista reconhecida e pelo menos o mínimo de opções aprovadas (critério do gate do aluno)
        const brando = avaliarItens([item]).aprovados === 1;
        return gateOk ? { ok: true, brando, ...extra }
          : { ok: false, brando, motivo: gate.falhas?.[0]?.motivo ?? 'gate', detalhe: (gate.falhas?.[0]?.detalhes ?? []).join(' | ') || null, gate: false, ...extra };
      }
      // os mesmos argumentos de api/ia.js: entrada + vaga + o que a pessoa pediu para destacar
      const entrada = [v.entrada, v.vaga, v.objetivo?.destacar].filter(Boolean).join('\n');
      const r = verificarSaidaIa(resposta, { entrada, anonimizado: true, permitirNumerosNovos: v.tarefa === 'entrevista' });
      if (r.ok && gateOk) return { ok: true };
      return { ok: false, motivo: r.motivo ?? gate.falhas?.[0]?.motivo ?? 'gate', detalhe: (r.detalhes ?? gate.falhas?.[0]?.detalhes ?? []).join(' | ') || null, gate: gateOk };
    };
  },
};

if (!VEREDITOS[app]) {
  console.error(`app desconhecido: ${app}`);
  process.exit(2);
}
const veredito = await VEREDITOS[app]();
escrever(itens.map((it) => {
  try {
    return { chave: it.chave, ...veredito(it.verificacao, String(it.resposta ?? ''), it.idioma) };
  } catch (e) {
    return { chave: it.chave, ok: false, motivo: 'erro_verificador', detalhe: String(e?.message ?? e) };
  }
}));
