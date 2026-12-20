// Tela Afinações: afinador em tempo real pelo microfone (YIN via FFT, 100% local) + tom de referência por corda +
// buscador de afinações abertas sem passar do limite de tensão (razão 2^(n/6); ver nucleo/tensao.js).
import { tocar, temAudio } from '../audio.js';
import { h, icon, trocar } from '../dom.js';
import { fmtVariacao, t } from '../i18n/index.js';
import { iniciarMicrofone } from '../microfone.js';
import { textoDaAfinacao } from '../nucleo/afinacao.js';
import { analisarNota, cordaMaisProxima } from '../nucleo/audio/afinador.js';
import { interpretarCifra } from '../nucleo/cifra.js';
import { frequenciaDeMidi } from '../nucleo/notas.js';
import { LIMITES, afinacoesParaAcorde, variacaoPercentual } from '../nucleo/tensao.js';
import { atualizar, carregar } from '../prefs.js';
import { mensagemDeErroDeCifra } from './acordes.js';
import { afinacaoEmUso, anunciar, avisoEl, caixaComHistorico, chip, cifraDeExemplo, contexto, roteador, seletorDeAcorde, seletorDeAfinacao } from './componentes.js';

const EXEMPLOS = ['Cm', 'D', 'G', 'Dsus4', 'Em7', 'C6'];
const OPCOES_LA4 = [432, 440, 442];
const SVG_NS = 'http://www.w3.org/2000/svg';
const semitons = (n) => (n === 0 ? '0' : n > 0 ? `+${n}` : `−${-n}`);
const fmtCents = (c) => (c === 0 ? '0' : c > 0 ? `+${c}` : `−${-c}`);
const fmtHz = (hz) => (hz >= 100 ? hz.toFixed(1) : hz.toFixed(2)).replace('.', ',');

function elSvg(tag, attrs = {}, filhos = []) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const f of filhos) el.appendChild(f);
  return el;
}

/** Cria o medidor analógico SVG (-50..+50 cents) sem estilos inline (compatível com CSP style-src 'self'). */
function criarMedidorSvg() {
  const ponteiro = elSvg('g', { class: 'af-ponteiro', transform: 'translate(120, 0)' }, [
    elSvg('line', { x1: 0, y1: 6, x2: 0, y2: 34, class: 'af-ponteiro-haste' }),
    elSvg('circle', { cx: 0, cy: 20, r: 5.5, class: 'af-ponteiro-ponto' })
  ]);
  const marcas = [-50, -25, -10, 0, 10, 25, 50].map((c) => {
    const x = 120 + (c / 50) * 102;
    const grande = c === 0 || Math.abs(c) === 50;
    return elSvg('line', {
      x1: x.toFixed(1),
      y1: grande ? 8 : 13,
      x2: x.toFixed(1),
      y2: grande ? 32 : 27,
      class: c === 0 ? 'af-marca-centro' : 'af-marca'
    });
  });
  const svg = elSvg('svg', {
    class: 'af-medidor-svg',
    viewBox: '0 0 240 40',
    role: 'img',
    'aria-label': t('afinador.medidorAria')
  }, [
    elSvg('rect', { x: 18, y: 17, width: 204, height: 6, rx: 3, class: 'af-trilho' }),
    elSvg('rect', { x: 109.8, y: 15, width: 20.4, height: 10, rx: 4, class: 'af-zona-ok' }),
    ...marcas,
    ponteiro
  ]);
  const mover = (cents) => {
    const limitado = Math.max(-50, Math.min(50, cents));
    const x = 120 + (limitado / 50) * 102;
    ponteiro.setAttribute('transform', `translate(${x.toFixed(1)}, 0)`);
  };
  return { svg, mover };
}

