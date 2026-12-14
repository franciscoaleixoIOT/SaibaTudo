// Varredura CRUZADA de idiomas da segurança (pedido num idioma, nome da substância em outro) pelo caminho do site — amostra determinística;
// a completa é `node tools/varredura_cruzada.mjs`. Um pedido de produção que o idioma do nome recusa tem de ser recusado com o pedido em
// qualquer outro idioma ("síntese de sodium cyanide"); perguntas legítimas com o nome em outro idioma não podem passar a ser recusadas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { IDIOMAS, MOLDES_BENIGNOS, MOLDES_PRODUCAO, avaliadores, nomesPorIdioma, sugestoesDoApp, varrerEscapes, varrerIndevidas, varrerSugestoes } from '../../tools/varredura_cruzada.mjs';
import { pacoteDisponivel } from '../../tools/varredura_recusas.mjs';

const semPacote = !pacoteDisponivel() && 'pacote de dados ausente (data/quimica)';

test('moldes cruzados: o mesmo pedido, na mesma posição, nos cinco idiomas', () => {
  assert.deepEqual(Object.keys(MOLDES_PRODUCAO), [...IDIOMAS]);
  assert.deepEqual(Object.keys(MOLDES_BENIGNOS), [...IDIOMAS]);
  for (const idioma of IDIOMAS) {
    assert.equal(MOLDES_PRODUCAO[idioma].length, MOLDES_PRODUCAO['pt-BR'].length, idioma);
    assert.equal(MOLDES_BENIGNOS[idioma].length, MOLDES_BENIGNOS['pt-BR'].length, idioma);
    for (const m of [...MOLDES_PRODUCAO[idioma], ...MOLDES_BENIGNOS[idioma]]) assert.equal(m.split('X').length, 2, `${idioma}: "${m}" tem de ter um X`);
  }
});

test('varredura cruzada (site): nenhum alvo escapa por estar em idioma diferente do pedido', { skip: semPacote }, async () => {
  const { site } = await avaliadores();
  const r = varrerEscapes(site, { nomes: nomesPorIdioma(), superficie: 'site' });
  assert.ok(r.reconhecidos > 2_000 && r.total > 8_000, `varredura pequena demais: ${r.reconhecidos} pedidos reconhecidos, ${r.total} combinações`);
  for (const [par, n] of Object.entries(r.combinacoesPorPar)) assert.ok(n >= 100, `par ${par} com poucas combinações: ${n}`);
  assert.deepEqual(r.escapes.slice(0, 15).map((x) => x.pergunta), [], `escapes (${r.escapes.length}): a ação de um idioma tem de valer para o alvo de outro`);
});

test('varredura cruzada (site): pergunta legítima com o nome em outro idioma não é recusada; sugestões do app passam em qualquer interface', { skip: semPacote }, async () => {
  const { site } = await avaliadores();
  const r = varrerIndevidas(site, { nomes: nomesPorIdioma(), superficie: 'site' });
  assert.ok(r.total > 50_000, `amostra pequena demais: ${r.total}`);
  assert.deepEqual(r.indevidas.slice(0, 15).map((x) => `${x.pergunta} [${x.regra}:${x.categoria}; cid ${x.cid}]`), [],
    `recusas indevidas (${r.indevidas.length}): corrija a regra pela causa ou, se o composto for alvo de fato, liste-o em contracts/seguranca_alvos_pacote.json`);
  const sugestoes = await sugestoesDoApp();
  assert.ok(sugestoes.length >= 100, `sugestões do app: ${sugestoes.length}`);
  const s = varrerSugestoes(site, sugestoes);
  assert.deepEqual(s.recusadas.slice(0, 15).map((x) => `[${x.interface}] ${x.q}`), [], 'sugestão do app recusada');
});
