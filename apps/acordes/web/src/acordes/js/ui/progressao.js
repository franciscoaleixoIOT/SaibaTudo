// Tela Progressão: pede uma progressão de acordes (por fórmula + tom em 2 toques, montador por toque ou digitando cifras/graus)
// e devolve os diagramas de todos os acordes otimizados em conjunto para conforto ao tocar e facilidade nas transições.
import { temAudio, tocar } from '../audio.js';
import { salvarNoBanco } from '../banco-local.js';
import { copiarTexto, dadosProfessorMusica } from '../contexto-ia.js';
import { midisDaPosicao } from '../diagrama.js';
import { anunciar, h, icon, trocar } from '../dom.js';
import { t } from '../i18n/index.js';
import { blocoProfessorIa } from '../ia-professor.js';
import { interpretarAfinacao, textoDaAfinacao } from '../nucleo/afinacao.js';
import { nomeDoAcorde, transporAcorde } from '../nucleo/cifra.js';
import { nomeNota, notaDePc } from '../nucleo/notas.js';
import { textoDasCasas } from '../nucleo/posicoes.js';
import { FORMULAS_PROGRESSAO, MODOS_OTIMIZACAO, cifrasDaFormula, grafiaDaTonica, lerProgressao, otimizarProgressao } from '../nucleo/progressao.js';
import { atualizar, carregar } from '../prefs.js';
import { mensagemDeErroDeCifra } from './acordes.js';
import { afinacaoEmUso, afinacaoPorExtenso, avisoEl, caixaComHistorico, cartaoDiagrama, chip, contexto, seletorDeAcorde, seletorDeAfinacao, toast } from './componentes.js';

const EXEMPLOS_RAPIDOS = [
  'C - G - Am - F',
  'Dm7 - G7 - Cmaj7',
  'Am - F - C - G',
  'Em7 - A7 - Dmaj7 - Bm7',
  'I - vi - ii7 - V7',
];

function aplicarUrl(query) {
  const a = query?.get('a');
  if (a) {
    try {
      const af = interpretarAfinacao(a.slice(0, 160));
      if (textoDaAfinacao(af) !== carregar().afinacao) {
        atualizar({ afinacao: textoDaAfinacao(af), afinacaoId: af.id ?? null, escalaMm: Math.round(af.escalaMm) });
      }
    } catch { /* ignora afinação inválida */ }
  }
  const capo = Number(query?.get('capo'));
  if (query?.has('capo') && Number.isInteger(capo) && capo >= 0 && capo <= 12) atualizar({ capo });
}

function gravarUrl(textoProg, modo) {
  try {
    const prefs = carregar();
    const url = new URL(location.href);
    if (textoProg) url.searchParams.set('p', textoProg); else url.searchParams.delete('p');
    if (modo && modo !== 'equilibrado') url.searchParams.set('m', modo); else url.searchParams.delete('m');
    url.searchParams.set('a', prefs.afinacao);
    if (prefs.capo) url.searchParams.set('capo', String(prefs.capo)); else url.searchParams.delete('capo');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  } catch { /* sem history */ }
}

/** Descreve de forma prática o que fazer na mão esquerda para passar do acorde A ao B. */
export function dicaDeTransicao(tr) {
  if (!tr) return '';
  if (tr.mesmaPosicao) return t('progressao.dicaMesma');
  const partes = [];
  if (tr.ancoras.length > 0) {
    const a0 = tr.ancoras[0];
    if (tr.ancoras.length === 1) {
      partes.push(t('progressao.dicaPivoUm', { dedo: a0.dedo, corda: a0.corda, casa: a0.casa }));
    } else {
      partes.push(t('progressao.dicaPivoVarios', { n: tr.ancoras.length, dedo: a0.dedo, corda: a0.corda, casa: a0.casa }));
    }
  } else if (tr.deslizeCasas !== 0) {
    const sinal = tr.deslizeCasas > 0 ? `+${tr.deslizeCasas}` : String(tr.deslizeCasas);
    partes.push(t('progressao.dicaDeslizeForma', { delta: sinal }));
  } else if (tr.guias.length > 0) {
    const g0 = tr.guias[0];
    partes.push(t('progressao.dicaGuia', { dedo: g0.dedo, corda: g0.corda, de: g0.deCasa, para: g0.paraCasa }));
  } else if (tr.notasComuns > 0) {
    partes.push(t('progressao.dicaNotaComum', { n: tr.notasComuns }));
  }
  if (tr.saltoCasas >= 0.8) {
    partes.push(t('progressao.dicaSalto', { casas: tr.saltoCasas }));
  } else if (!partes.length) {
    partes.push(t('progressao.dicaMesmaRegiao'));
  }
  return partes.join(' · ');
}

