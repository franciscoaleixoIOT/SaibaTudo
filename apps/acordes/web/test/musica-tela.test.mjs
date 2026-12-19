// Tela Música: a música guardada no aparelho, o link de busca (que só abre o site em outra aba) e as garantias de que o app não
// busca nem copia cifra de site algum. A letra usada aqui foi inventada no projeto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, SRC, lerFonte } from './apoio.mjs';
import { CATALOGOS, IDIOMAS, t } from '../src/acordes/js/i18n/index.js';
import { ICONES } from '../src/acordes/js/icons.js';
import { LIMITE_TEXTO, analisarMusica } from '../src/acordes/js/nucleo/musica.js';

const semComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const armazenamento = (dados) => ({ getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, String(v)), removeItem: (k) => dados.delete(k) });

test('música guardada no aparelho: grava, lê, saneia e apaga; nada além de sta:musica', async () => {
  const dados = new Map();
  globalThis.localStorage = armazenamento(dados);
  try {
    const m = await import('../src/acordes/js/musica-local.js');
    assert.deepEqual(m.lerMusica(), { nome: '', texto: '', tom: 0, acervo: '', audio: null });
    assert.equal(m.gravarMusica({ nome: 'Canção de teste', texto: 'C  G\nUm verso inventado', tom: 2, acervo: '' }), true);
    assert.deepEqual([...dados.keys()], ['sta:musica']);
    assert.deepEqual(m.lerMusica(), { nome: 'Canção de teste', texto: 'C  G\nUm verso inventado', tom: 2, acervo: '', audio: null });
    // valores inválidos e texto grande demais
    assert.deepEqual(m.sanearMusica({ nome: 7, texto: ['x'], tom: 'alto' }), { nome: '', texto: '', tom: 0, acervo: '', audio: null });
    const s = m.sanearMusica({ nome: 'n'.repeat(500), texto: 'x'.repeat(LIMITE_TEXTO + 50), tom: 14 });
    assert.deepEqual([s.nome.length, s.texto.length, s.tom], [m.MAX_NOME, LIMITE_TEXTO, 2]);
    dados.set('sta:musica', '{estragado');
    assert.deepEqual(m.lerMusica(), { nome: 'Canção de teste', texto: 'C  G\nUm verso inventado', tom: 2, acervo: '', audio: null }, 'JSON estragado: fica o que estava na memória');
    // sem nome nem texto, a chave sai
    m.gravarMusica({ nome: ' ', texto: '', tom: 3 });
    assert.equal(dados.has('sta:musica'), false);
    m.gravarMusica({ nome: '', texto: 'Am', tom: 0, acervo: '' });
    m.apagarMusica();
    assert.equal(dados.has('sta:musica'), false);
    assert.deepEqual(m.lerMusica(), { nome: '', texto: '', tom: 0, acervo: '', audio: null });
    // armazenamento bloqueado não derruba
    const bloqueado = () => { throw new Error('bloqueado'); };
    globalThis.localStorage = { getItem: bloqueado, setItem: bloqueado, removeItem: bloqueado };
    assert.equal(m.gravarMusica({ nome: '', texto: 'Em', tom: 0, acervo: '' }), false);
    assert.equal(m.lerMusica().texto, 'Em');
    m.apagarMusica();
  } finally { delete globalThis.localStorage; }
});

