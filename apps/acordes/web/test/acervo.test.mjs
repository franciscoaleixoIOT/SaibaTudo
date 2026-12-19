// Acervo de músicas em domínio público: o pacote do app está em dia com apps/acordes/acervo/, só entra o que o FONTES.md aprova,
// todo acorde é lido e tem posição no violão, a busca acha por título e autor, e a tela mostra de quem é a obra e que a cifra é nossa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, lerFonte } from './apoio.mjs';
import { buscarNoAcervo, carregarAcervo, idDeAcervo, normalizarBusca } from '../src/acordes/js/acervo.js';
import { ACERVO } from '../src/acordes/js/acervo/dados.js';
import { CATALOGOS, IDIOMAS, t } from '../src/acordes/js/i18n/index.js';
import { predefinicao } from '../src/acordes/js/nucleo/afinacao.js';
import { nomeDoAcorde } from '../src/acordes/js/nucleo/cifra.js';
import { analisarMusica, transporMusica } from '../src/acordes/js/nucleo/musica.js';
import { gerarPosicoes } from '../src/acordes/js/nucleo/posicoes.js';
import { ARQUIVO_DO_PACOTE, FONTES_DE_LETRA, MARCA_DA_HARMONIA, PASTA_DO_ACERVO, lerCho, montarAcervo, selecaoDoAcervo, textoDoPacote } from '../tools/gerar_acervo.mjs';

const semComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const ENTRAM = ['a-barata-diz-que-tem', 'amazing-grace', 'atirei-o-pau-no-gato', 'auld-lang-syne', 'boi-da-cara-preta', 'ciranda-cirandinha', 'escravos-de-jo', 'fui-no-tororo', 'greensleeves',
  'hino-a-bandeira', 'hino-da-independencia', 'la-cucaracha', 'marcha-soldado', 'noite-feliz', 'o-abre-alas', 'o-cravo-e-a-rosa', 'pai-francisco', 'palpite-infeliz', 'peixe-vivo',
  'pirulito-que-bate-bate', 'samba-lele', 'sapo-cururu', 'se-esta-rua-fosse-minha', 'terezinha-de-jesus', 'ultimo-desejo'];
const FORA = ['capelinha-de-melao', 'fita-amarela', 'hino-da-proclamacao-da-republica', 'hino-nacional-brasileiro', 'lua-branca', 'luar-do-sertao', 'tres-apitos'];

