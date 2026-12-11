// Os números do app de química citados na home acompanham o pacote sozinhos: a atualização semanal dos dados
// (quimica-data-refresh.yml) roda tools/sincronizar_numeros_quimica.mjs no mesmo commit do snapshot.
// Sem isso, cada pacote novo quebrava "os números ... batem com o pacote publicado" (tests/rotas.test.mjs) no push seguinte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS_JS, MANIFESTO, sincronizar } from '../tools/sincronizar_numeros_quimica.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MOLDE = "// antes\nexport const NUMEROS_QUIMICA = { elementos: 118, compostos: 1971, compostosComGhsHarmonizado: 482 };\n// depois\n";

test('sincronizar troca só os valores que mudaram e preserva o resto do arquivo', () => {
  const { texto, mudancas } = sincronizar(MOLDE, { elementos: 118, compostos: 1973, compostosComGhsHarmonizado: 482, textos: 11269 });
  assert.deepEqual(mudancas, [{ chave: 'compostos', de: 1971, para: 1973 }]);
  assert.equal(texto, MOLDE.replace('1971', '1973'));
  assert.ok(!texto.includes('textos'), 'chave do pacote que a home não cita não entra');
});

test('sincronizar é idempotente: com os números iguais devolve o mesmo texto, sem mudanças', () => {
  const r = sincronizar(MOLDE, { elementos: 118, compostos: 1971, compostosComGhsHarmonizado: 482 });
  assert.deepEqual(r.mudancas, []);
  assert.equal(r.texto, MOLDE);
});

test('sincronizar recusa pacote sem a contagem, contagem inválida e apps.js sem a declaração (nunca grava número inventado)', () => {
  assert.throws(() => sincronizar(MOLDE, { elementos: 118, compostos: 1973 }), /compostosComGhsHarmonizado/);
  assert.throws(() => sincronizar(MOLDE, { elementos: 118, compostos: 0, compostosComGhsHarmonizado: 482 }), /compostos/);
  assert.throws(() => sincronizar(MOLDE, { elementos: 118, compostos: '1973', compostosComGhsHarmonizado: 482 }), /compostos/);
  assert.throws(() => sincronizar(MOLDE, undefined), /elementos/);
  assert.throws(() => sincronizar('export const OUTRA = 1;\n', { elementos: 118 }), /NUMEROS_QUIMICA/);
  assert.throws(() => sincronizar(MOLDE + MOLDE, { elementos: 118, compostos: 1973, compostosComGhsHarmonizado: 482 }), /achei 2/);
});

test('o apps.js versionado está no formato que o sincronizador entende e já bate com o pacote versionado', () => {
  const contagens = JSON.parse(readFileSync(MANIFESTO, 'utf8')).contagens;
  const { mudancas } = sincronizar(readFileSync(APPS_JS, 'utf8'), contagens);
  assert.deepEqual(mudancas, [], 'rode: node tools/sincronizar_numeros_quimica.mjs');
});

test('a atualização semanal da química sincroniza a home e os assets do Android no mesmo commit do pacote', () => {
  const wf = readFileSync(join(RAIZ, '.github/workflows/quimica-data-refresh.yml'), 'utf8');
  const passo = wf.slice(wf.indexOf('Atualizar o snapshot versionado'));
  const iSinc = passo.indexOf('node ../../tools/sincronizar_numeros_quimica.mjs');
  const iAssets = passo.indexOf('python app/tools/copiar_pacote_para_assets.py');
  const iAdd = passo.indexOf('git add -A data/quimica app/src/main/assets/quimica ../../portal/src/portal/apps.js');
  assert.ok(iSinc > 0 && iAssets > 0 && iAdd > 0, 'faltam os passos de sincronização no workflow');
  assert.ok(iSinc < iAdd && iAssets < iAdd, 'a sincronização vem antes do git add');
});
