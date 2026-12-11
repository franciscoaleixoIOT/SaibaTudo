// Mantém os números do app de química citados na home (NUMEROS_QUIMICA em portal/src/portal/apps.js) iguais ao pacote
// versionado (apps/quimica/data/quimica/manifest.json → contagens).
//
// Por que existe: a atualização semanal dos dados (quimica-data-refresh.yml) grava um pacote novo na main e a contagem de
// compostos muda (1.971 → 1.973 em 11/12/2026); sem isto, o teste da raiz (tests/rotas.test.mjs) quebrava no push seguinte.
// O workflow roda este script no mesmo commit do snapshot. Só troca os VALORES das chaves que já estão em NUMEROS_QUIMICA
// (quem decide o que a home cita continua sendo apps.js); nunca lê nem altera o pacote, que é assinado.
//
// Uso (na raiz do repositório):
//   node tools/sincronizar_numeros_quimica.mjs           grava apps.js se algum número mudou
//   node tools/sincronizar_numeros_quimica.mjs --check   só confere: sai com 1 se a home estiver desatualizada
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const APPS_JS = join(RAIZ, 'portal/src/portal/apps.js');
export const MANIFESTO = join(RAIZ, 'apps/quimica/data/quimica/manifest.json');
const DECLARACAO = /(export const NUMEROS_QUIMICA = \{)([^}]*)(\};)/;

/**
 * Devolve { texto, mudancas } com os valores de NUMEROS_QUIMICA trocados pelos de `contagens`.
 * Lança erro se a declaração não for achada (uma só, numa linha) ou se o pacote não tiver um inteiro positivo para a chave.
 */
export function sincronizar(texto, contagens) {
  const achadas = texto.match(new RegExp(DECLARACAO.source, 'g')) || [];
  if (achadas.length !== 1) throw new Error(`esperava uma declaração "export const NUMEROS_QUIMICA = { … };" em apps.js; achei ${achadas.length}`);
  const mudancas = [];
  const novo = texto.replace(DECLARACAO, (_, abre, corpo, fecha) => {
    const pares = corpo.split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
      const m = /^([A-Za-z]+):\s*(\d+)$/.exec(p);
      if (!m) throw new Error(`NUMEROS_QUIMICA: não entendi "${p}" (esperado chave: inteiro)`);
      const [, chave, atual] = m;
      const valor = contagens?.[chave];
      if (!Number.isInteger(valor) || valor <= 0) throw new Error(`manifest.contagens.${chave} ausente ou inválido: ${JSON.stringify(valor)}`);
      if (valor !== Number(atual)) mudancas.push({ chave, de: Number(atual), para: valor });
      return `${chave}: ${valor}`;
    });
    if (!pares.length) throw new Error('NUMEROS_QUIMICA vazio');
    return `${abre} ${pares.join(', ')} ${fecha}`;
  });
  return { texto: mudancas.length ? novo : texto, mudancas };
}

function principal(args) {
  const contagens = JSON.parse(readFileSync(MANIFESTO, 'utf8')).contagens;
  const { texto, mudancas } = sincronizar(readFileSync(APPS_JS, 'utf8'), contagens);
  if (!mudancas.length) { console.log('NUMEROS_QUIMICA já bate com o pacote'); return 0; }
  const resumo = mudancas.map((m) => `${m.chave} ${m.de} → ${m.para}`).join('; ');
  if (args.includes('--check')) { console.error(`home desatualizada: ${resumo} (rode node tools/sincronizar_numeros_quimica.mjs)`); return 1; }
  writeFileSync(APPS_JS, texto);
  console.log(`portal/src/portal/apps.js atualizado: ${resumo}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(principal(process.argv.slice(2)));