test('o pacote do app está em dia com a pasta acervo/ (fonte de verdade) e é carregado sob demanda', async () => {
  assert.equal(readFileSync(ARQUIVO_DO_PACOTE, 'utf8').replace(/\r\n/g, '\n'), textoDoPacote(), 'rode node web/tools/gerar_acervo.mjs');
  assert.deepEqual(ACERVO, montarAcervo());
  assert.equal(await carregarAcervo(), ACERVO);
  assert.equal(await carregarAcervo(), ACERVO, 'a segunda carga devolve a mesma lista');
  assert.deepEqual(ACERVO.map((m) => m.titulo), [...ACERVO.map((m) => m.titulo)].sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' })), 'ordem alfabética');
  assert.ok(readFileSync(ARQUIVO_DO_PACOTE).length < 40 * 1024, 'o pacote é pequeno');
  // a tela usa import dinâmico de arquivo do próprio site; nada de rede
  const carga = semComentarios(lerFonte('js/acervo.js'));
  assert.match(carga, /import\('\.\/acervo\/dados\.js'\)/);
  assert.doesNotMatch(carga, /\bfetch\(|XMLHttpRequest|https?:|document\.|localStorage/);
  assert.doesNotMatch(lerFonte('js/ui/musica.js'), /from '\.\.\/acervo\/dados\.js'/, 'a tela não importa o pacote de forma estática');
  for (const f of ['js/app.js', 'js/main.js']) assert.doesNotMatch(lerFonte(f), /acervo\/dados/, f);
});

test('seleção: só entra o que o FONTES.md marca com "sim"; cada música de fora tem o motivo anotado', () => {
  const selecao = selecaoDoAcervo();
  const arquivos = readdirSync(PASTA_DO_ACERVO).filter((f) => f.endsWith('.cho')).sort();
  assert.deepEqual(selecao.map((s) => s.arquivo).sort(), arquivos, 'todo .cho tem linha no FONTES.md e toda linha tem arquivo');
  assert.deepEqual(selecao.filter((s) => s.noApp).map((s) => s.arquivo.replace('.cho', '')).sort(), ENTRAM);
  assert.deepEqual(selecao.filter((s) => !s.noApp).map((s) => s.arquivo.replace('.cho', '')).sort(), FORA);
  for (const s of selecao.filter((x) => !x.noApp)) assert.ok(s.motivo.length > 8, `${s.arquivo}: falta o motivo`);
  assert.deepEqual(ACERVO.map((m) => m.id).sort(), ENTRAM);
  assert.equal(ACERVO.length, 25);
  // os arquivos sem cifra não passariam nem que fossem marcados; nem os que não têm a marca da harmonização
  const ler = (f) => readFileSync(join(PASTA_DO_ACERVO, f), 'utf8').replace(/\r\n/g, '\n');
  for (const f of ['hino-nacional-brasileiro.cho', 'tres-apitos.cho', 'lua-branca.cho']) assert.throws(() => lerCho(ler(f), f), /sem \{key\}|sem a marca|sem cifra/);
  const peixe = ler('peixe-vivo.cho');
  assert.throws(() => lerCho(peixe.replace(`{comment: ${MARCA_DA_HARMONIA}}\n`, ''), 'x.cho'), /sem a marca/);
  assert.throws(() => lerCho(peixe.replace(/\{comment: domínio público:[^\n]*\n/, ''), 'x.cho'), /domínio público/);
  assert.throws(() => lerCho(peixe.replace('https://pt.wikisource.org/', 'https://exemplo.invalid/'), 'x.cho'), /fora da lista/);
  assert.throws(() => lerCho(peixe.replace(/\[[A-G][^\]]*\]/g, ''), 'x.cho'), /sem cifra/);
});

test('cada música do pacote: dados completos, texto só com letra e cifra, autores mortos até 1955', () => {
  for (const m of ACERVO) {
    assert.equal(idDeAcervo(m.id), m.id);
    assert.ok(m.titulo.length > 3 && m.texto.length > 100 && m.texto.length < 4000, m.id);
    assert.ok(['tradicional', 'dominioPublico'].includes(m.origem), m.id);
    assert.equal(m.origem === 'tradicional', !m.musica && !m.letra && !m.versao, `${m.id}: tradicional é só quando não há autor`);
    assert.ok(m.ano === null || (Number.isInteger(m.ano) && m.ano > 1500 && m.ano <= 1955), m.id);
    assert.equal(FONTES_DE_LETRA[new URL(m.fonte.url).hostname], m.fonte.nome, m.id);
    assert.ok(m.fonte.url.startsWith('https://'), m.id);
    // autor com nome traz o ano da morte, e ele cabe no prazo (Lei 9.610/98, art. 41: mortos até 1955 em 2026)
    for (const autor of [m.musica, m.letra, m.versao].filter(Boolean)) {
      const ano = Number(/\(†(\d{4})\)$/.exec(autor)?.[1]);
      assert.ok(ano >= 1700 && ano <= 1955, `${m.id}: ${autor}`);
    }
    // do cabeçalho do .cho não sobra nada no texto; nada de HTML
    assert.doesNotMatch(m.texto, /\{(title|composer|lyricist|key|year|x_versao)\b|harmonização|https?:|<[a-z!/]/i, m.id);
    for (const d of m.texto.match(/^\{[^}]*\}$/gm) ?? []) assert.match(d, /^\{(start_of_chorus|end_of_chorus|comment: (I|II))\}$/, `${m.id}: ${d}`);
    assert.ok(!m.texto.startsWith('\n') && !m.texto.endsWith('\n'), m.id);
  }
  assert.deepEqual(ACERVO.find((m) => m.id === 'noite-feliz').versao, 'Frei Pedro Sinzig (†1952)');
  assert.equal(ACERVO.find((m) => m.id === 'amazing-grace').musica, null, 'melodia tradicional com letra de autor');
  assert.equal(ACERVO.filter((m) => m.origem === 'tradicional').length, 17);
});

test('todo acorde de toda música é aceito pelo leitor e tem posição no violão padrão (e nos outros instrumentos, transposto)', () => {
  const violao = predefinicao('violao');
  let total = 0;
  for (const m of ACERVO) {
    const a = analisarMusica(m.texto);
    assert.equal(a.truncado, false, m.id);
    assert.ok(a.acordes.length >= 2 && a.acordes.length <= 8, `${m.id}: ${a.acordes.length} acordes`);
    assert.deepEqual(a.acordes.filter((x) => !x.acorde).map((x) => x.escrito), [], `${m.id}: cifra recusada`);
    assert.ok(a.linhas.some((l) => l.tipo === 'letra') && a.linhas.some((l) => l.tipo === 'acordes'), m.id);
    assert.ok(!a.linhas.some((l) => l.tipo === 'tab'), m.id);
    // o tom declarado é um dos acordes da música
    assert.ok(a.acordes.some((x) => x.escrito === m.tom), `${m.id}: tom ${m.tom} não aparece na cifra`);
    for (const x of a.acordes) {
      total++;
      const primeira = gerarPosicoes(violao, x.acorde).posicoes[0];
      assert.ok(primeira && primeira.casas.length === 6, `${m.id}: ${x.escrito} sem posição no violão`);
    }
    for (const id of ['ukulele', 'cavaquinho']) {
      for (const acorde of transporMusica(a, 2).acordes) assert.ok(gerarPosicoes(predefinicao(id), acorde).posicoes[0], `${m.id} em ${id}: ${nomeDoAcorde(acorde, { ascii: true })}`);
    }
  }
  assert.ok(total > 70, `${total} acordes conferidos`);
});

test('busca no acervo: sem acento e sem caixa, por título e por autor, o título primeiro', () => {
  assert.deepEqual(['Ó Abre Alas', '  Se ESTA rua,  fosse minha! ', 'Último Desejo', null].map(normalizarBusca), ['o abre alas', 'se esta rua fosse minha', 'ultimo desejo', '']);
  const titulos = (q, max) => buscarNoAcervo(ACERVO, q, max).map((m) => m.titulo);
  assert.deepEqual(titulos('peixe'), ['Peixe Vivo']);
  assert.deepEqual(titulos('PEIXÉ  vivo'), ['Peixe Vivo']);
  assert.deepEqual(titulos('vivo peixe'), ['Peixe Vivo'], 'palavras em qualquer ordem');
  assert.deepEqual(titulos('ultimo'), ['Último Desejo']);
  assert.deepEqual(titulos('abre alas'), ['Ó Abre Alas']);
  assert.deepEqual(titulos('noel').sort(), ['Palpite Infeliz', 'Último Desejo'], 'por autor');
  assert.deepEqual(titulos('noel rosa palpite'), ['Palpite Infeliz'], 'título e autor juntos');
  assert.deepEqual(titulos('chiquinha'), ['Ó Abre Alas']);
  assert.deepEqual(titulos('hino'), ['Hino à Bandeira Nacional', 'Hino da Independência do Brasil']);
  assert.deepEqual(titulos('hino', 1), ['Hino à Bandeira Nacional']);
  assert.equal(titulos('sa')[0], 'Samba Lelê', 'título que começa pela busca vem antes');
  assert.ok(titulos('sa').includes('Sapo Cururu'));
  assert.deepEqual(titulos('grace'), ['Amazing Grace']);
  for (const nada of ['', ' ', 'o', 'zzzz', 'música que não existe', '<script>', '† †']) assert.deepEqual(titulos(nada).length && nada, 0, nada);
  assert.deepEqual(buscarNoAcervo(null, 'peixe'), []);
  assert.deepEqual(['peixe-vivo', 'Peixe', '../x', '', 7, 'a'.repeat(61)].map(idDeAcervo), ['peixe-vivo', '', '', '', '', '']);
});

test('tela: busca antes dos links, lista navegável, autoria e a marca da harmonização visíveis, nos cinco idiomas', async () => {
  const tela = lerFonte('js/ui/musica.js').replace(/\r\n/g, '\n');
  for (const chave of ['musica.acervo.secao', 'musica.acervo.achados', 'musica.acervo.nada', 'musica.acervo.harmonizacao', 'musica.acervo.harmonizacaoAjuda', 'musica.acervo.credito', 'musica.acervo.dominioPublico',
    'musica.acervo.tradicionalMarca', 'musica.acervo.erro']) assert.ok(tela.includes(`'${chave}'`), chave);
  assert.ok(tela.indexOf('estadoDaBusca,\n      achados,') < tela.indexOf("h('div', { class: 'musica-acoes' }, links)"), 'os resultados do acervo vêm antes dos links dos sites');
  assert.match(tela, /role: 'status', 'aria-live': 'polite' \}\);\n  const autoresDe/, 'o número de músicas achadas é anunciado');
  assert.match(tela, /ArrowDown[\s\S]{0,200}ArrowUp[\s\S]{0,300}Escape/, 'a lista anda com as setas e Esc volta ao campo');
  assert.match(tela, /href: obra\.fonte\.url, target: '_blank', rel: 'noopener noreferrer'/, 'o crédito da letra é um link que abre em outra aba');
  // abrir uma música usa o caminho do texto colado
  assert.match(tela, /function abrirObra\(m\) \{\n    campo\.value = m\.texto;[\s\S]{0,300}analisar\(true\);\n  \}/);
  assert.match(tela, /campo\.addEventListener\('input', \(\) => \{ obraDoTexto = ''; gravarDepois\(\); \}\)/, 'texto editado deixa de ser a obra do acervo');
  for (const idioma of IDIOMAS) {
    const a = CATALOGOS[idioma].musica.acervo;
    assert.ok(a.harmonizacao.length > 15 && a.harmonizacaoAjuda.length > 60 && a.ajuda.length > 60, idioma);
    assert.match(t('musica.acervo.secao', { n: 25 }, idioma), /\(25\)/);
    for (const n of [1, 2, 8]) assert.match(t('musica.acervo.achados', { n }, idioma), new RegExp(`^${n} `));
    assert.notEqual(t('musica.acervo.achados', { n: 1 }, idioma), t('musica.acervo.achados', { n: 2 }, idioma).replace('2', '1'), `${idioma}: plural`);
    assert.equal(t('musica.acervo.letraEMusica', { nome: 'Noel Rosa (†1937)' }, idioma).endsWith('Noel Rosa (†1937)'), true);
    assert.equal(t('musica.acervo.tituloComAno', { titulo: 'Ó Abre Alas', ano: 1899 }, idioma), 'Ó Abre Alas (1899)', 'o título não é traduzido');
    assert.ok(CATALOGOS[idioma].sobre.limites.itens[0].length > 120, `${idioma}: a tela Sobre diz o que o acervo tem`);
  }
  assert.match(CATALOGOS['pt-BR'].sobre.limites.itens[0], /domínio público.*a revisar.*Não busca nada em site algum/);
  // a música guardada lembra qual obra do acervo está aberta (só o id, saneado)
  const { sanearMusica } = await import('../src/acordes/js/musica-local.js');
  assert.equal(sanearMusica({ nome: 'Peixe Vivo', texto: 'C G', tom: 0, acervo: 'peixe-vivo' }).acervo, 'peixe-vivo');
  for (const ruim of ['<b>', '../../x', 9, null, 'Peixe Vivo']) assert.equal(sanearMusica({ acervo: ruim }).acervo, '');
});

test('regra do app e documentos: só domínio público ou tradicional, com autoria em acervo/FONTES.md', () => {
  const guia = readFileSync(join(RAIZ, 'CLAUDE.md'), 'utf8');
  assert.match(guia, /acervo\/FONTES\.md/);
  assert.match(guia, /domínio público/);
  assert.match(guia, /gerar_acervo\.mjs/);
  const fontes = readFileSync(join(PASTA_DO_ACERVO, 'FONTES.md'), 'utf8');
  assert.match(fontes, /\| No app \|/);
  assert.match(fontes, /revisão humana por músico/);
  // o deploy não leva a pasta acervo/ nem o gerador: o pacote já está no código
  const ignorados = readFileSync(join(RAIZ, '.vercelignore'), 'utf8');
  assert.match(ignorados, /^\/acervo\/$/m);
});
