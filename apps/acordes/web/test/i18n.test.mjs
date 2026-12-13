// Catálogos: as mesmas chaves nos cinco idiomas, os mesmos parâmetros, toda chave usada no código existe, e os nomes de notas de
// cada idioma voltam pelo leitor de afinação e de cifra (o que o app mostra, o usuário pode digitar).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SRC } from './apoio.mjs';
import { CATALOGOS, IDIOMAS, IDIOMA_PADRAO, detectarIdioma, escritaDeCifras, estiloDeNotas, fmtVariacao, lerChave, t } from '../src/acordes/js/i18n/index.js';
import { INSTRUMENTOS, PREDEFINICOES, interpretarAfinacao, textoDaAfinacao } from '../src/acordes/js/nucleo/afinacao.js';
import { interpretarCifra, nomeDoAcorde } from '../src/acordes/js/nucleo/cifra.js';
import { nomeNota } from '../src/acordes/js/nucleo/notas.js';

const folhas = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? folhas(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
const REF = new Map(folhas(CATALOGOS[IDIOMA_PADRAO]));
const parametros = (texto) => [...String(texto).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('os cinco idiomas existem e o padrão é pt-BR', () => {
  assert.deepEqual([...IDIOMAS], ['pt-BR', 'en', 'es', 'de', 'fr']);
  assert.equal(IDIOMA_PADRAO, 'pt-BR');
  assert.deepEqual(Object.keys(CATALOGOS), [...IDIOMAS]);
});

for (const idioma of IDIOMAS) {
  test(`${idioma}: mesmas chaves, mesmos tipos e mesmos parâmetros do pt-BR`, () => {
    const cat = new Map(folhas(CATALOGOS[idioma]));
    assert.deepEqual([...cat.keys()].filter((k) => !REF.has(k)), [], 'chaves a mais');
    assert.deepEqual([...REF.keys()].filter((k) => !cat.has(k)), [], 'chaves faltando');
    for (const [chave, ref] of REF) {
      const v = cat.get(chave);
      assert.equal(Array.isArray(v) ? 'lista' : typeof v, Array.isArray(ref) ? 'lista' : typeof ref, `tipo de ${chave}`);
      if (typeof ref === 'string') {
        assert.ok(v.trim() || chave === 'erros.ou', `${chave} vazio`);
        assert.equal(parametros(v), parametros(ref), `parâmetros de ${chave}`);
      }
      if (Array.isArray(ref)) {
        assert.equal(v.length, ref.length, `tamanho de ${chave}`);
        v.forEach((item, i) => assert.equal(typeof item, typeof ref[i], `${chave}[${i}]`));
      }
    }
  });

  test(`${idioma}: textos com plural e listas com números funcionam`, () => {
    for (const n of [0, 1, 2, 60]) {
      for (const chave of ['acordes.total', 'afinacoes.mudanca', 'banco.quantos', 'identificar.invalido']) {
        const s = t(chave, { n }, idioma);
        assert.equal(typeof s, 'string');
        assert.ok(s.includes(String(n)) && !/undefined|NaN|\[object/.test(s), `${chave}: ${s}`);
      }
    }
    const usados = { dedos: 4, conforto: 85, abertura: 115, descer: 4, subirTeto: 2, descerTeto: 7 };
    for (const chave of ['sobre.conforto.itens', 'sobre.tensao.itens']) {
      for (const item of lerChave(CATALOGOS[idioma], chave)) {
        const s = typeof item === 'function' ? item(usados) : item;
        assert.ok(s.length > 10 && !/undefined|NaN/.test(s), s);
      }
    }
    assert.match(t('afinacoes.semSaida', { cordas: '1, 3', descer: 4, subir: 0 }, idioma), /1, 3/);
    assert.match(t('banco.importado', { novos: 2, repetidos: 1, invalidos: 0 }, idioma), /2/);
    assert.match(fmtVariacao(-10.9, idioma), /^−10[.,]9\s?%$/);
    assert.match(fmtVariacao(12.2, idioma), /^\+12[.,]2\s?%$/);
  });

  test(`${idioma}: todo instrumento e toda afinação predefinida têm nome`, () => {
    for (const id of INSTRUMENTOS) assert.equal(typeof lerChave(CATALOGOS[idioma], `instrumentos.${id}`), 'string', `instrumentos.${id}`);
    for (const p of PREDEFINICOES) assert.equal(typeof lerChave(CATALOGOS[idioma], `predefinicoes.${p.id}`), 'string', `predefinicoes.${p.id}`);
    assert.equal(Object.keys(CATALOGOS[idioma].predefinicoes).length, PREDEFINICOES.length);
  });

  test(`${idioma}: os nomes de notas mostrados voltam pelo leitor de afinação e de cifra`, () => {
    const estilo = estiloDeNotas('auto', idioma);
    assert.ok(['letras', 'silabas', 'alema'].includes(estilo.tipo));
    assert.equal(estilo.silabas.length, 7);
    assert.ok(['brasileira', 'internacional'].includes(escritaDeCifras('auto', idioma)));
    const alema = estilo.tipo === 'alema';
    for (const p of PREDEFINICOES) {
      const texto = textoDaAfinacao(p, estilo);
      const lida = interpretarAfinacao(texto, { alema });
      assert.deepEqual(lida.ordens.map((o) => o.notas.map((n) => n.midi)), p.ordens.map((o) => o.notas.map((n) => n.midi)), `${p.id}: ${texto}`);
    }
    // cifras: o nome que o app escreve (na notação e na escrita do idioma) é lido de volta como o mesmo acorde
    for (const cifra of ['C', 'Bb7M', 'B7', 'F#m7(b5)', 'Ebm6', 'Abdim7', 'C/E', 'D/F#', 'G7(#9)', 'Asus4', 'Eadd9']) {
      const acorde = interpretarCifra(cifra);
      const escrito = nomeDoAcorde(acorde, { escrita: escritaDeCifras('auto', idioma), alema, ascii: true });
      const relido = interpretarCifra(escrito, { alema });
      assert.deepEqual(relido.tons.map((x) => x.pc), acorde.tons.map((x) => x.pc), `${cifra} → ${escrito}`);
      assert.equal(relido.baixo?.pc ?? null, acorde.baixo?.pc ?? null, `baixo de ${escrito}`);
    }
  });
}

test('alemão: H é si e B é si bemol; francês e português usam sílabas com acento', () => {
  const si = interpretarAfinacao('B3').ordens[0].notas[0];
  const sib = interpretarAfinacao('Bb3').ordens[0].notas[0];
  assert.equal(nomeNota(si, estiloDeNotas('auto', 'de')), 'H');
  assert.equal(nomeNota(sib, estiloDeNotas('auto', 'de')), 'B');
  assert.equal(nomeNota(si, estiloDeNotas('auto', 'en')), 'B');
  const re = interpretarAfinacao('D3').ordens[0].notas[0];
  assert.equal(nomeNota(re, estiloDeNotas('auto', 'pt-BR')), 'Ré');
  assert.equal(nomeNota(re, estiloDeNotas('auto', 'fr')), 'Ré');
  assert.equal(nomeNota(re, estiloDeNotas('auto', 'es')), 'Re');
  assert.equal(nomeNota(re, estiloDeNotas('letras', 'pt-BR')), 'D');
});

test('detecção de idioma: URL, depois preferência, depois navegador, senão pt-BR', () => {
  assert.deepEqual(detectarIdioma({ url: '/acordes/?lang=de', prefs: { idioma: 'en' }, navegador: ['fr-FR'] }), { idioma: 'de', origem: 'url' });
  assert.deepEqual(detectarIdioma({ url: '/acordes/', prefs: { idioma: 'en' }, navegador: ['fr-FR'] }), { idioma: 'en', origem: 'prefs' });
  assert.deepEqual(detectarIdioma({ navegador: ['fr-CA', 'en'] }), { idioma: 'fr', origem: 'navegador' });
  assert.equal(detectarIdioma({ navegador: ['pt-PT'] }).idioma, 'pt-BR');
  assert.deepEqual(detectarIdioma({ navegador: ['ja-JP'] }), { idioma: 'pt-BR', origem: 'padrao' });
  assert.equal(detectarIdioma({ url: '/acordes/?lang=xx' }).idioma, 'pt-BR');
});

// Nenhum texto fixo no código: toda chave literal passada a t()/tl() existe, e todo prefixo de chave montada também.
const arquivosJs = (pasta) => readdirSync(pasta, { withFileTypes: true }).flatMap((d) => (d.isDirectory()
  ? (d.name === 'catalogos' || d.name === 'nucleo' || d.name === 'acervo' ? [] : arquivosJs(join(pasta, d.name)))
  : (d.name.endsWith('.js') ? [join(pasta, d.name)] : [])));

test('toda chave usada no código existe no catálogo', () => {
  const usadas = new Set(); const prefixos = new Set();
  for (const arq of arquivosJs(join(SRC, 'js'))) {
    const fonte = readFileSync(arq, 'utf8');
    for (const m of fonte.matchAll(/\bt[l]?\(\s*'([a-zA-Z0-9_.-]+)'/g)) usadas.add(m[1]);
    for (const m of fonte.matchAll(/\bt[l]?\(\s*`([a-zA-Z0-9_.-]+)\.\$\{/g)) prefixos.add(m[1]);
  }
  assert.ok(usadas.size > 120, `só ${usadas.size} chaves encontradas: a varredura quebrou?`);
  for (const chave of usadas) assert.notEqual(lerChave(CATALOGOS[IDIOMA_PADRAO], chave), undefined, `chave usada e ausente: ${chave}`);
  for (const p of prefixos) assert.equal(typeof lerChave(CATALOGOS[IDIOMA_PADRAO], p), 'object', `prefixo usado e ausente: ${p}`);
});

test('toda chave do catálogo é usada (sem texto morto)', () => {
  const fonte = arquivosJs(join(SRC, 'js')).map((a) => readFileSync(a, 'utf8')).join('\n') + readFileSync(join(SRC, '..', '..', 'tools', 'gerar_manifestos.mjs'), 'utf8');
  const prefixos = [...fonte.matchAll(/\bt[l]?\(\s*`([a-zA-Z0-9_.-]+)\.\$\{/g)].map((m) => `${m[1]}.`);
  const mortas = [...REF.keys()].filter((chave) => {
    const partes = chave.split('.');
    // a chave, ou um ancestral dela (lista ou grupo lido inteiro), aparece como literal; ou começa por um prefixo montado
    for (let i = partes.length; i > 0; i--) if (fonte.includes(`'${partes.slice(0, i).join('.')}'`)) return false;
    return !prefixos.some((p) => chave.startsWith(p));
  });
  assert.deepEqual(mortas, []);
});

test('o código das telas não tem frase fixa em português', () => {
  // uma frase (duas palavras com acento ou cedilha, ou palavra comum de interface) entre aspas, fora de comentário, é texto sem catálogo
  const suspeitas = [];
  for (const arq of arquivosJs(join(SRC, 'js'))) {
    const fonte = readFileSync(arq, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
    for (const m of fonte.matchAll(/'([^'\n]{12,})'|`([^`\n]{12,})`/g)) {
      const s = m[1] ?? m[2];
      if (/\b(você|não|afinação|posição|posições|acorde|acordes|cordas|salvar|apagar|configurações)\b/i.test(s) && /\s/.test(s) && !/^[a-z0-9_.${}-]+$/i.test(s) && !/[<>=/]|\$\{/.test(s)) suspeitas.push(`${arq.slice(SRC.length)}: ${s}`);
    }
  }
  // prefs.js guarda os nomes internos dos temas e tamanhos (não são mostrados: a tela usa o catálogo)
  assert.deepEqual(suspeitas.filter((s) => !/prefs\.js/.test(s)), []);
});
