// Configurações: idioma, aparência, nomes das notas e escrita das cifras, diagrama (canhoto, rótulos), som, instalação e apagar os dados.
import { apagarBanco } from '../banco-local.js';
import { h, icon, trocar } from '../dom.js';
import { IDIOMAS, NOMES_IDIOMAS, escritaDeCifras, estiloDeNotas, idiomaAtual, t } from '../i18n/index.js';
import { instalar, instrucoes, jaInstalado, podeInstalarAgora } from '../install.js';
import { apagarMusica } from '../musica-local.js';
import { ESCRITAS, FONTES, NOTACOES, ROTULOS, TEMAS, apagar, aplicarAparencia, atualizar, carregar } from '../prefs.js';
import { toast } from './componentes.js';

function radios(nome, legenda, opcoes, atual, aoMudar, ajuda = null) {
  return h('fieldset', { class: 'radios' }, h('legend', null, legenda), ajuda ? h('p', { class: 'ajuda-campo' }, ajuda) : null,
    opcoes.map(([valor, rotulo]) => h('label', { class: 'radio' }, h('input', { type: 'radio', name: nome, value: valor, checked: valor === atual, onChange: () => aoMudar(valor) }), h('span', null, rotulo))));
}

function chave(id, rotulo, ajuda, marcado, aoMudar) {
  return h('label', { class: 'chave' }, h('input', { type: 'checkbox', id, checked: marcado, onChange: (e) => aoMudar(e.target.checked === true) }),
    h('span', null, h('strong', null, rotulo), h('span', { class: 'ajuda-campo' }, ajuda)));
}

/** <select> de idioma (endônimos), usado aqui e na barra do app. `aoMudar(idioma)` é definido por app.js (grava e re-renderiza). */
export function seletorIdioma({ id = 'sel-idioma', classe = 'campo', aoMudar, ariaLabel = null }) {
  return h('select', { id, class: classe, 'aria-label': ariaLabel, onChange: (e) => aoMudar?.(e.target.value) },
    IDIOMAS.map((i) => h('option', { value: i, selected: i === idiomaAtual(), lang: i }, NOMES_IDIOMAS[i])));
}

export function viewConfig({ mudarIdioma }) {
  const prefs = carregar();
  const mudar = (campo, valor) => { aplicarAparencia(atualizar({ [campo]: valor })); toast(t('config.salva')); };

  const blocoInstalar = h('div');
  const atualizarInstalar = () => {
    const ins = instrucoes();
    trocar(blocoInstalar, jaInstalado() ? h('p', { class: 'mudo' }, t('config.jaInstalado'))
      : podeInstalarAgora() ? h('button', { class: 'btn btn-primario', type: 'button', onClick: async () => { await instalar(); atualizarInstalar(); } }, icon('download', 18), t('config.instalarApp'))
        : h('div', null, h('p', { class: 'mudo' }, ins.titulo), h('ul', { class: 'lista-pontos' }, ins.passos.map((p) => h('li', null, p)))));
  };
  atualizarInstalar();
  if (globalThis.location?.hash === '#instalar') setTimeout(() => { const g = document.getElementById('instalar'); g?.focus?.(); g?.scrollIntoView?.({ block: 'start' }); }, 50);

  const status = h('p', { class: 'pequeno mudo', role: 'status', 'aria-live': 'polite' });
  const botaoApagar = h('button', { class: 'btn btn-contorno peq perigo', type: 'button', onClick: async () => {
    if (botaoApagar.dataset.confirma !== '1') { botaoApagar.dataset.confirma = '1'; trocar(botaoApagar, icon('trash', 16), t('config.confirmar')); return; }
    apagar();
    apagarBanco();
    apagarMusica();
    try { if (globalThis.caches) for (const k of await caches.keys()) if (k.startsWith('acordes-')) await caches.delete(k); } catch { /* ignorado */ }
    try { const regs = await navigator.serviceWorker?.getRegistrations?.(); for (const r of regs ?? []) if (r.scope.endsWith('/acordes/')) await r.unregister(); } catch { /* ignorado */ }
    status.textContent = t('config.apagados');
    setTimeout(() => location.assign('/acordes/'), 600);
  } }, icon('trash', 16), t('config.apagar'));

  const notacaoDoIdioma = t(`prefs.notacao.${estiloDeNotas('auto').tipo}`);
  const escritaDoIdioma = t(`prefs.escrita.${escritaDeCifras('auto')}`);
  const no = h('div', { class: 'tela-corpo' },
    h('h1', { class: 'titulo-pagina', id: 'titulo-pagina', tabindex: '-1' }, t('config.titulo')),
    h('h2', { class: 'grupo' }, t('config.idioma')),
    h('div', null, h('label', { class: 'campo-rotulo', for: 'sel-idioma' }, t('config.idioma')), seletorIdioma({ aoMudar: mudarIdioma }), h('p', { class: 'ajuda-campo' }, t('config.idiomaAjuda'))),
    h('h2', { class: 'grupo' }, t('config.aparencia')),
    radios('tema', t('config.tema'), Object.keys(TEMAS).map((k) => [k, t(`prefs.tema.${k}`)]), prefs.tema, (v) => mudar('tema', v)),
    radios('fonte', t('config.tamanhoTexto'), Object.keys(FONTES).map((k) => [k, t(`prefs.fonte.${k}`)]), prefs.tamanhoFonte, (v) => mudar('tamanhoFonte', v)),
    h('h2', { class: 'grupo' }, t('config.notas')),
    radios('notacao', t('config.notacao'), NOTACOES.map((k) => [k, k === 'auto' ? t('prefs.notacao.auto', { nome: notacaoDoIdioma }) : t(`prefs.notacao.${k}`)]), prefs.notacao, (v) => mudar('notacao', v), t('config.notacaoAjuda')),
    radios('escrita', t('config.escrita'), ESCRITAS.map((k) => [k, k === 'auto' ? t('prefs.escrita.auto', { nome: escritaDoIdioma }) : t(`prefs.escrita.${k}`)]), prefs.escrita, (v) => mudar('escrita', v), t('config.escritaAjuda')),
    h('h2', { class: 'grupo' }, t('config.diagrama')),
    radios('rotulos', t('config.rotulos'), ROTULOS.map((k) => [k, t(`prefs.rotulos.${k}`)]), prefs.rotulos, (v) => mudar('rotulos', v)),
    chave('canhoto', t('config.canhoto'), t('config.canhotoAjuda'), prefs.canhoto, (v) => mudar('canhoto', v)),
    chave('som', t('config.som'), t('config.somAjuda'), prefs.som, (v) => mudar('som', v)),
    h('h2', { class: 'grupo', id: 'instalar', tabindex: '-1' }, t('config.instalar')), blocoInstalar,
    h('h2', { class: 'grupo' }, t('config.privacidade')),
    h('p', { class: 'pequeno mudo' }, t('config.privacidadeTexto')),
    botaoApagar, status);
  return { titulo: t('config.titulo'), node: no };
}