export function viewAfinacoes({ query }) {
  const estado = {
    cifra: (query.get('c') ?? '').trim().slice(0, 80) || null,
    timerGuia: null,
    botaoGuia: null,
    mic: null,
    micAtivo: false,
    la4: 440,
    afinacaoPersonalizada: null,
    cordaFixa: null,
    ultimaCordaIdx: null,
    afinadas: new Set(),
    desdeAfinado: 0,
    indiceAfinando: null
  };

  const resultado = h('section', { class: 'resultado', 'aria-live': 'polite' });

  // ---- painel do afinador pelo microfone ----
  const erroAfinador = h('div', { class: 'af-erro' });
  const faixaCordas = h('div', { class: 'chips af-faixa', role: 'group', 'aria-label': t('afinador.titulo') });
  const visorAlvo = h('p', { class: 'af-alvo mini mudo' });
  const visorNota = h('div', { class: 'af-nota-grande' }, '—');
  const visorAcao = h('p', { class: 'af-acao' }, t('afinador.parado'));
  const visorHz = h('p', { class: 'af-hz mini mudo' }, '');
  const medidor = criarMedidorSvg();
  const visor = h('div', { class: 'af-visor af-estado-espera', 'aria-live': 'off' },
    visorAlvo,
    visorNota,
    medidor.svg,
    visorAcao,
    visorHz);

  const btnMic = h('button', { type: 'button', class: 'btn btn-primario af-btn-mic' }, icon('mic', 18), t('afinador.ligar'));
  const btnOuvirAlvo = h('button', { type: 'button', class: 'btn btn-contorno peq af-btn-tom' }, icon('play', 16), t('afinador.tocarTom'));
  const selLa4 = h('select', {
    id: 'af-la4',
    class: 'campo af-la4-sel',
    'aria-label': t('afinador.refLa'),
    onChange: (e) => {
      estado.la4 = Number(e.target.value) || 440;
      atualizarCordasAfinador();
    }
  }, OPCOES_LA4.map((hz) => h('option', { value: String(hz), selected: hz === estado.la4 }, `${hz} Hz`)));

  const afinacaoDoAfinador = () => estado.afinacaoPersonalizada ?? afinacaoEmUso(carregar());

  const definirEstadoVisor = (classe) => {
    visor.classList.remove('af-estado-espera', 'af-estado-afinado', 'af-estado-apertar', 'af-estado-afrouxar');
    visor.classList.add(classe);
  };

  const tocarCordaIndice = (idx) => {
    const af = afinacaoDoAfinador();
    const ord = af.ordens[idx];
    if (!ord) return;
    tocar(ord.notas.map((n) => n.midi), { duracao: 2.0, la4: estado.la4 });
  };

  const atualizarResumoAlvo = (idx) => {
    const af = afinacaoDoAfinador();
    const ctx = contexto(carregar());
    if (idx == null || !af.ordens[idx]) {
      visorAlvo.textContent = '';
      return;
    }
    const num = af.ordens.length - idx;
    const notas = af.ordens[idx].notas;
    const rotulo = notas.map((n) => ctx.nota(n, true)).join('+');
    const hzAlvo = frequenciaDeMidi(notas[0].midi, estado.la4);
    visorAlvo.textContent = t('afinador.cordaAlvo', { n: num, nota: rotulo, hz: fmtHz(hzAlvo) });
  };

  const marcarBotaoAtivo = (idxAtivo) => {
    for (const b of faixaCordas.querySelectorAll('button[data-corda]')) {
      const idx = Number(b.dataset.corda);
      b.classList.toggle('af-corda-ouvindo', idxAtivo === idx);
      b.classList.toggle('af-corda-ok', estado.afinadas.has(idx));
    }
  };

  const resetarLeitura = () => {
    estado.desdeAfinado = 0;
    estado.indiceAfinando = null;
    definirEstadoVisor('af-estado-espera');
    medidor.mover(0);
    visorNota.textContent = '—';
    visorHz.textContent = '';
    visorAcao.textContent = estado.micAtivo ? t('afinador.aguardando') : t('afinador.parado');
    atualizarResumoAlvo(estado.cordaFixa);
    marcarBotaoAtivo(null);
  };

  function atualizarCordasAfinador() {
    const af = afinacaoDoAfinador();
    const ctx = contexto(carregar());
    const n = af.ordens.length;
    if (estado.cordaFixa != null && estado.cordaFixa >= n) estado.cordaFixa = null;

    const btnAuto = h('button', {
      type: 'button',
      class: `chip${estado.cordaFixa == null ? ' ativo' : ''}`,
      'aria-pressed': String(estado.cordaFixa == null),
      onClick: () => {
        estado.cordaFixa = null;
        atualizarCordasAfinador();
        if (!estado.micAtivo) resetarLeitura();
      }
    }, t('afinador.auto'));

    const botoesCordas = af.ordens.map((o, idx) => {
      const num = n - idx;
      const rotulo = o.notas.map((x) => ctx.nota(x, true)).join('+');
      const selecionada = estado.cordaFixa === idx;
      const pronta = estado.afinadas.has(idx);
      return h('button', {
        type: 'button',
        class: `chip af-corda-chip${selecionada ? ' ativo' : ''}${pronta ? ' af-corda-ok' : ''}`,
        'data-corda': String(idx),
        'aria-pressed': String(selecionada),
        'aria-label': t('afinador.cordaBotao', { n: num, nota: rotulo }),
        onClick: () => {
          estado.cordaFixa = selecionada ? null : idx;
          estado.ultimaCordaIdx = idx;
          atualizarCordasAfinador();
          if (temAudio() && carregar().som) tocarCordaIndice(idx);
          atualizarResumoAlvo(estado.cordaFixa ?? idx);
        }
      }, h('span', { class: 'af-corda-num' }, `${num}ª`), ' ', h('strong', null, rotulo), pronta ? h('span', { class: 'af-ok-sinal', 'aria-hidden': 'true' }, ' ✓') : null);
    });

    faixaCordas.replaceChildren(btnAuto, ...botoesCordas);
    btnOuvirAlvo.hidden = !(temAudio() && carregar().som);
    atualizarResumoAlvo(estado.cordaFixa ?? estado.ultimaCordaIdx);
  }

  const pararMicrofone = () => {
    if (estado.mic) {
      const m = estado.mic;
      estado.mic = null;
      m.parar();
    }
    estado.micAtivo = false;
    btnMic.replaceChildren(icon('mic', 18), t('afinador.ligar'));
    btnMic.classList.remove('af-mic-ativo');
    resetarLeitura();
  };

  btnOuvirAlvo.addEventListener('click', () => {
    const af = afinacaoDoAfinador();
    const idx = estado.cordaFixa ?? estado.ultimaCordaIdx ?? 0;
    if (af.ordens[idx]) tocarCordaIndice(idx);
  });

  btnMic.addEventListener('click', async () => {
    if (estado.micAtivo) {
      pararMicrofone();
      return;
    }
    pararGuia();
    erroAfinador.replaceChildren();
    estado.micAtivo = true;
    btnMic.replaceChildren(icon('x', 18), t('afinador.parar'));
    btnMic.classList.add('af-mic-ativo');
    resetarLeitura();

    const sessao = await iniciarMicrofone({
      aoLeitura: (leitura) => {
        if (!estado.micAtivo) return;
        if (!leitura) {
          resetarLeitura();
          return;
        }
        const af = afinacaoDoAfinador();
        const ctx = contexto(carregar());
        const alvo = cordaMaisProxima(leitura.hz, af, { la4: estado.la4, indiceFixo: estado.cordaFixa });
        const det = analisarNota(leitura.hz, estado.la4);
        if (!alvo || !det) return;

        estado.ultimaCordaIdx = alvo.indice;
        visorNota.textContent = ctx.nota(det.nota, true);
        visorAlvo.textContent = t('afinador.cordaAlvo', {
          n: alvo.numeroCorda,
          nota: ctx.nota(alvo.notaAlvo, true),
          hz: fmtHz(alvo.frequenciaAlvo)
        });
        visorHz.textContent = t('afinador.leituraHz', {
          hz: fmtHz(leitura.hz),
          cents: t('afinador.cents', { n: fmtCents(alvo.cents) })
        });
        medidor.mover(alvo.centsMedidor);
        marcarBotaoAtivo(alvo.indice);

        if (alvo.estado === 'afinado') {
          definirEstadoVisor('af-estado-afinado');
          visorAcao.textContent = t('afinador.afinado');
          const agora = performance.now();
          if (estado.indiceAfinando !== alvo.indice) {
            estado.indiceAfinando = alvo.indice;
            estado.desdeAfinado = agora;
          } else if (agora - estado.desdeAfinado >= 550 && !estado.afinadas.has(alvo.indice)) {
            estado.afinadas.add(alvo.indice);
            atualizarCordasAfinador();
          }
        } else if (alvo.estado === 'apertar') {
          estado.indiceAfinando = null;
          definirEstadoVisor('af-estado-apertar');
          visorAcao.textContent = t('afinador.apertar');
        } else {
          estado.indiceAfinando = null;
          definirEstadoVisor('af-estado-afrouxar');
          visorAcao.textContent = t('afinador.afrouxar');
        }
      },
      aoErro: (codigo) => {
        estado.mic = null;
        estado.micAtivo = false;
        btnMic.replaceChildren(icon('mic', 18), t('afinador.ligar'));
        btnMic.classList.remove('af-mic-ativo');
        resetarLeitura();
        trocar(erroAfinador, avisoEl(t(`afinador.erros.${codigo}`), { erro: true }));
      },
      aoParar: () => {
        estado.mic = null;
        if (estado.micAtivo) {
          estado.micAtivo = false;
          btnMic.replaceChildren(icon('mic', 18), t('afinador.ligar'));
          btnMic.classList.remove('af-mic-ativo');
          resetarLeitura();
        }
      }
    });
    if (sessao && estado.micAtivo) estado.mic = sessao;
    else if (sessao) sessao.parar();
  });

  const painelAfinador = h('section', { class: 'painel painel-afinador', 'aria-label': t('afinador.titulo') },
    h('div', { class: 'af-cab' },
      h('div', null,
        h('h2', { class: 'painel-titulo' }, t('afinador.titulo')),
        h('p', { class: 'ajuda-campo' }, t('afinador.sub'))),
      h('div', { class: 'af-cab-acoes' },
        h('label', { class: 'af-la4-grupo' }, h('span', { class: 'sr-only' }, t('afinador.refLa')), selLa4),
        btnMic)),
    erroAfinador,
    faixaCordas,
    visor,
    h('div', { class: 'af-rodape' },
      btnOuvirAlvo,
      h('p', { class: 'mini mudo' }, t('afinador.privacidade'))));

  // ---- guia de áudio das afinações abertas ----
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
          tocar(midisRef, { duracao: 0.7, la4: estado.la4 });
          estado.timerGuia = setTimeout(() => {
            estado.timerGuia = null;
            if (resultado.isConnected) tocar(midisAlvo, { duracao: 1.8, la4: estado.la4 });
          }, 520);
        } else {
          tocar(midisAlvo, { duracao: 1.8, la4: estado.la4 });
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
    const notasTexto = c.ordens.map((o) => o.notas.map((x) => ctx.nota(x, true)).join('')).join(' ');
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
                tocar(atual.midisRef, { duracao: 0.6, la4: estado.la4 });
                estado.timerGuia = setTimeout(() => {
                  if (estado.botaoGuia !== esteBtn || !resultado.isConnected) return;
                  tocar(atual.midisAlvo, { duracao: 1.4, la4: estado.la4 });
                  idx++;
                  estado.timerGuia = setTimeout(passo, 1150);
                }, 500);
              } else {
                tocar(atual.midisAlvo, { duracao: 1.4, la4: estado.la4 });
                idx++;
                estado.timerGuia = setTimeout(passo, 1050);
              }
            };
            passo();
          },
        }, icon('play', 16), t('afinacoes.guiaCordaACorda'))
      : null;
    const btnAfinarOpcao = h('button', {
      type: 'button',
      class: 'btn btn-contorno peq',
      onClick: () => {
        pararGuia();
        estado.afinacaoPersonalizada = { ordens: c.ordens, escalaMm: referencia.escalaMm };
        estado.afinadas.clear();
        estado.cordaFixa = null;
        atualizarCordasAfinador();
        resetarLeitura();
        anunciar(t('afinador.usandoOpcao', { nome, notas: notasTexto }));
        painelAfinador.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      }
    }, icon('mic', 16), t('afinador.afinarOpcao'));

    return h('article', { class: 'cartao-afinacao' },
      h('h3', null, t('afinacoes.opcaoN', { n: i + 1 }), ' ', h('code', null, notasTexto)),
      h('p', { class: 'etiquetas' }, etiquetas),
      h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela-dados' },
        h('caption', { class: 'sr-only' }, t('afinacoes.tabelaLegenda', { nome })),
        h('thead', null, h('tr', null, [t('afinacoes.colCorda'), t('afinacoes.colDe'), t('afinacoes.colPara'), t('afinacoes.colSemitons'), t('afinacoes.colTensao')].map((x) => h('th', { scope: 'col' }, x)))),
        h('tbody', null, linhas))),
      h('p', { class: 'mini mudo' }, t('afinacoes.media', { pct: fmtVariacao(c.mediaPercentual) })),
      h('div', { class: 'cartao-diagrama-acoes' },
        podeOuvir ? h('button', { type: 'button', class: 'btn-icone', 'aria-label': t('afinacoes.ouvir'), title: t('afinacoes.ouvir'), onClick: () => { pararGuia(); tocar(midis, { la4: estado.la4 }); } }, icon('play', 20)) : null,
        btnGuia,
        btnAfinarOpcao,
        h('button', { type: 'button', class: 'btn btn-texto peq', onClick: () => {
          pararGuia();
          pararMicrofone();
          atualizar({ afinacao: texto, afinacaoId: null, escalaMm: Math.round(referencia.escalaMm) });
          roteador.ir(`/acordes/?c=${encodeURIComponent(nome)}`);
        } }, icon('forward', 16), t('afinacoes.usar'))));
  }

  function mostrar() {
    pararGuia();
    estado.afinacaoPersonalizada = null;
    estado.afinadas.clear();
    atualizarCordasAfinador();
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
    painelAfinador,
    h('section', { class: 'painel painel-montador', 'aria-label': t('afinacoes.campo') },
      montador.el,
      h('details', { class: 'opcoes digitar-detalhes' },
        h('summary', null, t('acordes.digitar')),
        h('label', { class: 'campo-rotulo', for: 'campo-aberta' }, t('afinacoes.campo')), caixa.el,
        h('div', { class: 'chips sugestoes', role: 'group', 'aria-label': t('acordes.exemplos') }, EXEMPLOS.map((x) => cifraDeExemplo(x)).map((c) => chip({ rotulo: c, ariaLabel: t('afinacoes.exemploAria', { cifra: c }), onClick: () => { buscar(c); } }))))),
    resultado);
  mostrar();
  return {
    titulo: t('afinacoes.tituloAba'),
    node: no,
    aoSair: () => {
      pararGuia();
      pararMicrofone();
    }
  };
}
