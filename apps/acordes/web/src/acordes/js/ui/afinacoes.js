// Tela Afinações: a partir da afinação de referência, encontra afinações em que as cordas soltas formam o acorde pedido, sem passar do
// limite de tensão. Mostra, por corda, a nota nova, os semitons e a variação de tensão (razão 2^(n/6); ver nucleo/tensao.js).
import { tocar, temAudio } from '../audio.js';
import { h, icon, trocar } from '../dom.js';
import { fmtVariacao, t } from '../i18n/index.js';
import { textoDaAfinacao } from '../nucleo/afinacao.js';
import { interpretarCifra } from '../nucleo/cifra.js';
import { LIMITES, afinacoesParaAcorde, variacaoPercentual } from '../nucleo/tensao.js';
import { atualizar, carregar } from '../prefs.js';
import { mensagemDeErroDeCifra } from './acordes.js';
import { afinacaoEmUso, anunciar, avisoEl, caixaComHistorico, chip, cifraDeExemplo, contexto, roteador, seletorDeAcorde, seletorDeAfinacao } from './componentes.js';

const EXEMPLOS = ['Cm', 'D', 'G', 'Dsus4', 'Em7', 'C6'];
const semitons = (n) => (n === 0 ? '0' : n > 0 ? `+${n}` : `−${-n}`);