export function viewProgressao({ query }) {
  aplicarUrl(query);
  const mInicial = query?.get('m');
  const pInicial = (query?.get('p') ?? '').trim().slice(0, 140);

  const estado = {
    tonicaPc: 0,
    grafia: 'usual',
    formulaId: 'pop',
    modo: MODOS_OTIMIZACAO.includes(mInicial) ? mInicial : 'equilibrado',
    texto: pInicial || 'C - G - Am - F',
    fixas: {},
    tocando: false,
    passoTocando: -1,
    timerAudio: null,
    cifraRascunho: 'Am7',
  };

  const resultado = h('section', { class: 'resultado prog-resultado', 'aria-live': 'polite' });
  const painelRapido = h('div', { class: 'prog-rapido' });
  const filaBarra = h('div', { class: 'prog-fila-wrap' });
  const capoBarra = h('div', { class: 'capo-barra', role: 'group', 'aria-label': t('acordes.capoCurto') });

  const pararSequencia = () => {
    if (estado.timerAudio) { clearTimeout(estado.timerAudio); estado.timerAudio = null; }
    estado.tocando = false;
    estado.passoTocando = -1;
    for (const el of resultado.querySelectorAll('.prog-passo.tocando')) el.classList.remove('tocando');
    const btnPlay = resultado.querySelector('#prog-btn-tocar');
    if (btnPlay) btnPlay.replaceChildren(icon('play', 18), t('progressao.ouvirSequencia'));
  };

  const salvarUm = (posicao, afinacao, acorde, nome, capo) => {
    try {
      const r = salvarNoBanco({
        nome,
        cifra: nomeDoAcorde(acorde, { ascii: true }),
        afinacao: textoDaAfinacao(afinacao),
        afinacaoId: afinacao.id ?? null,
        escalaMm: afinacao.escalaMm,
        capo,
        casas: posicao.casas,
      });
      toast(r.repetido ? t('banco.jaSalvo') : r.gravou ? t('banco.salvo', { nome }) : t('banco.semEspaco'));
    } catch {
      toast(t('erros.inesperado'));
    }
  };

  const aplicarListaDeCifras = (cifras, { limparFixas = true } = {}) => {
    pararSequencia();
    if (limparFixas) estado.fixas = {};
    estado.texto = cifras.join(' - ');
    gravarUrl(estado.texto, estado.modo);
    desenharRapido();
    mostrar();
  };

  const aplicarFormula = (formulaId = estado.formulaId, tonicaPc = estado.tonicaPc) => {
    estado.formulaId = formulaId;
    estado.tonicaPc = tonicaPc;
    const ctx = contexto();
    const cifras = cifrasDaFormula(formulaId, tonicaPc, { escrita: ctx.escrita, alema: ctx.alema, ascii: true });
    aplicarListaDeCifras(cifras);
  };

  function desenharRapido() {
    const ctx = contexto();
    const estiloBotao = { tipo: ctx.alema ? 'alema' : 'letras' };

    const notas = Array.from({ length: 12 }, (_, pc) => {
      const nota = notaDePc(pc, estado.grafia);
      const rot = nomeNota(nota, estiloBotao);
      const on = estado.tonicaPc === pc;
      return h('button', {
        type: 'button',
        class: `pad-btn pad-nota${nota.acidente !== 0 ? ' acid' : ''}${on ? ' on' : ''}`,
        'aria-pressed': on ? 'true' : 'false',
        'aria-label': `${rot} (${ctx.nota(nota)})`,
        onClick: () => aplicarFormula(estado.formulaId, pc),
      }, rot);
    });

    const formulas = FORMULAS_PROGRESSAO.map((f) => {
      const on = estado.formulaId === f.id;
      return h('button', {
        type: 'button',
        class: on ? 'chip prog-formula on' : 'chip prog-formula',
        'aria-pressed': on ? 'true' : 'false',
        onClick: () => aplicarFormula(f.id, estado.tonicaPc),
      }, h('strong', null, t(`progressao.formulas.${f.id}`)), h('span', { class: 'prog-graus-rot' }, f.rotulo));
    });

    trocar(painelRapido,
      h('div', { class: 'montador-cab' },
        h('span', { class: 'campo-rotulo' }, t('progressao.tomBase')),
        h('button', {
          type: 'button',
          class: estado.grafia === 'bemois' ? 'chip montador-acidente on' : 'chip montador-acidente',
          'aria-label': t('acordes.acidentes'),
          onClick: () => {
            estado.grafia = estado.grafia === 'bemois' ? 'sustenidos' : 'bemois';
            desenharRapido();
          },
        }, estado.grafia === 'bemois' ? '♭ → ♯' : '♯ / ♭')),
      h('div', { class: 'pad-notas', role: 'group', 'aria-label': t('progressao.tomBase') }, notas),
      h('span', { class: 'campo-rotulo montador-subrotulo' }, t('progressao.escolherFormula')),
      h('div', { class: 'chips prog-formulas', role: 'group', 'aria-label': t('progressao.escolherFormula') }, formulas));
  }

  function refletirCapo() {
    const prefs = carregar();
    const mudarCapo = (v) => {
      pararSequencia();
      estado.fixas = {};
      atualizar({ capo: v });
      gravarUrl(estado.texto, estado.modo);
      refletirCapo();
      mostrar();
    };
    trocar(capoBarra,
      h('span', { class: 'campo-rotulo capo-rotulo' }, t('acordes.capoCurto')),
      h('div', { class: 'stepper' },
        h('button', { type: 'button', class: 'btn-icone step-btn', 'aria-label': t('acordes.capoMenos'), disabled: prefs.capo <= 0, onClick: () => mudarCapo(Math.max(0, prefs.capo - 1)) }, '−'),
        h('span', { class: prefs.capo > 0 ? 'step-valor ativo' : 'step-valor', 'aria-live': 'polite' }, prefs.capo === 0 ? t('acordes.semCapo') : t('acordes.capoCasa', { n: prefs.capo })),
        h('button', { type: 'button', class: 'btn-icone step-btn', 'aria-label': t('acordes.capoMais'), disabled: prefs.capo >= 12, onClick: () => mudarCapo(Math.min(12, prefs.capo + 1)) }, '+')));
  }

  function mostrar() {
    const prefs = carregar();
    const ctx = contexto(prefs);
    const afinacao = afinacaoEmUso(prefs);
    const lida = lerProgressao(estado.texto, { alema: ctx.alema, tonicaPc: estado.tonicaPc });

    if (!lida.ok) {
      trocar(filaBarra);
      const msg = lida.codigo === 'cifra_invalida' && lida.erro
        ? `${lida.trecho}: ${mensagemDeErroDeCifra(lida.erro)}`
        : lida.codigo === 'cifra_invalida'
          ? t('progressao.cifraInvalida', { trecho: lida.trecho ?? '' })
          : t('progressao.vazia');
      trocar(resultado, avisoEl(msg, { erro: true }));
      return;
    }

    // Barra interativa da fila atual: permite remover um acorde com 1 toque ou transpor tudo ±1 semitom
    const cifrasAtuais = lida.itens.map((it) => nomeDoAcorde(it.acorde, { escrita: ctx.escrita, alema: ctx.alema, ascii: true }));
    const ot = otimizarProgressao(afinacao, lida.itens, {
      modo: estado.modo,
      casas: prefs.casas,
      capo: prefs.capo,
      escolhasFixas: estado.fixas,
    });
    const modoHarm = ot.harmonia?.tom?.modo === 'menor' ? 'menor' : 'maior';
    const transporTudo = (delta) => {
      const novoPc = ((estado.tonicaPc + delta) % 12 + 12) % 12;
      const grafia = grafiaDaTonica(novoPc, modoHarm);
      estado.tonicaPc = novoPc;
      const novas = lida.itens.map((it) => nomeDoAcorde(transporAcorde(it.acorde, delta, grafia), { escrita: ctx.escrita, alema: ctx.alema, ascii: true }));
      aplicarListaDeCifras(novas);
    };

    trocar(filaBarra,
      h('div', { class: 'prog-fila-cab' },
        h('span', { class: 'campo-rotulo' }, t('progressao.filaAtual', { n: cifrasAtuais.length })),
        h('div', { class: 'prog-tom-acoes' },
          h('button', { type: 'button', class: 'btn btn-contorno peq', onClick: () => transporTudo(-1), 'aria-label': t('progressao.descerTom') }, '−1 st'),
          h('button', { type: 'button', class: 'btn btn-contorno peq', onClick: () => transporTudo(1), 'aria-label': t('progressao.subirTom') }, '+1 st'),
          cifrasAtuais.length > 1 ? h('button', { type: 'button', class: 'btn btn-texto peq', onClick: () => aplicarListaDeCifras([cifrasAtuais[0]]) }, t('progressao.limparFila')) : null)),
      h('div', { class: 'chips prog-fila-chips' }, cifrasAtuais.map((c, idx) =>
        h('span', { class: 'prog-chip-item' },
          h('strong', null, `${idx + 1}. ${ctx.acorde(lida.itens[idx].acorde)}`),
          cifrasAtuais.length > 1 ? h('button', {
            type: 'button',
            class: 'prog-chip-rem',
            'aria-label': t('progressao.removerAcorde', { nome: ctx.acorde(lida.itens[idx].acorde) }),
            onClick: () => {
              const nova = cifrasAtuais.filter((_, j) => j !== idx);
              aplicarListaDeCifras(nova);
            },
          }, '×') : null))));

    const seletorModo = h('div', { class: 'prog-modos', role: 'group', 'aria-label': t('progressao.focoRotulo') },
      h('span', { class: 'campo-rotulo' }, t('progressao.focoRotulo')),
      h('div', { class: 'chips' }, MODOS_OTIMIZACAO.map((m) =>
        h('button', {
          type: 'button',
          class: m === estado.modo ? 'chip on' : 'chip',
          'aria-pressed': m === estado.modo ? 'true' : 'false',
          onClick: () => {
            pararSequencia();
            estado.modo = m;
            estado.fixas = {};
            gravarUrl(estado.texto, estado.modo);
            mostrar();
          },
        }, t(`progressao.modos.${m}`)))));

    // Áudio sequencial (toca cada posição otimizada e destaca o cartão ativo)
    const podeOuvir = temAudio() && prefs.som && ot.passos.some((p) => p.posicao);
    const tocarSequencia = () => {
      if (estado.tocando) { pararSequencia(); return; }
      const validos = ot.passos.filter((p) => p.posicao);
      if (!validos.length) return;
      estado.tocando = true;
      const btnPlay = resultado.querySelector('#prog-btn-tocar');
      if (btnPlay) btnPlay.replaceChildren(icon('x', 18), t('progressao.pararSequencia'));
      let k = 0;
      const avancar = () => {
        if (!estado.tocando || !resultado.isConnected || k >= ot.passos.length) { pararSequencia(); return; }
        const passo = ot.passos[k];
        for (const el of resultado.querySelectorAll('.prog-passo')) {
          el.classList.toggle('tocando', Number(el.dataset.passo) === k);
        }
        if (passo.posicao) tocar(midisDaPosicao(passo.posicao));
        k++;
        estado.timerAudio = setTimeout(avancar, 950);
      };
      avancar();
    };

    const salvarTodos = () => {
      let novos = 0;
      for (const p of ot.passos) {
        if (!p.posicao) continue;
        const nome = ctx.acorde(p.acorde);
        try {
          const r = salvarNoBanco({
            nome,
            cifra: nomeDoAcorde(p.acorde, { ascii: true }),
            afinacao: textoDaAfinacao(afinacao),
            afinacaoId: afinacao.id ?? null,
            escalaMm: afinacao.escalaMm,
            capo: prefs.capo,
            casas: p.posicao.casas,
          });
          if (r.gravou && !r.repetido) novos++;
        } catch { /* banco cheio */ }
      }
      toast(t('progressao.salvosNoBanco', { n: novos }));
    };

    const copiarResumo = async () => {
      const inst = afinacao.id ? t(`predefinicoes.${afinacao.id}`) : t('banco.afinacaoPropria');
      const linhas = [
        `${t('marca')} — ${t('progressao.tituloAba')}`,
        `${t('afinacao.instrumento')}: ${inst} (${afinacaoPorExtenso(afinacao, ctx)})${prefs.capo > 0 ? ` · ${t('acordes.capoCasa', { n: prefs.capo })}` : ''}`,
        `${t('progressao.focoRotulo')}: ${t(`progressao.modos.${ot.modo}`)}`,
        ...ot.passos.map((p, i) => {
          const nm = ctx.acorde(p.acorde);
          const casas = p.posicao ? textoDasCasas(p.posicao.casas) : '—';
          const tr = i < ot.transicoes.length ? ot.transicoes[i] : null;
          return `${i + 1}. ${nm}${p.grau ? ` [${p.grau}]` : ''}: ${casas}${tr ? ` → ${dicaDeTransicao(tr)}` : ''}`;
        }),
      ];
      const ok = await copiarTexto(linhas.join('\n'));
      toast(t(ok ? 'ia.copiado' : 'ia.naoCopiou'));
    };

    // Sugestão inteligente de capotraste quando reduz pestanas
    const melhorCapo = ot.capoSugerido?.melhor;
    const bannerCapo = prefs.capo === 0 && melhorCapo && melhorCapo.capo > 0 && ot.resumo.totalPestanas > melhorCapo.pestanas
      ? h('div', { class: 'painel harmonia-card prog-capo-sug' },
          h('p', { class: 'pequeno' }, t('harmonia.capoSugestao', {
            capo: melhorCapo.capo,
            pestanas: melhorCapo.pestanas,
            antes: ot.resumo.totalPestanas,
          })),
          h('button', {
            type: 'button',
            class: 'btn btn-contorno peq',
            onClick: () => {
              pararSequencia();
              atualizar({ capo: melhorCapo.capo });
              estado.fixas = {};
              gravarUrl(estado.texto, estado.modo);
              refletirCapo();
              mostrar();
            },
          }, t('progressao.aplicarCapo', { n: melhorCapo.capo })))
      : null;

    // Resumo ergonômico e harmônico
    const badgesResumo = h('div', { class: 'prog-resumo-tags' },
      ot.harmonia?.tom ? h('span', { class: 'tag tag-ouro' }, `${t('musica.audio.tom')}: ${ot.harmonia.tom.nome}`) : null,
      h('span', { class: 'tag' }, t('progressao.resumoPestanas', { n: ot.resumo.totalPestanas })),
      ot.passos.length >= 2 ? h('span', { class: 'tag tag-verde' }, t('progressao.resumoPivos', { n: ot.resumo.totalAncoras })) : null,
      ot.passos.length >= 2 ? h('span', { class: 'tag' }, t('progressao.resumoSaltoMax', { casas: ot.resumo.saltoMaximoCasas })) : null);

    // Cartões de diagramas + ponte de transição entre cada par consecutivo
    const cartoesPassos = ot.passos.map((p, idx) => {
      const nome = ctx.acorde(p.acorde);
      const trSeguinte = idx < ot.transicoes.length ? ot.transicoes[idx] : null;
      const nomeSeguinte = idx + 1 < ot.passos.length ? ctx.acorde(ot.passos[idx + 1].acorde) : null;

      const btnAlternarForma = p.candidatos.length > 1
        ? h('button', {
            type: 'button',
            class: p.fixado ? 'btn btn-contorno peq' : 'btn btn-texto peq',
            onClick: () => {
              pararSequencia();
              const prox = (p.indiceCandidato + 1) % p.candidatos.length;
              estado.fixas = { ...estado.fixas, [idx]: prox };
              mostrar();
            },
          }, t('progressao.trocarForma', { atual: p.indiceCandidato + 1, total: p.candidatos.length }))
        : null;

      const btnSoltarForma = p.fixado
        ? h('button', {
            type: 'button',
            class: 'btn btn-texto peq',
            onClick: () => {
              pararSequencia();
              const copia = { ...estado.fixas };
              delete copia[idx];
              estado.fixas = copia;
              mostrar();
            },
          }, t('progressao.otimizarAuto'))
        : null;

      const blocoTransicao = trSeguinte && nomeSeguinte
        ? h('div', { class: `prog-transicao nivel-${trSeguinte.nivel}` },
            h('div', { class: 'prog-transicao-cab' },
              h('span', { class: 'prog-seta' }, `${nome} → ${nomeSeguinte}`),
              h('span', { class: `prog-nivel-tag nivel-${trSeguinte.nivel}` }, t(`progressao.nivel.${trSeguinte.nivel}`))),
            h('p', { class: 'prog-transicao-dica' }, dicaDeTransicao(trSeguinte)))
        : null;

      const tituloCartao = `${idx + 1}. ${nome}${p.grau ? ` (${p.grau})` : ''}`;
      const corpoDiagrama = p.posicao
        ? cartaoDiagrama({
            posicao: p.posicao,
            afinacao,
            nome,
            acorde: p.acorde,
            capo: prefs.capo,
            titulo: tituloCartao,
            acoes: [
              btnAlternarForma,
              btnSoltarForma,
              h('button', { type: 'button', class: 'btn btn-texto peq', onClick: () => salvarUm(p.posicao, afinacao, p.acorde, nome, prefs.capo) }, icon('bookmark', 16), t('acordes.salvar')),
            ].filter(Boolean),
          })
        : h('article', { class: 'cartao-diagrama' },
            h('h3', { class: 'cartao-diagrama-titulo' }, tituloCartao),
            avisoEl(t('acordes.semPosicao'), { erro: true }));

      const wrap = h('div', { class: 'prog-passo' }, corpoDiagrama, blocoTransicao);
      wrap.dataset.passo = String(idx);
      return wrap;
    });

    const dicaLoop = ot.transicaoLoop && ot.passos.length >= 2
      ? h('p', { class: 'pequeno mudo prog-loop' },
          `${t('progressao.voltaInicio', { ultimo: ctx.acorde(ot.passos[ot.passos.length - 1].acorde), primeiro: ctx.acorde(ot.passos[0].acorde) })}: ${dicaDeTransicao(ot.transicaoLoop)}`)
      : null;

    // Integração com o Professor de Harmonia IA (/acordes/api/explicar, modo música/progressão — zero letra/áudio!)
    const profIa = blocoProfessorIa({
      tipo: 'musica',
      montarDados: () => {
        const inst = afinacao.id ? t(`predefinicoes.${afinacao.id}`) : t('banco.afinacaoPropria');
        const unicos = [];
        const vistos = new Set();
        for (const p of ot.passos) {
          const nm = ctx.acorde(p.acorde);
          if (vistos.has(nm)) continue;
          vistos.add(nm);
          unicos.push({ nome: nm, grau: p.grau });
        }
        const seq = ot.passos.map((p) => ({
          nome: `${ctx.acorde(p.acorde)}${p.posicao ? `(${textoDasCasas(p.posicao.casas)})` : ''}`,
          grau: p.grau,
        }));
        return dadosProfessorMusica({
          instrumento: inst,
          afinacaoTexto: afinacaoPorExtenso(afinacao, ctx),
          capo: prefs.capo,
          harmonia: ot.harmonia,
          sequencia: seq,
          acordesUnicos: unicos,
          capoSugerido: ot.capoSugerido,
        });
      },
    });

    const tituloProg = ot.passos.map((p) => ctx.acorde(p.acorde)).join(' → ');
    trocar(resultado,
      lida.truncada ? avisoEl(t('progressao.avisoTruncada', { max: 16 })) : null,
      prefs.capo > 0 ? avisoEl(t('acordes.avisoCapo', { n: prefs.capo })) : null,
      seletorModo,
      h('div', { class: 'resultado-cab prog-cab' },
        h('h2', { class: 'resultado-titulo', id: 'prog-titulo', tabindex: '-1' }, tituloProg),
        h('div', { class: 'prog-acoes-topo' },
          podeOuvir ? h('button', { type: 'button', id: 'prog-btn-tocar', class: 'btn btn-primario peq', onClick: tocarSequencia }, icon('play', 18), t('progressao.ouvirSequencia')) : null,
          h('button', { type: 'button', class: 'btn btn-contorno peq', onClick: salvarTodos }, icon('bookmark', 16), t('progressao.salvarTodos')),
          h('button', { type: 'button', class: 'btn btn-contorno peq', onClick: copiarResumo }, icon('copy', 16), t('ia.copiar')))),
      badgesResumo,
      bannerCapo,
      h('div', { class: 'grade-diagramas prog-grade' }, cartoesPassos),
      dicaLoop,
      profIa);

    anunciar(t('progressao.anuncio', { n: ot.passos.length, seq: tituloProg }));
  }

  const afinacaoUi = seletorDeAfinacao({
    aoMudar: () => {
      pararSequencia();
      estado.fixas = {};
      gravarUrl(estado.texto, estado.modo);
      mostrar();
    },
  });

  // Montador por toque para acrescentar um acorde específico à fila sem digitar
  const previewAdicionar = h('strong', { class: 'prog-add-preview' }, estado.cifraRascunho);
  const montadorAdd = seletorDeAcorde({
    inicial: estado.cifraRascunho,
    aoEscolher: (cifra) => {
      estado.cifraRascunho = cifra;
      previewAdicionar.textContent = cifra;
    },
  });
  const btnAcrescentar = h('button', {
    type: 'button',
    class: 'btn btn-primario peq',
    onClick: () => {
      const ctx = contexto();
      const lida = lerProgressao(estado.texto, { alema: ctx.alema, tonicaPc: estado.tonicaPc });
      if (!lida.ok && estado.texto.trim()) {
        toast(t('progressao.cifraInvalida', { trecho: lida.trecho ?? estado.texto.trim() }));
        return;
      }
      const atuais = lida.ok ? lida.itens.map((it) => nomeDoAcorde(it.acorde, { escrita: ctx.escrita, alema: ctx.alema, ascii: true })) : [];
      if (atuais.length >= 16) {
        toast(t('progressao.avisoTruncada', { max: 16 }));
        return;
      }
      aplicarListaDeCifras([...atuais, estado.cifraRascunho], { limparFixas: false });
    },
  }, '+ ', t('progressao.adicionarAcorde'), ' ', previewAdicionar);

  const caixa = caixaComHistorico({
    id: 'campo-progressao',
    rotulo: t('progressao.campo'),
    exemplo: t('progressao.exemplo'),
    chaveHistorico: 'historicoProgressoes',
    rotuloEnviar: t('progressao.buscar'),
    maxLength: 140,
    aoEnviar: (texto) => {
      const teste = lerProgressao(texto, { alema: contexto().alema, tonicaPc: estado.tonicaPc });
      pararSequencia();
      estado.fixas = {};
      estado.texto = texto;
      gravarUrl(estado.texto, estado.modo);
      mostrar();
      return teste.ok;
    },
  });

  desenharRapido();
  refletirCapo();
  mostrar();

  const node = h('div', null,
    h('div', { class: 'hero' },
      h('h1', { id: 'titulo-pagina', tabindex: '-1' }, t('progressao.titulo')),
      h('p', null, t('progressao.sub'))),
    h('section', { class: 'painel painel-inst', 'aria-label': t('afinacao.secao') }, afinacaoUi.el, capoBarra),
    h('section', { class: 'painel prog-painel-construtor', 'aria-label': t('progressao.tituloAba') },
      painelRapido,
      filaBarra,
      h('details', { class: 'opcoes prog-detalhe-toque' },
        h('summary', null, t('progressao.montarPorToque')),
        montadorAdd.el,
        h('div', { class: 'prog-add-barra' }, btnAcrescentar)),
      h('details', { class: 'opcoes digitar-detalhes', open: Boolean(pInicial) },
        h('summary', null, t('progressao.digitarOuGraus')),
        h('label', { class: 'campo-rotulo', for: 'campo-progressao' }, t('progressao.campo')),
        caixa.el,
        h('div', { class: 'chips sugestoes', role: 'group', 'aria-label': t('acordes.exemplos') },
          EXEMPLOS_RAPIDOS.map((ex) => chip({
            rotulo: ex,
            onClick: () => {
              pararSequencia();
              estado.fixas = {};
              estado.texto = ex;
              gravarUrl(estado.texto, estado.modo);
              mostrar();
            },
          }))),
        h('p', { class: 'ajuda-campo' }, t('progressao.ajuda')))),
    resultado);

  return { titulo: t('progressao.tituloAba'), node, aoSair: pararSequencia };
}
