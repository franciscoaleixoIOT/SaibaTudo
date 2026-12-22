// Os apps Android em TWA só abrem em tela cheia se o assetlinks.json do domínio listar o certificado que ASSINOU o app
// instalado. Quem instala pela Play recebe o app assinado pelo Google (Play App Signing), não pela chave de upload: sem os
// dois certificados, o app da Play abre com a barra de endereço do navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const links = JSON.parse(readFileSync(join(RAIZ, 'apps/eleicoes2026/web/src/.well-known/assetlinks.json'), 'utf8'));
const SHA256 = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

/** Pacotes dos módulos TWA do repositório (os que usam a androidbrowserhelper). */
function pacotesTwa() {
  const achados = [];
  for (const app of readdirSync(join(RAIZ, 'apps'))) {
    for (const modulo of ['android', 'android-twa']) {
      const gradle = join(RAIZ, 'apps', app, modulo, 'app/build.gradle.kts');
      if (!existsSync(gradle)) continue;
      const texto = readFileSync(gradle, 'utf8');
      if (!texto.includes('androidbrowserhelper')) continue;
      achados.push(texto.match(/applicationId\s*=\s*"([^"]+)"/)[1]);
    }
  }
  return achados;
}

test('todo app TWA tem no assetlinks o certificado de upload e o do Play App Signing', () => {
  const pacotes = pacotesTwa();
  assert.ok(pacotes.length >= 4, `esperava 4 ou mais módulos TWA, achei ${pacotes.length}`);
  for (const pacote of pacotes) {
    const alvo = links.find((l) => l.target.package_name === pacote);
    assert.ok(alvo, `${pacote} fora do assetlinks.json`);
    assert.deepEqual(alvo.relation, ['delegate_permission/common.handle_all_urls']);
    const certs = alvo.target.sha256_cert_fingerprints;
    for (const c of certs) assert.match(c, SHA256, `${pacote}: impressão digital inválida`);
    assert.ok(new Set(certs).size >= 2, `${pacote}: falta o certificado do Play App Signing (Play Console › Integridade do app)`);
  }
});

test('nenhum certificado é repetido entre apps', () => {
  const todos = links.flatMap((l) => l.target.sha256_cert_fingerprints);
  assert.equal(new Set(todos).size, todos.length);
});