export function viewAfinacoes({ query }) {
  const estado = { cifra: (query.get('c') ?? '').trim().slice(0, 80) || null, timerGuia: null, botaoGuia: null };
  const resultado = h('section', { class: 'resultado', 'aria-live': 'polite' });

  const pararGuia = () => {
    if (estado.timerGuia) { clearTimeout(estado.timerGuia); estado.timerGuia = null; }
    for (const tr of resultado.querySelectorAll('tr.af-tocando')) tr.classList.remove('af-tocando');
    if (estado.botaoGuia) {
      estado.botaoGuia.replaceChildren(icon('play', 16), t('afinacoes.guiaCordaACorda'));
      estado.botaoGuia = null;
    }
  };

  function cartao(c, i, referencia, nome, ctx) {
    const n = c.ordens.length;
    const podeOuvir = temAudio() && carregar().som;
    const linhasPorOrdem = [];
    const linhas = c.ordens.map((o, k) => {
      const numCorda = n - k;
      const de = referencia.ordens[k].notas.map((x) => ctx.nota(x, true)).join('+');
      const para = o.notas.map((x) => ctx.nota(x, true)).join('+');
      const midisRef = referencia.ordens[k].notas.map((x) => x.midi);
      const midisAlvo = o.notas.map((x) => x.midi);
      const classe = o.delta > 0 ? 'sobe' : o.delta < 0 ? 'desce' : 'igual';
      const tocarCorda = () => {
        pararGuia();
        if (o.delta !== 0) {
          tocar(midisRef, { duracao: 0.7 });
          estado.timerGuia = setTimeout(() => {
            estado.timerGuia = null;
            if (resultado.isConnected) tocar(midisAlvo, { duracao: 1.8 });
          }, 520);
        } else {
          tocar(midisAlvo, { duracao: 1.8 });
        }
      };
      const btnSom = podeOuvir
        ? h('button', {
            type: 'button',
            class: 'btn-icone af-som-corda',
            'aria-label': o.delta !== 0 ? t('afinacoes.ouvirCorda', { n: numCorda, de, para }) : t('afinacoes.ouvirCordaIgual', { n: numCorda, para }),
            title: o.delta !== 0 ? `${de} → ${para}` : para,
            onClick: tocarCorda,
          }, icon('play', 14))
        : null;
      const tr = h('tr', { class: classe },
        h('th', { scope: 'row' }, String(numCorda)), h('td', null, de), h('td', null, h('strong', null, para), ' ', h('span', { class: 'grau' }, o.rotulo), btnSom),
        h('td', { class: 'num' }, semitons(o.delta)), h('td', { class: 'num' }, fmtVariacao(o.percentual)));
      linhasPorOrdem.push({ tr, midisRef, midisAlvo, delta: o.delta });
      return tr;
    }).reverse(); // a corda 1 (a mais aguda no braço) primeiro, como nas tabelas de encordoamento
    const etiquetas = [
      c.igual ? h('span', { class: 'tag tag-verde' }, t('afinacoes.igual')) : h('span', { class: 'tag' }, t('afinacoes.mudanca', { n: c.total })),
      c.faltam.length ? h('span', { class: 'tag tag-ouro' }, t('afinacoes.faltam', { graus: c.faltam.join(', ') })) : h('span', { class: 'tag tag-verde' }, t('afinacoes.completo')),
      h('span', { class: c.tonicaNoBaixo ? 'tag tag-verde' : 'tag' }, c.tonicaNoBaixo ? t('afinacoes.baixoCerto') : t('afinacoes.baixoOutro')),
      c.paraCima > 0 ? h('span', { class: 'tag tag-no' }, t('afinacoes.sobe')) : null
    ];
    const texto = textoDaAfinacao(c);
    const midis = c.ordens.flatMap((o) => o.notas.map((x) => x.midi));
    const btnGuia = podeOuvir
      ? h('button', {
          type: 'button',
          class: 'btn btn-contorno peq',
          onClick: (e) => {
            const esteBtn = e.currentTarget;
            if (estado.botaoGuia === esteBtn) { pararGuia(); return; }
            pararGuia();
            estado.botaoGuia = esteBtn;
            esteBtn.replaceChildren(icon('x', 16), t('progressao.pararSequencia'));
            let idx = 0;
            const passo = () => {
              if (estado.botaoGuia !== esteBtn || !resultado.isConnected || idx >= linhasPorOrdem.length) {
                pararGuia();
                return;
              }
              for (const it of linhasPorOrdem) it.tr.classList.remove('af-tocando');
              const atual = linhasPorOrdem[idx];
              atual.tr.classList.add('af-tocando');
              if (atual.delta !== 0) {
                tocar(atual.midisRef, { duracao: 0.6 });
                estado.timerGuia = setTimeout(() => {
                  if (estado.botaoGuia !== esteBtn || !resultado.isConnected) return;
                  tocar(atual.midisAlvo, { duracao: 1.4 });
                  idx++;
                  estado.timerGuia = setTimeout(passo, 1150);
                }, 500);
              } else {
                tocar(atual.midisAlvo, { duracao: 1.4 });
                idx++;
                estado.timerGuia = setTimeout(passo, 1050);
              }
            };
            passo();
          },
        }, icon('play', 16), t('afinacoes.guiaCordaACorda'))
      : null;
    return h('article', { class: 'cartao-afinacao' },
      h('h3', null, t('afinacoes.opcaoN', { n: i + 1 }), ' ', h('code', null, c.ordens.map((o) => o.notas.map((x) => ctx.nota(x, true)).join('')).join(' '))),
      h('p', { class: 'etiquetas' }, etiquetas),
      h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela-dados' },
        h('caption', { class: 'sr-only' }, t('afinacoes.tabelaLegenda', { nome })),
        h('thead', null, h('tr', null, [t('afinacoes.colCorda'), t('afinacoes.colDe'), t('afinacoes.colPara'), t('afinacoes.colSemitons'), t('afinacoes.colTensao')].map((x) => h('th', { scope: 'col' }, x)))),
        h('tbody', null, linhas))),
      h('p', { class: 'mini mudo' }, t('afinacoes.media', { pct: fmtVariacao(c.mediaPercentual) })),
      h('div', { class: 'cartao-diagrama-acoes' },
        podeOuvir ? h('button', { type: 'button', class: 'btn-icone', 'aria-label': t('afinacoes.ouvir'), title: t('afinacoes.ouvir'), onClick: () => { pararGuia(); tocar(midis); } }, icon('play', 20)) : null,
        btnGuia,
        h('button', { type: 'button', class: 'btn btn-texto peq', onClick: () => {
          pararGuia();
          atualizar({ afinacao: texto, afinacaoId: null, escalaMm: Math.round(referencia.escalaMm) });
          roteador.ir(`/acordes/?c=${encodeURIComponent(nome)}`);
        } }, icon('forward', 16), t('afinacoes.usar'))));
  }

  function mostrar() {
    pararGuia();
    if (!estado.cifra) { resultado.replaceChildren(); return; }
    const prefs = carregar();
    const ctx = contexto(prefs);
    const referencia = afinacaoEmUso(prefs);
    let acorde;
    try { acorde = interpretarCifra(estado.cifra, { alema: ctx.alema }); } catch (e) {
      trocar(resultado, avisoEl(mensagemDeErroDeCifra(e), { erro: true }));
      return;
    }
    const nome = ctx.acorde(acorde);
    const r = afinacoesParaAcorde(referencia, acorde, { subirMax: prefs.subirMax, descerMax: prefs.descerMax, max: 8 });
    const cabecalho = [
      h('h2', { class: 'resultado-titulo', id: 'resultado-titulo', tabindex: '-1' }, t('afinacoes.resultado', { nome })),
      h('p', { class: 'resultado-notas' }, t('acordes.notasDoAcorde'), acorde.tons.filter((x) => x.papel !== 'baixo').map((tom) => h('span', { class: tom.papel === 'tonica' ? 'tag tag-ouro' : 'tag' }, `${ctx.nota(tom.nota)} `, h('span', { class: 'grau' }, tom.rotulo))))
    ];
    if (!r.candidatas.length) {
      const cordas = r.semSaida.map((k) => referencia.ordens.length - k).sort((a, b) => a - b).join(', ');
      trocar(resultado, ...cabecalho, avisoEl(t('afinacoes.semSaida', { cordas, descer: prefs.descerMax, subir: prefs.subirMax }), { erro: true }));
      anunciar(t('afinacoes.nenhuma'));
      return;
    }
    trocar(resultado, ...cabecalho,
      prefs.subirMax > 0 ? avisoEl(t('afinacoes.avisoSubir', { pct: fmtVariacao(variacaoPercentual(prefs.subirMax)) }), { icone: 'warning' }) : null,
      r.truncada ? avisoEl(t('afinacoes.avisoTruncada')) : null,
      h('div', { class: 'grade-afinacoes' }, r.candidatas.map((c, i) => cartao(c, i, referencia, nome, ctx))),
      avisoEl(t('afinacoes.avisoSeguranca'), { icone: 'warning' }));
    anunciar(t('afinacoes.anuncio', { nome, n: r.candidatas.length }));
  }

  const buscar = (texto) => {
    estado.cifra = texto;
    montador.sincronizar(texto);
    try {
      const url = new URL(location.href);
      url.searchParams.set('c', texto);
      history.replaceState(history.state, '', url.pathname + url.search);
    } catch { /* sem history */ }
    mostrar();
    try { interpretarCifra(texto, { alema: contexto().alema }); } catch { return false; }
    return true;
  };

  const montador = seletorDeAcorde({ comBaixo: false, inicial: estado.cifra, aoEscolher: buscar });
  const caixa = caixaComHistorico({ id: 'campo-aberta', rotulo: t('afinacoes.campo'), exemplo: t('afinacoes.exemplo'), chaveHistorico: 'historicoAbertas', aoEnviar: buscar, rotuloEnviar: t('afinacoes.buscar') });
  const afinacaoUi = seletorDeAfinacao({ aoMudar: mostrar, idBase: 'ref' });

  const seletor = (id, valor, valores, rotuloDe, campo) => h('select', { id, class: 'campo', onChange: (e) => { atualizar({ [campo]: Number(e.target.value) }); mostrar(); } },
    valores.map((v) => h('option', { value: String(v), selected: v === valor }, rotuloDe(v))));
  const prefs = carregar();
  const limites = h('div', { class: 'opcoes-grade' },
    h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('afinacoes.descer')),
      seletor('lim-descer', prefs.descerMax, Array.from({ length: LIMITES.descerTeto }, (_, i) => i + 1), (v) => t('afinacoes.descerOpcao', { n: v, pct: fmtVariacao(variacaoPercentual(-v)) }), 'descerMax'),
      h('span', { class: 'ajuda-campo' }, t('afinacoes.descerAjuda'))),
    h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('afinacoes.subir')),
      seletor('lim-subir', prefs.subirMax, Array.from({ length: LIMITES.subirTeto + 1 }, (_, i) => i), (v) => (v === 0 ? t('afinacoes.subirNunca') : t('afinacoes.subirOpcao', { n: v, pct: fmtVariacao(variacaoPercentual(v)) })), 'subirMax'),
      h('span', { class: 'ajuda-campo' }, t('afinacoes.subirAjuda'))));

  const no = h('div', null,
    h('div', { class: 'hero' }, h('h1', { id: 'titulo-pagina', tabindex: '-1' }, t('afinacoes.titulo')), h('p', null, t('afinacoes.sub'))),
    h('section', { class: 'painel painel-inst', 'aria-label': t('afinacoes.referencia') }, h('h2', { class: 'painel-titulo' }, t('afinacoes.referencia')), h('p', { class: 'ajuda-campo' }, t('afinacoes.referenciaAjuda')), afinacaoUi.el, limites),
    h('section', { class: 'painel painel-montador', 'aria-label': t('afinacoes.campo') },
      montador.el,
      h('details', { class: 'opcoes digitar-detalhes' },
        h('summary', null, t('acordes.digitar')),
        h('label', { class: 'campo-rotulo', for: 'campo-aberta' }, t('afinacoes.campo')), caixa.el,
        h('div', { class: 'chips sugestoes', role: 'group', 'aria-label': t('acordes.exemplos') }, EXEMPLOS.map((x) => cifraDeExemplo(x)).map((c) => chip({ rotulo: c, ariaLabel: t('afinacoes.exemploAria', { cifra: c }), onClick: () => { buscar(c); } }))))),
    resultado);
  mostrar();
  return { titulo: t('afinacoes.tituloAba'), node: no, aoSair: pararGuia };
}
