// Aplicativo (SPA) de /acordes/: casca (barra, abas, rodapé), idioma, rotas e telas. Mesmo desenho dos outros apps SaibaTudo.
// Idioma: ?lang= → preferência → navegador → pt-BR; o seletor (globo na barra e Configurações) grava a preferência e re-renderiza.
// As rotas (/acordes/afinacoes…) não mudam com o idioma.
import { h, icon, anunciar } from './dom.js';
import { aplicarIdiomaAoDocumento, definirIdioma, detectarIdioma, idiomaAtual, t } from './i18n/index.js';
import { aoMudarInstalacao, iniciarInstalacao, instalar, jaInstalado, podeInstalarAgora } from './install.js';
import { aoAplicarAparencia, aplicarAparencia, carregar, proximoTema, salvar, salvarIdioma } from './prefs.js';
import { viewAcordes } from './ui/acordes.js';
import { viewAfinacoes } from './ui/afinacoes.js';
import { viewBanco } from './ui/banco.js';
import { roteador, toast } from './ui/componentes.js';
import { seletorIdioma, viewConfig } from './ui/config.js';
import { viewMusica } from './ui/musica.js';
import { viewPlugins } from './ui/plugins.js';
import { viewProgressao } from './ui/progressao.js';
import { viewSobre } from './ui/sobre.js';

export { toast };

const BASE = '/acordes/';
const S = { shell: null, primeira: true, aoSair: null };

/** Abas: rota, chave do rótulo no catálogo e ícone. */
const ABAS = [
  ['/acordes/', 'acordes', 'acorde'], ['/acordes/progressao', 'progressao', 'forward'], ['/acordes/musica', 'musica', 'musica'], ['/acordes/afinacoes', 'afinacoes', 'afinar'], ['/acordes/banco', 'banco', 'bookmark'], ['/acordes/plugins', 'plugins', 'wave'], ['/acordes/sobre', 'sobre', 'info']
];

const ROTAS = [
  [/^\/acordes\/?$/, viewAcordes],
  [/^\/acordes\/progressao\/?$/, viewProgressao],
  [/^\/acordes\/musica\/?$/, viewMusica],
  [/^\/acordes\/afinacoes\/?$/, viewAfinacoes],
  [/^\/acordes\/banco\/?$/, viewBanco],
  [/^\/acordes\/plugins\/?$/, viewPlugins],
  [/^\/acordes\/sobre\/?$/, viewSobre],
  [/^\/acordes\/configuracoes\/?$/, viewConfig]
];

const ROTA_COMPARTILHAR_RX = /^\/acordes\/compartilhar\/?$/;

/** Tela de um caminho, ou null. */
export function resolverRota(pathname) {
  for (const [rx, view] of ROTAS) if (rx.test(pathname)) return { view };
  return null;
}

const raiz = () => document.getElementById('app');

function viewNaoEncontrada() {
  return { titulo: t('app.naoEncontrada.titulo'), node: h('div', null,
    h('h1', { class: 'titulo-pagina', id: 'titulo-pagina', tabindex: '-1' }, t('app.naoEncontrada.titulo')),
    h('p', { class: 'sub-pagina' }, t('app.naoEncontrada.texto')), h('a', { class: 'btn btn-primario', href: '/acordes/' }, t('app.naoEncontrada.inicio'))) };
}

/**
 * Escolhe o idioma inicial e aplica ao documento. `?lang=` grava a preferência (por `salvar`, injetável nos testes). Devolve o idioma efetivo.
 * @param {{url?: URL, prefs?: object, navegador?: readonly string[], salvar?: (idioma: string) => void}} [o]
 */
export function iniciarIdioma({ url = new URL(location.href), prefs = carregar(), navegador = globalThis.navigator?.languages ?? [], salvar: gravar = salvarIdioma } = {}) {
  const { idioma, origem } = detectarIdioma({ url, prefs, navegador });
  definirIdioma(idioma);
  if (origem === 'url' && prefs.idioma !== idioma) gravar(idioma);
  aplicarIdiomaAoDocumento();
  return idioma;
}

/** Troca o idioma em tempo de execução: grava a preferência, re-renderiza a casca e a tela atual. */
export async function mudarIdioma(novo) {
  const efetivo = definirIdioma(novo);
  salvarIdioma(efetivo);
  aplicarIdiomaAoDocumento();
  try {
    const url = new URL(location.href);
    if (efetivo === 'pt-BR') url.searchParams.delete('lang'); else url.searchParams.set('lang', efetivo);
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  } catch { /* sem history: segue */ }
  if (S.shell) montarShell();
  await renderizar();
  toast(t('app.idiomaTrocado'));
  return efetivo;
}

