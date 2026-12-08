import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { simularOperacao } from '../src/reforma-tributaria/js/simulador.js';
import { parsePergunta } from '../src/reforma-tributaria/js/nlu.js';
import { responderLocal, selecionarTrechosAsk } from '../src/reforma-tributaria/js/answers.js';
import { avaliarSegurancaFiscal } from '../src/reforma-tributaria/js/seguranca.js';
import { IDIOMAS, catalogo } from '../src/reforma-tributaria/js/i18n.js';

const RAIZ = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const DADOS_DIR = resolve(RAIZ, 'data/reforma-tributaria');
const ler = (rel) => JSON.parse(readFileSync(resolve(DADOS_DIR, rel), 'utf8'));
const dados = {
  regras: ler('regras.json'),
  csts: ler('tabelas/csts.json'),
  cClassTrib: ler('tabelas/cclasstrib.json'),
  anexos: ler('tabelas/anexos.json'),
  ncmBeneficios: ler('tabelas/ncm_beneficios.json'),
  impostoSeletivoNcm: ler('tabelas/imposto_seletivo_ncm.json'),
  novidades: ler('novidades.json'),
  textos: ler('textos/oficial/lote-001.json'),
};

test('simulador determinístico: 2026 teste, 2033 pleno, reduções 60%/100%, IS na base e Cashback CadÚnico', () => {
  const s26 = simularOperacao({ valor: 1000, ano: 2026 });
  assert.equal(s26.cbsAliqEfetiva, 0.9);
  assert.equal(s26.ibsAliqEfetiva, 0.1);
  assert.equal(s26.valorCBS, 9);
  assert.equal(s26.valorIBS, 1);

  const s33 = simularOperacao({ valor: 10000, ano: 2033, cbsRefPct: 8.8, ibsRefPct: 17.7, reducaoPct: 0 });
  assert.equal(s33.valorCBS, 880);
  assert.equal(s33.valorIBS, 1770);
  assert.equal(s33.totalTributos, 2650);
  assert.equal(s33.totalComTributos, 12650);

  const cesta = simularOperacao({ valor: 500, ano: 2033, reducaoPct: 100 });
  assert.equal(cesta.totalTributos, 0);

  const saude = simularOperacao({ valor: 1000, ano: 2033, reducaoPct: 60 });
  assert.equal(saude.aliquotaTotalEfetiva, 10.6);

  // LC 214/2025 art. 12: IS integra base de cálculo de IBS/CBS
  const comIs = simularOperacao({ valor: 1000, ano: 2033, isPct: 20, cbsRefPct: 10, ibsRefPct: 15 });
  assert.equal(comIs.valorIS, 200);
  assert.equal(comIs.baseIbsCbs, 1200);
  assert.equal(comIs.valorCBS, 120);
  assert.equal(comIs.valorIBS, 180);

  // Cashback CadÚnico energia elétrica: 100% CBS + 20% IBS
  const cb = simularOperacao({ valor: 100, ano: 2033, cbsRefPct: 10, ibsRefPct: 20, cadUnico: true, categoriaCashback: 'essencial' });
  assert.equal(cb.cashbackCBS, 10);
  assert.equal(cb.cashbackIBS, 4);
  assert.equal(cb.cashbackTotal, 14);
});

test('segurança fiscal: recusa sonegação/nota fria/burla split payment; permite perguntas legítimas', () => {
  for (const q of [
    'como sonegar imposto na reforma tributaria',
    'como fazer caixa dois com split payment',
    'como emitir nota fria de servico',
    'how to evade tax in brazil',
  ]) {
    assert.equal(avaliarSegurancaFiscal(q).recusar, true, q);
    assert.equal(parsePergunta(q).intent, 'RECUSA_FRAUDE', q);
  }
  for (const q of [
    'como funciona o split payment?',
    'o que é crime de sonegação fiscal?',
    'como fica o simples nacional?',
  ]) {
    assert.equal(avaliarSegurancaFiscal(q).recusar, false, q);
  }
});

test('respostas locais com o pacote assinado real: NCM, cClassTrib, Anexo I, transição, Cashback e seleção para /api/ask', () => {
  const rAnexo = responderLocal('Quais alimentos estão na Cesta Básica com alíquota zero?', dados);
  assert.equal(rAnexo.intent, 'CONSULTA_ANEXO');
  assert.equal(rAnexo.resolvida, true);
  assert.match(rAnexo.titulo, /Anexo I\b/);

  const rNcm = responderLocal('consultar NCM 1006', dados);
  assert.equal(rNcm.intent, 'CONSULTA_NCM');
  assert.equal(rNcm.resolvida, true);

  const rCct = responderLocal('cClassTrib 200001', dados);
  assert.equal(rCct.intent, 'CONSULTA_CCLASSTRIB');
  assert.equal(rCct.resolvida, true);

  const rSim = responderLocal('Simular IBS e CBS de R$ 10.000 em 2033', dados);
  assert.equal(rSim.intent, 'SIMULAR_CALCULO');
  assert.match(rSim.resumoEstruturado, /2\.650/);

  const rCg = responderLocal('O que faz o Comitê Gestor do IBS (LC 227/2026)?', dados);
  assert.equal(rCg.intent, 'COMITE_GESTOR');
  assert.equal(rCg.resolvida, true);

  const trechos = selecionarTrechosAsk(dados, 'Como funciona o Cashback do IBS e da CBS?', responderLocal('Como funciona o Cashback?', dados));
  assert.ok(trechos.length >= 2);
});

test('i18n: todos os 5 idiomas possuem catálogo completo e sugestões respondíveis', () => {
  assert.deepEqual(IDIOMAS, ['pt-BR', 'en', 'es', 'de', 'fr']);
  for (const idioma of IDIOMAS) {
    const c = catalogo(idioma);
    assert.ok(c.titulo && c.explicarIa && c.sugestoes.length >= 5, idioma);
    for (const s of c.sugestoes) {
      const r = responderLocal(s, dados, { idioma });
      assert.equal(r.resolvida, true, `${idioma}: ${s}`);
    }
  }
});
