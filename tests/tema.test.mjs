// Um tema só para o site: o escolhido na página principal vale em todos os apps (e o escolhido num app vale na principal).
// Executa o theme-init de cada app com um armazenamento e um documento de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const APPS = {
  portal: ['portal/src/portal/theme-init.js', null],
  eleicoes: ['apps/eleicoes2026/web/src/assets/theme-init.js', null],
  quimica: ['apps/quimica/web/src/quimica/js/theme-init.js', 'stq:prefs'],
  llms: ['apps/llms/web/src/llms/js/theme-init.js', 'stl:prefs'],
  reforma: ['apps/reforma-tributaria/web/src/reforma-tributaria/js/theme-init.js', 'strt:prefs'],
};

function rodar(arquivo, guardado) {
  const dados = new Map(Object.entries(guardado).map(([k, v]) => [k, JSON.stringify(v)]));
  const atributos = new Map();
  const ouvintes = {};
  vm.runInNewContext(readFileSync(raiz + arquivo, 'utf8'), {
    localStorage: { getItem: (k) => dados.get(k) ?? null },
    document: { documentElement: { setAttribute: (k, v) => atributos.set(k, v), removeAttribute: (k) => atributos.delete(k), style: { setProperty: () => {} } } },
    window: { addEventListener: (tipo, f) => { ouvintes[tipo] = f; } },
  });
  return { tema: () => atributos.get('data-theme') ?? null, dados, ouvintes };
}

for (const [app, [arquivo, propria]] of Object.entries(APPS)) {
  test(`${app}: o tema da página principal vale`, () => {
    assert.equal(rodar(arquivo, { 'st26:prefs': { tema: 'CLARO' } }).tema(), 'light');
    assert.equal(rodar(arquivo, { 'st26:prefs': { tema: 'ESCURO' } }).tema(), 'dark');
    assert.equal(rodar(arquivo, {}).tema(), null);
    if (propria) {
      // a preferência antiga do app não passa por cima da escolha do site
      assert.equal(rodar(arquivo, { 'st26:prefs': { tema: 'CLARO' }, [propria]: { tema: 'SISTEMA' } }).tema(), 'light');
      assert.equal(rodar(arquivo, { 'st26:prefs': { tema: 'SISTEMA' }, [propria]: { tema: 'ESCURO' } }).tema(), null);
      // quem só escolheu dentro do app continua com a escolha
      assert.equal(rodar(arquivo, { [propria]: { tema: 'ESCURO' } }).tema(), 'dark');
    }
  });

  test(`${app}: troca em outra aba é aplicada`, () => {
    const p = rodar(arquivo, { 'st26:prefs': { tema: 'ESCURO' } });
    p.dados.set('st26:prefs', JSON.stringify({ tema: 'SISTEMA' }));
    p.ouvintes.storage({ key: 'st26:prefs' });
    assert.equal(p.tema(), null);
  });
}

// Topo de cada app: o mesmo botão de tema da página principal (#btn-tema, Auto → Claro → Escuro) e o link para a página principal.
for (const app of ['eleicoes2026', 'quimica', 'llms']) {
  test(`${app}: botão de tema e link para a página principal no topo`, async () => {
    const fonte = readFileSync(`${raiz}apps/${app}/web/src/${app}/js/app.js`, 'utf8');
    assert.match(fonte, /id: 'btn-tema', class: 'btn-tema'/);
    assert.match(fonte, /class: 'appbar-portal', href: (?:'\/'|urlPortal\(\))/);
    const css = readFileSync(`${raiz}apps/${app}/web/src/${app}/css/app.css`, 'utf8');
    assert.match(css, /\.btn-tema \{/);
    assert.match(css, /\.appbar-portal \{/);
    const { proximoTema } = await import(`../apps/${app}/web/src/${app}/js/prefs.js`);
    assert.deepEqual(['SISTEMA', 'CLARO', 'ESCURO'].map(proximoTema), ['CLARO', 'ESCURO', 'SISTEMA']);
    assert.equal(proximoTema('invalido'), 'SISTEMA');
  });
}

for (const app of ['quimica', 'llms']) {
  test(`${app}: o link do topo leva à página principal no idioma do app`, async () => {
    globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    const { IDIOMAS } = await import(`../apps/${app}/web/src/${app}/js/i18n/index.js`);
    const fonte = readFileSync(`${raiz}apps/${app}/web/src/${app}/js/app.js`, 'utf8');
    assert.match(fonte, /urlPortal = \(idioma = idiomaAtual\(\)\) => \(idioma === 'pt-BR' \? '\/' : `\/\$\{idioma\}\/`\)/);
    // a home tem de existir em cada idioma do app (portal/src/portal/i18n)
    for (const i of IDIOMAS) assert.doesNotThrow(() => readFileSync(`${raiz}portal/src/portal/i18n/${i}.js`), `falta a home em ${i}`);
    delete globalThis.localStorage;
  });
}

for (const app of ['quimica', 'llms']) {
  test(`${app}: preferências do app leem, gravam e apagam o tema do site`, async () => {
    const dados = new Map();
    globalThis.localStorage = { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, String(v)), removeItem: (k) => dados.delete(k) };
    const prefs = await import(`../apps/${app}/web/src/${app}/js/prefs.js`);
    const site = () => JSON.parse(dados.get('st26:prefs') ?? 'null');
    dados.set('st26:prefs', JSON.stringify({ tema: 'CLARO', uf: 'SP' }));
    assert.equal(prefs.carregar().tema, 'CLARO');
    prefs.salvar({ ...prefs.carregar(), tema: 'ESCURO' });
    assert.deepEqual(site(), { tema: 'ESCURO', uf: 'SP' }, 'grava o tema sem perder as outras preferências do site');
    prefs.apagar();
    assert.deepEqual(site(), { tema: 'ESCURO', uf: 'SP' }, 'não apaga preferências de outro app');
    dados.set('st26:prefs', JSON.stringify({ tema: 'ESCURO' }));
    prefs.apagar();
    assert.equal(site(), null);
    delete globalThis.localStorage;
  });
}
