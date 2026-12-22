// Botão "Perguntar à IA na nuvem" em cada resposta do assistente (docs/PADRAO_ASSISTENTE.md §3): opt-in por pergunta (diálogo de consentimento)
// ou contínuo (chave "IA na nuvem automática" em Configurações). Em caso de falha, aviso claro no idioma; nunca botão quebrado. O texto gerado
// entra na mesma resposta, rotulado com o nome do modelo (answers.rotuloOrigem), abaixo da resposta montada no aparelho, que permanece.
import { h, icon } from '../dom.js';
import { idiomaAtual, t } from '../i18n/index.js';
import { lexico } from '../nlu/lex/index.js';
import { MODOS_LLMS, NuvemExplica, contextoDoEstado, trechosDaPergunta } from '../nuvem.js';
import { carregar, installId, salvar } from '../prefs.js';
import { ganchos } from './inicio.js';

let nuvem = null;

/** Diálogo de consentimento (por pergunta). Resolve true/false; com "lembrar", grava o modo automático. */
function pedirConsentimento() {
  return new Promise((resolve) => {
    const lembrar = h('input', { type: 'checkbox', id: 'nuvem-lembrar' });
    const dlg = h('dialog', { class: 'dialogo' },
      h('form', { method: 'dialog', onSubmit: (e) => { e.preventDefault(); fechar(true); } },
        h('h2', null, t('ui.nuvem.botao')),
        h('p', { class: 'pequeno' }, t('ui.nuvem.consentimento')),
        h('label', { class: 'chave' }, lembrar, h('span', null, t('ui.nuvem.lembrar'))),
        h('div', { class: 'resposta-acoes' },
          h('button', { type: 'submit', class: 'btn btn-primario' }, t('ui.nuvem.confirmar')),
          h('button', { type: 'button', class: 'btn btn-contorno', onClick: () => fechar(false) }, t('ui.nuvem.cancelar')))));
    const fechar = (ok) => {
      if (ok && lembrar.checked) salvar({ ...carregar(), nuvemAutomatica: true });
      dlg.close(); dlg.remove(); resolve(ok);
    };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); fechar(false); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

/** Liga o gancho do assistente. Chamar uma vez, antes de iniciarApp. */
export function iniciarNuvemUI({ fetch = undefined } = {}) {
  nuvem = new NuvemExplica({ fetch: fetch ?? ((...a) => globalThis.fetch(...a)), installId });
  ganchos.aoResponder = ({ ultima, vetores, estado, acrescentar }) => {
    if (!ultima || ultima.resposta.gerado) return;
    let modoAtual = 'intuitivo';
    let jaConsentiuNesta = false;
    let jaGerou = false;
    let ocupado = false;
    const cacheModos = new Map();

    const aviso = h('p', { class: 'aviso-caixa discreto pequeno', role: 'status', hidden: true });
    const botoesModo = [];
    const atualizarPills = () => {
      for (const b of botoesModo) {
        const ativo = b.dataset.modo === modoAtual;
        b.setAttribute('aria-pressed', ativo ? 'true' : 'false');
        b.classList.toggle('on', ativo);
        b.disabled = ocupado;
      }
    };
    const barraModos = h('div', { class: 'ia-modos', role: 'group', 'aria-label': t('ui.nuvem.modoAria') },
      ...MODOS_LLMS.map((m) => {
        const b = h('button', {
          type: 'button',
          class: `pilula-modo${m === modoAtual ? ' on' : ''}`,
          'aria-pressed': m === modoAtual ? 'true' : 'false',
          onClick: () => {
            if (ocupado) return;
            modoAtual = m;
            atualizarPills();
            if (jaGerou) pedir(m);
          },
        }, t(`ui.nuvem.modos.${m}`));
        b.dataset.modo = m;
        botoesModo.push(b);
        return b;
      }));

    const botao = h('button', { type: 'button', class: 'btn btn-contorno peq', onClick: () => pedir(modoAtual) }, icon('cloud', 16), t('ui.nuvem.botao'));

    async function pedir(modo = modoAtual) {
      if (ocupado) return;
      modoAtual = MODOS_LLMS.includes(modo) ? modo : 'intuitivo';
      if (cacheModos.has(modoAtual)) {
        atualizarPills();
        acrescentar({ gerado: cacheModos.get(modoAtual), extras: [barraModos, aviso] });
        return;
      }
      if (!jaConsentiuNesta && carregar().nuvemAutomatica !== true && !(await pedirConsentimento())) return;
      jaConsentiuNesta = true;
      ocupado = true;
      botao.disabled = true;
      atualizarPills();
      botao.replaceChildren(h('span', { class: 'spinner peq', 'aria-hidden': 'true' }), ' ', t('ui.nuvem.consultando'));
      aviso.hidden = true;
      const idioma = idiomaAtual();
      const pedido = {
        q: ultima.pergunta,
        idioma,
        modo: modoAtual,
        contexto: contextoDoEstado(estado, vetores, idioma),
        trechos: trechosDaPergunta(ultima.parsed, idioma, lexico(idioma)),
      };
      let r = await nuvem.perguntar(pedido);
      // demorou ou falhou: se a IA estava dormindo, avisa, espera ela ligar e pergunta mais uma vez (a mesma pergunta, já consentida)
      if (!r.ok && (r.motivo === 'timeout' || r.motivo === 'rede')) {
        const aoEsperar = () => { aviso.replaceChildren(icon('info', 14), ' ', t('ui.nuvem.acordando')); aviso.hidden = false; };
        const { pronta, dormia } = await nuvem.esperarPronta({ continuar: () => botao.isConnected, aoEsperar });
        if (pronta && (dormia || r.motivo === 'timeout')) r = await nuvem.perguntar(pedido);
        aviso.hidden = true;
      }
      ocupado = false;
      atualizarPills();
      if (r.ok) {
        jaGerou = true;
        const bloco = { texto: r.answer, modelo: r.model, modo: r.modo };
        cacheModos.set(modoAtual, bloco);
        acrescentar({ gerado: bloco, extras: [barraModos, aviso] });
        return;
      }
      botao.disabled = false;
      botao.replaceChildren(icon('cloud', 16), t('ui.nuvem.botao'));
      aviso.replaceChildren(icon('info', 14), ' ', t(`ui.nuvem.falha.${r.motivo}`));
      aviso.hidden = false;
    }
    acrescentar({ extras: [barraModos, botao, aviso] });
    // modo automático: só quando o app não entendeu (padrão dos apps SaibaTudo); nas outras respostas o botão fica à mão
    if (carregar().nuvemAutomatica === true && ultima.resposta.intencao === 'DESCONHECIDA') pedir(modoAtual);
  };
}