/** Página principal do site no idioma atual (a home existe em todos os idiomas deste app). */
export const urlPortal = (idioma = idiomaAtual()) => (idioma === 'pt-BR' ? '/' : `/${idioma}/`);

const ICONE_TEMA = { SISTEMA: 'contrast', CLARO: 'sun', ESCURO: 'moon' };

/** Botão de tema da barra: Auto → Claro → Escuro, gravado na preferência do site inteiro (prefs.js). */
function botaoTema() {
  const rot = h('span', { class: 'tema-rot' });
  const ic = h('span', { class: 'tema-ic', 'aria-hidden': 'true' });
  const btn = h('button', { type: 'button', id: 'btn-tema', class: 'btn-tema', onClick: () => {
    const p = { ...carregar(), tema: proximoTema(btn.dataset.tema) };
    salvar(p);
    aplicarAparencia(p);
  } }, ic, rot);
  const atualizar = (tema) => {
    if (btn.dataset.tema === tema) return;
    btn.dataset.tema = tema;
    const nome = t(`prefs.tema.${tema}`);
    btn.setAttribute('aria-label', t('app.temaAria', { tema: nome }));
    btn.title = t('app.temaTitulo', { tema: nome });
    rot.textContent = t(`app.temaRot.${tema}`);
    ic.replaceChildren(icon(ICONE_TEMA[tema], 18));
    // a opção de Configurações, se estiver na tela, acompanha o botão
    for (const r of document.querySelectorAll('input[type="radio"][name="tema"]')) r.checked = r.value === tema;
  };
  atualizar(carregar().tema);
  return { btn, atualizar };
}

function montarShell() {
  const conteudo = h('main', { id: 'conteudo', class: 'conteudo', tabindex: '-1' });
  const nav = h('nav', { class: 'abas', 'aria-label': t('app.secoes') }, h('ul', null, ABAS.map(([href, chave, ic]) => h('li', null, h('a', { href, 'data-aba': href }, icon(ic, 18), t(`app.abas.${chave}`))))));
  const idiomaEl = h('label', { class: 'appbar-idioma' }, h('span', { class: 'btn-icone claro', 'aria-hidden': 'true' }, icon('globe', 22)),
    seletorIdioma({ id: 'sel-idioma-barra', classe: 'appbar-select', aoMudar: mudarIdioma, ariaLabel: t('app.idioma') }));
  const instalarEl = h('span', { class: 'appbar-instalar' });
  const atualizarInstalar = () => instalarEl.replaceChildren(...(!jaInstalado()
    ? [h('button', { type: 'button', class: 'btn-icone claro btn-instalar-barra', 'aria-label': t('config.instalarApp'), title: t('config.instalarApp'),
      onClick: () => (podeInstalarAgora() ? instalar() : irPara('/acordes/configuracoes#instalar')) }, icon('download', 22))] : []));
  atualizarInstalar();
  if (!S.pararInstalacao) S.pararInstalacao = aoMudarInstalacao(() => S.shell?.atualizarInstalar?.());
  const tema = botaoTema();
  if (!S.pararTema) {
    S.pararTema = aoAplicarAparencia((p) => S.shell?.atualizarTema?.(p.tema));
    // tema trocado em outra aba (ou na página principal, ao voltar pelo navegador): a barra acompanha
    const reler = () => aplicarAparencia(carregar());
    window.addEventListener('storage', (e) => { if (e.key === 'st26:prefs') reler(); });
    window.addEventListener('pageshow', (e) => { if (e.persisted) reler(); });
  }
  const portalEl = h('a', { class: 'appbar-portal', href: urlPortal(), 'aria-label': t('app.portalAria'), title: t('app.portalAria') },
    icon('home', 20), h('span', { class: 'appbar-portal-rot' }, t('app.portal')));
  const topo = h('header', { class: 'appbar' },
    h('a', { class: 'appbar-marca', href: '/acordes/', 'aria-label': t('app.marcaAria') },
      h('img', { class: 'appbar-logo', src: '/acordes/brand/acordes-icon.svg', width: '38', height: '38', alt: '' }),
      h('div', { class: 'appbar-textos' }, h('div', { class: 'appbar-titulo' }, t('marca')), h('div', { class: 'appbar-sub' }, t('app.marcaSub')))),
    h('div', { class: 'appbar-acoes' }, portalEl, idiomaEl, instalarEl, tema.btn, h('a', { class: 'btn-icone claro', href: '/acordes/configuracoes', 'aria-label': t('app.configuracoes'), title: t('app.configuracoes'), 'data-aba': '/acordes/configuracoes' }, icon('settings', 22))));
  const rodape = h('footer', { class: 'rodape' },
    h('a', { href: '/acordes/sobre' }, t('app.rodape.sobre')), h('a', { href: '/acordes/configuracoes' }, t('app.rodape.configuracoes')),
    h('p', null, t('app.rodape.projeto')));
  raiz().replaceChildren(h('div', { class: 'app' }, h('div', { class: 'topo-fixo' }, topo, nav), conteudo, rodape));
  const pular = document.querySelector('a.skip');
  if (pular) pular.textContent = t('html.pular');
  S.shell = { conteudo, nav, atualizarInstalar, atualizarTema: tema.atualizar };
}

