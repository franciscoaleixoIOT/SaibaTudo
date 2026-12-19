// Configurações: idioma, aparência, instalação do app, IA na nuvem (opt-in: chave do modo automático), "Ajudar a melhorar o app" (opt-in próprio:
// chave + fila + "Apagar fila"; js/melhoria.js) e apagar os dados deste aparelho (inclui a fila e o consentimento).
import { h, icon } from '../dom.js';
import { IDIOMAS, NOMES_IDIOMAS, caminhoPrivacidade, idiomaAtual, t } from '../i18n/index.js';
import { instalar, instrucoes, jaInstalado, podeInstalarAgora } from '../install.js';
import { filaMelhoria } from '../melhoria.js';
import { FONTES, NIVEIS, TEMAS, apagar, aplicarAparencia, carregar, salvar } from '../prefs.js';
import { botaoAtualizacao } from './sobre.js';
import { kvEl, toast } from './componentes.js';

function radios(nome, legenda, opcoes, atual, aoMudar) {
  return h('fieldset', { class: 'radios' }, h('legend', null, legenda),
    opcoes.map(([valor, rotulo]) => h('label', { class: 'radio' }, h('input', { type: 'radio', name: nome, value: valor, checked: valor === atual, onChange: () => aoMudar(valor) }), h('span', null, rotulo))));
}

/** <select> de idioma (endônimos), usado aqui e na barra do app. `aoMudar(idioma)` é definido por app.js (grava, limpa o contexto e re-renderiza). */
export function seletorIdioma({ id = 'sel-idioma', classe = 'campo', aoMudar, ariaLabel = null }) {
  return h('select', { id, class: classe, 'aria-label': ariaLabel, onChange: (e) => aoMudar?.(e.target.value) },
    IDIOMAS.map((i) => h('option', { value: i, selected: i === idiomaAtual(), lang: i }, NOMES_IDIOMAS[i])));
}