test('link de busca: só o endereço do site de cifras com o nome codificado; nada de HTML nem de outro destino', async () => {
  const { urlDaBusca, MAX_DIAGRAMAS } = await import('../src/acordes/js/ui/musica.js');
  assert.equal(urlDaBusca('Canção de teste'), 'https://www.cifraclub.com.br/?q=Can%C3%A7%C3%A3o%20de%20teste');
  assert.equal(urlDaBusca('  dois   espaços  '), 'https://www.cifraclub.com.br/?q=dois%20espa%C3%A7os');
  for (const vazio of ['', '   ', null, undefined]) assert.equal(urlDaBusca(vazio), 'https://www.cifraclub.com.br/');
  for (const ruim of ['a&b=c#d', '"><script>alert(1)</script>', 'x/../../y?z', 'javascript:alert(1)', 'a\nb', 'x'.repeat(5000)]) {
    const u = new URL(urlDaBusca(ruim));
    assert.equal(u.origin, 'https://www.cifraclub.com.br');
    assert.equal(u.pathname, '/');
    assert.equal(u.hash, '');
    assert.deepEqual([...u.searchParams.keys()], ['q']);
    assert.doesNotMatch(urlDaBusca(ruim), /[<>"\s]/);
    assert.ok(u.searchParams.get('q').length <= 120);
  }
  assert.ok(MAX_DIAGRAMAS >= 30 && MAX_DIAGRAMAS <= 100);
});

test('a tela não raspa nem copia: sem rede, o site de cifras só aparece no link que abre em outra aba', () => {
  const tela = semComentarios(lerFonte('js/ui/musica.js'));
  assert.equal((tela.match(/https?:\/\//g) ?? []).length, 4, 'só os endereços (início e busca) dos dois sites, numa constante');
  assert.equal((tela.match(/https:\/\/www\.(cifraclub\.com\.br|ultimate-guitar\.com)\//g) ?? []).length, 4);
  assert.match(tela, /target: '_blank', rel: 'noopener noreferrer'/);
  assert.doesNotMatch(tela, /window\.open|location\.(assign|replace)|location\.href\s*=|<iframe|\bfetch\(|XMLHttpRequest|sendBeacon|innerHTML|insertAdjacentHTML|clipboard\.read/);
  // em nenhum outro arquivo do app aparece site de cifras
  const arquivos = (pasta) => readdirSync(pasta, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? arquivos(join(pasta, d.name)) : [join(pasta, d.name)]));
  for (const f of arquivos(SRC).filter((x) => /\.(js|html|css|webmanifest)$/.test(x) && !x.endsWith(join('ui', 'musica.js')))) {
    assert.doesNotMatch(semComentarios(readFileSync(f, 'utf8')), /cifraclub|cifras\.com|ultimate-guitar|songsterr|letras\.mus/i, f.slice(SRC.length));
  }
  // o núcleo do leitor é puro: sem DOM, armazenamento ou catálogo
  assert.doesNotMatch(semComentarios(lerFonte('js/nucleo/musica.js')), /document|window|localStorage|navigator|i18n|\bt\(/);
  // a CSP continua sem abrir nada para fora: link de navegação não precisa de connect-src
  const csp = JSON.parse(readFileSync(join(RAIZ, 'vercel.json'), 'utf8')).headers.flatMap((x) => x.headers).find((x) => x.key === 'Content-Security-Policy').value;
  assert.doesNotMatch(csp, /cifraclub|https?:/);
  assert.match(csp, /connect-src 'self'/);
  assert.match(csp, /form-action 'self'/);
});

test('a tela Música está na navegação, apaga com os dados do aparelho e tem aviso de direitos nos cinco idiomas', () => {
  const app = lerFonte('js/app.js');
  assert.ok(app.includes("['/acordes/musica', 'musica', 'musica']"), 'aba');
  assert.ok(app.includes('musica\\/?$/, viewMusica]'), 'rota');
  assert.ok(ICONES.includes('musica'));
  assert.match(lerFonte('js/ui/config.js'), /apagarBanco\(\);\s+apagarMusica\(\);/);
  const tela = lerFonte('js/ui/musica.js');
  for (const chave of ['musica.aviso', 'musica.procurarAjuda', 'musica.limpar', 'musica.tom', 'musica.salvarTodos']) assert.ok(tela.includes(`'${chave}'`), chave);
  assert.ok(tela.includes("'aria-describedby': 'ajuda-musica'") && tela.includes("for: 'campo-musica'"));
  for (const idioma of IDIOMAS) {
    const m = CATALOGOS[idioma].musica;
    assert.equal(m.passos.length, 3);
    assert.ok(m.aviso.length > 60 && m.procurarAjuda.length > 40, idioma);
    assert.match(m.procurar, /Cifra Club/);
    assert.equal(typeof CATALOGOS[idioma].app.abas.musica, 'string');
    assert.match(t('musica.campoAjuda', { n: LIMITE_TEXTO }, idioma), /60000/);
    for (const n of [0, 1, -1, 5, -11]) {
      const s = t('musica.tomAtual', { n }, idioma);
      assert.ok(!/undefined|NaN/.test(s) && (n === 0 ? !/\d/.test(s) : s.includes(String(Math.abs(n))) && s.startsWith(n > 0 ? '+' : '−')), `${idioma} ${n}: ${s}`);
    }
    for (const [novos, repetidos] of [[0, 0], [1, 1], [7, 2]]) {
      const s = t('musica.salvos', { novos, repetidos }, idioma);
      assert.ok(s.includes(String(novos)) && s.includes(String(repetidos)) && !/undefined|NaN/.test(s), s);
    }
    assert.match(t('musica.acordes', { n: 9 }, idioma), /9/);
    assert.match(t('musica.anuncio', { n: 9 }, idioma), /9/);
  }
});

test('o exemplo do campo, em cada idioma, é lido pelo próprio leitor (os dois formatos)', () => {
  for (const idioma of IDIOMAS) {
    const a = analisarMusica(CATALOGOS[idioma].musica.campoExemplo);
    assert.deepEqual(a.linhas.map((l) => l.tipo), ['acordes', 'letra', 'vazia', 'acordes', 'letra'], idioma);
    assert.deepEqual(a.acordes.map((x) => x.escrito), ['C', 'G'], idioma);
    assert.deepEqual(a.acordes.map((x) => x.vezes), [2, 2], idioma);
  }
});