function marcarAba(pathname) {
  for (const a of raiz().querySelectorAll('a[data-aba]')) {
    const href = a.getAttribute('data-aba');
    const ativo = href === BASE ? pathname === '/acordes' || pathname === BASE : pathname.startsWith(href);
    if (ativo) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
}

export async function renderizar() {
  const url = new URL(location.href);
  // /acordes/compartilhar é o destino do "Compartilhar" do celular: o POST é atendido pelo service worker, que leva à tela Música.
  // Um GET que chegue aqui (endereço digitado, ou o app ainda sem service worker) vira a tela Música com o aviso; nada é enviado.
  if (ROTA_COMPARTILHAR_RX.test(url.pathname)) {
    url.pathname = '/acordes/musica';
    url.searchParams.set('compartilhado', 'semapp');
    try { history.replaceState(history.state, '', url.pathname + url.search); } catch { /* sem history */ }
  } else if ((url.pathname === '/acordes' || url.pathname === BASE) && url.searchParams.has('p')) {
    url.pathname = '/acordes/progressao';
    try { history.replaceState(history.state, '', url.pathname + url.search + url.hash); } catch { /* sem history */ }
  }
  S.aoSair?.();
  S.aoSair = null;
  const rota = resolverRota(url.pathname) ?? { view: viewNaoEncontrada };
  marcarAba(url.pathname);
  let r;
  try {
    r = await rota.view({ query: url.searchParams, navegar: irPara, mudarIdioma, renderizar });
  } catch (e) {
    r = { titulo: t('app.erro.titulo'), node: h('div', { class: 'tela-corpo' }, h('h1', { class: 'titulo-pagina', id: 'titulo-pagina', tabindex: '-1' }, t('app.erro.titulo')), h('p', { class: 'mudo' }, t('app.erro.texto', { msg: e instanceof Error ? e.message : String(e) })), h('a', { class: 'btn btn-primario', href: '/acordes/' }, t('app.naoEncontrada.inicio'))) };
  }
  S.aoSair = typeof r.aoSair === 'function' ? r.aoSair : null;
  S.shell.conteudo.replaceChildren(r.node);
  document.title = t('app.tituloJanela', { titulo: r.titulo });
  r.depois?.();
  if (!S.primeira) {
    const alvo = S.shell.conteudo.querySelector('#titulo-pagina');
    let ancora = null;
    try { ancora = url.hash ? S.shell.conteudo.querySelector(url.hash) : null; } catch { ancora = null; }
    if (ancora) ancora.scrollIntoView(); else { window.scrollTo(0, 0); alvo?.focus({ preventScroll: true }); }
    anunciar(`${r.titulo}`);
  }
  S.primeira = false;
}

export function irPara(href, { substituir = false } = {}) {
  const url = new URL(href, location.origin);
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) { location.assign(href); return undefined; }
  if (idiomaAtual() !== 'pt-BR' && !url.searchParams.has('lang')) url.searchParams.set('lang', idiomaAtual());
  if (url.pathname + url.search + url.hash !== location.pathname + location.search + location.hash) history[substituir ? 'replaceState' : 'pushState']({}, '', url.pathname + url.search + url.hash);
  return renderizar();
}
roteador.ir = irPara;

/** Interceptação de cliques em links internos (sem recarregar a página). */
function interceptarLinks(e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[href]');
  if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;
  if (!resolverRota(url.pathname)) return; // arquivos: navegação normal
  e.preventDefault();
  irPara(url.pathname + url.search + url.hash);
}

export async function iniciarApp() {
  aplicarAparencia(carregar());
  iniciarIdioma();
  iniciarInstalacao();
  montarShell();
  document.addEventListener('click', interceptarLinks);
  window.addEventListener('popstate', () => renderizar());
  await renderizar();
}