export function viewConfig({ store, mudarIdioma }) {
  let prefs = carregar();
  // relê as preferências antes de gravar: a fila do "Ajudar a melhorar o app" pode ter mudado em segundo plano (envio de um lote)
  const mudar = (campo, valor) => { prefs = { ...carregar(), [campo]: valor }; salvar(prefs); aplicarAparencia(prefs); toast(t('ui.config.salva')); };

  const fila = filaMelhoria();
  const contagemFila = h('p', { class: 'pequeno mudo', role: 'status', 'aria-live': 'polite', id: 'melhoria-fila' });
  const atualizarFila = () => { const n = fila.pendentes().length; contagemFila.textContent = t('ui.melhoria.fila', { n }); botaoFila.disabled = n === 0; };
  const botaoFila = h('button', { class: 'btn btn-contorno peq', type: 'button', id: 'melhoria-apagar-fila', onClick: () => { fila.limpar(); atualizarFila(); toast(t('ui.melhoria.filaApagada')); } },
    icon('trash', 16), t('ui.melhoria.apagarFila'));
  const aoMudarMelhoria = (ligada) => {
    mudar('melhoriaConsentida', ligada);
    if (!ligada) fila.limpar(); // desligou: o que ainda não foi enviado é apagado
    else fila.enviarSePreciso().catch(() => {}).finally(atualizarFila);
    atualizarFila();
  };
  atualizarFila();

  const blocoInstalar = h('div');
  const atualizarInstalar = () => {
    const ins = instrucoes();
    blocoInstalar.replaceChildren(jaInstalado() ? h('p', { class: 'mudo' }, t('ui.config.jaInstalado'))
      : podeInstalarAgora() ? h('button', { class: 'btn btn-primario', type: 'button', onClick: async () => { await instalar(); atualizarInstalar(); } }, icon('download', 18), t('ui.config.instalarApp'))
        : h('div', null, h('p', { class: 'mudo' }, ins.titulo), h('ul', { class: 'lista-pontos' }, ins.passos.map((p) => h('li', null, p)))));
  };
  atualizarInstalar();
  // vindo do botão da barra (/quimica/configuracoes#instalar): leva o foco às instruções de instalação
  if (globalThis.location?.hash === '#instalar') setTimeout(() => { const g = document.getElementById('instalar'); g?.focus?.(); g?.scrollIntoView?.({ block: 'start' }); }, 50);

  const status = h('p', { class: 'pequeno mudo', role: 'status', 'aria-live': 'polite' });
  const botaoApagar = h('button', { class: 'btn btn-contorno peq perigo', type: 'button', onClick: async () => {
    if (botaoApagar.dataset.confirma !== '1') { botaoApagar.dataset.confirma = '1'; botaoApagar.textContent = t('ui.config.confirmar'); return; }
    apagar();
    try { if (globalThis.caches) for (const k of await caches.keys()) if (k.startsWith('quimica-')) await caches.delete(k); } catch { /* ignorado */ }
    try { const regs = await navigator.serviceWorker?.getRegistrations?.(); for (const r of regs ?? []) if (r.scope.endsWith('/quimica/')) await r.unregister(); } catch { /* ignorado */ }
    status.textContent = t('ui.config.apagados');
    setTimeout(() => location.assign('/quimica/'), 600);
  } }, icon('trash', 16), t('ui.config.apagar'));

  const no = h('div', { class: 'tela-corpo' },
    h('h1', { id: 'titulo-pagina', tabindex: '-1' }, t('ui.config.titulo')),
    h('div', { class: 'grupo' }, t('ui.config.idioma')),
    h('div', null, h('label', { class: 'rotulo-campo', for: 'sel-idioma' }, t('ui.config.idioma')), seletorIdioma({ aoMudar: mudarIdioma }), h('p', { class: 'ajuda-campo' }, t('ui.config.idiomaAjuda'))),
    h('div', { class: 'grupo' }, t('ui.config.aparencia')),
    radios('tema', t('ui.config.tema'), Object.keys(TEMAS).map((k) => [k, t(`ui.prefs.tema.${k}`)]), prefs.tema, (v) => mudar('tema', v)),
    radios('fonte', t('ui.config.tamanhoTexto'), Object.keys(FONTES).map((k) => [k, t(`ui.prefs.fonte.${k}`)]), prefs.tamanhoFonte, (v) => mudar('tamanhoFonte', v)),
    h('div', { class: 'grupo', id: 'instalar', tabindex: '-1' }, t('ui.config.instalar')), blocoInstalar,
    h('div', { class: 'grupo' }, t('ui.config.ia')),
    h('p', { class: 'aviso-caixa discreto' }, icon('info', 16), t('ui.config.iaAviso')),
    radios('nivel', t('ui.config.nivel'), Object.keys(NIVEIS).map((k) => [k, t(`ui.prefs.nivel.${k}`)]), prefs.nivel, (v) => mudar('nivel', v)),
    h('p', { class: 'ajuda-campo' }, t('ui.config.nivelAjuda')),
    h('label', { class: 'chave' }, h('input', { type: 'checkbox', id: 'nuvem-automatica', checked: prefs.nuvemAutomatica === true, onChange: (e) => mudar('nuvemAutomatica', e.target.checked === true) }),
      h('span', null, h('strong', null, t('ui.config.nuvemAutomatica')), h('span', { class: 'ajuda-campo' }, t('ui.config.nuvemAutomaticaAjuda')))),
    h('div', { class: 'grupo', id: 'melhoria' }, t('ui.melhoria.titulo')),
    h('label', { class: 'chave' }, h('input', { type: 'checkbox', id: 'melhoria-consentida', checked: prefs.melhoriaConsentida === true, onChange: (e) => aoMudarMelhoria(e.target.checked === true) }),
      h('span', null, h('strong', null, t('ui.melhoria.chave')), h('span', { class: 'ajuda-campo' }, t('ui.melhoria.chaveAjuda')))),
    contagemFila, botaoFila,
    h('div', { class: 'grupo' }, t('ui.config.dados')),
    kvEl([{ rotulo: t('ui.config.versaoPacote'), valor: String(store.versao) }, { rotulo: t('ui.config.assinatura'), valor: t(`ui.config.assinaturaValor.${store.sig.estado}`) }]),
    botaoAtualizacao(store),
    h('div', { class: 'grupo' }, t('ui.config.privacidade')),
    h('p', { class: 'pequeno mudo' }, t('ui.config.privacidadeTexto'), h('a', { href: caminhoPrivacidade() }, t('ui.config.politica')), '.'),
    botaoApagar, status);
  return { titulo: t('ui.config.titulo'), node: no };
}
