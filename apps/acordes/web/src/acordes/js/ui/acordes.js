// Tela Acordes (início): instrumento e afinação, cifra, posições ordenadas por conforto e "que acorde é este?".
// O estado da busca fica na URL (?c=cifra&a=afinação&capo=n): dá para voltar, recarregar e compartilhar o link.
import { salvarNoBanco } from '../banco-local.js';
import { contextoIaAcorde, copiarTexto, dadosProfessorAcorde } from '../contexto-ia.js';
import { blocoProfessorIa } from '../ia-professor.js';
import { posicaoDeCasas } from '../diagrama.js';
import { h, icon, trocar } from '../dom.js';
import { t } from '../i18n/index.js';
import { interpretarAfinacao, textoDaAfinacao } from '../nucleo/afinacao.js';
import { ErroCifra, interpretarCifra, nomeDoAcorde } from '../nucleo/cifra.js';
import { compararCandidatos, explicarAcorde } from '../nucleo/didatica.js';
import { identificar } from '../nucleo/identificar.js';
import { gerarPosicoes, lerCasas, textoDasCasas } from '../nucleo/posicoes.js';
import { atualizar, carregar } from '../prefs.js';
import { afinacaoEmUso, afinacaoPorExtenso, anunciar, avisoEl, caixaComHistorico, cartaoDiagrama, chip, cifraDeExemplo, contexto, seletorDeAcorde, seletorDeAfinacao, toast } from './componentes.js';

const POR_PAGINA = 12;
const EXEMPLOS = ['C', 'Am', 'G7', 'F#m7(b5)', 'Bb7M', 'Dsus4', 'E7(#9)', 'C/E'];

/** Mensagem de erro de cifra no idioma (com sugestões quando a cifra é ambígua). */
export function mensagemDeErroDeCifra(e) {
  if (!(e instanceof ErroCifra)) return t('erros.inesperado');
  const d = e.dados ?? {};
  return t(`erros.cifra.${e.codigo}`, { trecho: d.trecho ?? '', sugestoes: (d.sugestoes ?? []).join(t('erros.ou')) });
}

/** Aplica ?a=&capo= da URL às preferências (link compartilhado). Valores inválidos são ignorados. */
function aplicarUrl(query) {
  const a = query.get('a');
  if (a) {
    try {
      const af = interpretarAfinacao(a.slice(0, 160));
      if (textoDaAfinacao(af) !== carregar().afinacao) atualizar({ afinacao: textoDaAfinacao(af), afinacaoId: af.id ?? null, escalaMm: Math.round(af.escalaMm) });
    } catch { /* afinação inválida no link: fica a atual */ }
  }
  const capo = Number(query.get('capo'));
  if (query.has('capo') && Number.isInteger(capo) && capo >= 0 && capo <= 12) atualizar({ capo });
}

function gravarUrl(cifra) {
  try {
    const prefs = carregar();
    const url = new URL(location.href);
    if (cifra) url.searchParams.set('c', cifra); else url.searchParams.delete('c');
    url.searchParams.set('a', prefs.afinacao);
    if (prefs.capo) url.searchParams.set('capo', String(prefs.capo)); else url.searchParams.delete('capo');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  } catch { /* sem history */ }
}

export function viewAcordes({ query }) {
  aplicarUrl(query);
  const estado = { cifra: null, mostradas: POR_PAGINA };
  const resultado = h('section', { class: 'resultado', 'aria-live': 'polite' });
  const identificado = h('div', { class: 'identificado', 'aria-live': 'polite' });

  // no banco, a cifra vai na escrita internacional em letras (não depende do idioma nem da notação de quem salvou); o nome é o que se vê
  const salvar = (posicao, afinacao, acorde, nome, capo) => {
    try {
      const r = salvarNoBanco({ nome, cifra: nomeDoAcorde(acorde, { ascii: true }), afinacao: textoDaAfinacao(afinacao), afinacaoId: afinacao.id ?? null, escalaMm: afinacao.escalaMm, capo, casas: posicao.casas });
      toast(r.repetido ? t('banco.jaSalvo') : r.gravou ? t('banco.salvo', { nome }) : t('banco.semEspaco'));
    } catch (e) {
      toast(e instanceof Error && e.message === 'banco:cheio' ? t('banco.cheio') : t('erros.inesperado'));
    }
  };
  const botaoSalvar = (posicao, afinacao, acorde, nome, capo) => h('button', { type: 'button', class: 'btn btn-texto peq', onClick: () => salvar(posicao, afinacao, acorde, nome, capo) }, icon('bookmark', 16), t('acordes.salvar'));

  function mostrar() {
    if (!estado.cifra) { resultado.replaceChildren(); return; }
    const prefs = carregar();
    const ctx = contexto(prefs);
    const afinacao = afinacaoEmUso(prefs);
    let acorde;
    try { acorde = interpretarCifra(estado.cifra, { alema: ctx.alema }); } catch (e) {
      trocar(resultado, avisoEl(mensagemDeErroDeCifra(e), { erro: true }));
      return;
    }
    const r = gerarPosicoes(afinacao, acorde, { casas: prefs.casas, capo: prefs.capo });
    const nome = ctx.acorde(acorde);
    const doAcorde = acorde.tons.filter((tom) => tom.papel !== 'baixo');
    const did = explicarAcorde(acorde);
    const blocoDid = did ? h('details', { class: 'opcoes didatica-bloco' },
      h('summary', null, t('didatica.titulo')),
      h('div', { class: 'didatica-corpo' },
        h('p', { class: 'campo-rotulo' }, t('didatica.intervalos')),
        h('ul', { class: 'didatica-lista' }, did.intervalos.map((x) => h('li', null,
          h('strong', null, ctx.nota(x.nota)), ' · ', h('span', { class: 'grau' }, x.rotulo),
          ` (${t(`didatica.qual.${x.qual}`)}, ${t('didatica.st', { n: x.st })})`))),
        h('ul', { class: 'didatica-fatos' },
          h('li', null, t(`didatica.terca.${did.terca}`)),
          did.temTritono ? h('li', null, t('didatica.tritono', { a: ctx.nota(did.tritono[0].nota), b: ctx.nota(did.tritono[1].nota) })) : null,
          did.quintaOmitivel ? h('li', null, t('didatica.quintaOmitivel')) : null,
          did.baixoInvertido ? h('li', null, did.baixoInvertido.noAcorde
            ? t('didatica.baixoInvertido', { nota: ctx.nota(did.baixoInvertido.nota), grau: did.baixoInvertido.grau })
            : t('didatica.baixoFora', { nota: ctx.nota(did.baixoInvertido.nota) })) : null))) : null;
    const copiarIa = async () => {
      const inst = afinacao.id ? t(`predefinicoes.${afinacao.id}`) : t('banco.afinacaoPropria');
      const ok = await copiarTexto(contextoIaAcorde({ instrumento: inst, afinacaoTexto: afinacaoPorExtenso(afinacao, ctx), capo: prefs.capo, nomeAcorde: nome, acorde, didatica: did, posicoes: r.posicoes, ctx }));
      const msg = t(ok ? 'ia.copiado' : 'ia.naoCopiou');
      toast(msg); anunciar(msg);
    };
    const profAcorde = blocoProfessorIa({
      tipo: 'acorde',
      montarDados: () => {
        const inst = afinacao.id ? t(`predefinicoes.${afinacao.id}`) : t('banco.afinacaoPropria');
        return dadosProfessorAcorde({ instrumento: inst, afinacaoTexto: afinacaoPorExtenso(afinacao, ctx), capo: prefs.capo, nomeAcorde: nome, acorde, didatica: did, posicoes: r.posicoes, ctx });
      },
    });
    const avisos = [];
    if (prefs.capo > 0) avisos.push(avisoEl(t('acordes.avisoCapo', { n: prefs.capo })));
    if (r.omitidos.length) avisos.push(avisoEl(t('acordes.avisoOmitidos', { graus: r.omitidos.join(', '), n: afinacao.ordens.length })));
    if (r.baixoRelaxado) avisos.push(avisoEl(t('acordes.avisoBaixo', { baixo: ctx.nota(acorde.baixo) })));
    if (r.truncada) avisos.push(avisoEl(t('acordes.avisoTruncada')));
    const visiveis = r.posicoes.slice(0, estado.mostradas);
    const grade = h('div', { class: 'grade-diagramas' }, visiveis.map((p, i) => cartaoDiagrama({
      posicao: p, afinacao, nome, acorde, capo: prefs.capo, titulo: t('acordes.posicaoN', { n: i + 1 }),
      extra: p.faltam.length ? h('p', { class: 'mini mudo' }, t('acordes.semGraus', { graus: p.faltam.join(', ') })) : null,
      acoes: [botaoSalvar(p, afinacao, acorde, nome, prefs.capo)]
    })));
    const mais = r.posicoes.length > estado.mostradas
      ? h('button', { type: 'button', class: 'btn btn-contorno', onClick: () => { estado.mostradas += POR_PAGINA; mostrar(); } }, t('acordes.mostrarMais'))
      : null;
    trocar(resultado,
      h('div', { class: 'resultado-cab' },
        h('h2', { class: 'resultado-titulo', id: 'resultado-titulo', tabindex: '-1' }, nome),
        h('button', { type: 'button', class: 'btn btn-contorno peq', onClick: copiarIa }, icon('copy', 16), t('ia.copiar'))),
      h('p', { class: 'resultado-notas' }, t('acordes.notasDoAcorde'), doAcorde.map((tom) => h('span', { class: tom.papel === 'tonica' ? 'tag tag-ouro' : 'tag' }, `${ctx.nota(tom.nota)} `, h('span', { class: 'grau' }, tom.rotulo))),
        acorde.baixo ? h('span', { class: 'tag tag-verde' }, t('acordes.baixo', { nota: ctx.nota(acorde.baixo) })) : null),
      blocoDid,
      profAcorde,
      avisos,
      r.posicoes.length ? h('p', { class: 'mudo pequeno' }, t('acordes.total', { n: r.posicoes.length })) : avisoEl(t('acordes.semPosicao'), { erro: true }),
      grade, mais);
    anunciar(r.posicoes.length ? t('acordes.anuncio', { nome, n: r.posicoes.length }) : t('acordes.semPosicao'));
  }

  const buscar = (texto, { gravar = true } = {}) => {
    estado.cifra = texto;
    estado.mostradas = POR_PAGINA;
    if (gravar) gravarUrl(texto);
    montador.sincronizar(texto);
    mostrar();
    try { interpretarCifra(texto, { alema: contexto().alema }); } catch { return false; } // cifra recusada: o texto fica no campo para corrigir
    return true;
  };

  const inicial = (query.get('c') ?? '').trim().slice(0, 80);
  const montador = seletorDeAcorde({ inicial: inicial || 'C', aoEscolher: (cifra) => { buscar(cifra); } });
  const caixa = caixaComHistorico({ id: 'campo-cifra', rotulo: t('acordes.campo'), exemplo: t('acordes.exemplo'), chaveHistorico: 'historicoCifras', aoEnviar: (texto) => buscar(texto), rotuloEnviar: t('acordes.buscar') });
  const afinacaoUi = seletorDeAfinacao({ aoMudar: () => { gravarUrl(estado.cifra); refletirOpcoes(); mostrar(); sincronizarBracoComAfinacao(); identificarCasas(); } });

  // barra rápida de capotraste por toque (sem abrir teclado) + opções avançadas recolhidas
  const capoBarra = h('div', { class: 'capo-barra', role: 'group', 'aria-label': t('acordes.capoCurto') });
  const numero = (id, valor, min, max, aoMudar) => h('input', { id, class: 'campo curto', type: 'number', inputmode: 'numeric', min: String(min), max: String(max), step: '1', value: String(valor),
    onChange: (e) => { const v = Math.round(Number(e.target.value)); if (Number.isFinite(v) && v >= min && v <= max) aoMudar(v); else e.target.value = String(valor); } });
  const opcoes = h('div', { class: 'opcoes-grade' });
  function refletirOpcoes() {
    const prefs = carregar();
    const mudar = (campo) => (v) => { atualizar({ [campo]: v }); gravarUrl(estado.cifra); refletirOpcoes(); mostrar(); desenharBraco(); identificarCasas(); };
    trocar(capoBarra,
      h('span', { class: 'campo-rotulo capo-rotulo' }, t('acordes.capoCurto')),
      h('div', { class: 'stepper' },
        h('button', { type: 'button', class: 'btn-icone step-btn', 'aria-label': t('acordes.capoMenos'), disabled: prefs.capo <= 0, onClick: () => mudar('capo')(Math.max(0, prefs.capo - 1)) }, '−'),
        h('span', { class: prefs.capo > 0 ? 'step-valor ativo' : 'step-valor', 'aria-live': 'polite' }, prefs.capo === 0 ? t('acordes.semCapo') : t('acordes.capoCasa', { n: prefs.capo })),
        h('button', { type: 'button', class: 'btn-icone step-btn', 'aria-label': t('acordes.capoMais'), disabled: prefs.capo >= 12, onClick: () => mudar('capo')(Math.min(12, prefs.capo + 1)) }, '+')));
    trocar(opcoes, 
      h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('acordes.capo')), numero('op-capo', prefs.capo, 0, 12, mudar('capo')), h('span', { class: 'ajuda-campo' }, t('acordes.capoAjuda'))),
      h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('acordes.casas')), numero('op-casas', prefs.casas, 5, 24, mudar('casas')), h('span', { class: 'ajuda-campo' }, t('acordes.casasAjuda'))),
      h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('acordes.escala')), numero('op-escala', prefs.escalaMm, 200, 1200, mudar('escalaMm')), h('span', { class: 'ajuda-campo' }, t('acordes.escalaAjuda'))));
  }

  // que acorde é este? — braço interativo por toque + campo sincronizado
  const CASAS_VISIVEIS = 5;
  const bracoEstado = { casas: [], inicio: 1 };
  const bracoWrap = h('div', { class: 'braco-wrap' });
  const campoCasas = h('input', { id: 'campo-casas', class: 'campo', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '80', placeholder: t('identificar.exemplo'), 'aria-describedby': 'ajuda-casas' });

  function sincronizarBracoComAfinacao() {
    const n = afinacaoEmUso(carregar()).ordens.length;
    if (bracoEstado.casas.length !== n) {
      bracoEstado.casas = Array.from({ length: n }, () => 0);
      bracoEstado.inicio = 1;
      campoCasas.value = '';
    }
    desenharBraco();
  }

  function aplicarBracoNoCampo() {
    const todasMudaOuSolta = bracoEstado.casas.every((v) => v <= 0);
    const algumaAtiva = bracoEstado.casas.some((v) => v >= 0);
    campoCasas.value = algumaAtiva ? textoDasCasas(bracoEstado.casas) : '';
    desenharBraco();
    if (!todasMudaOuSolta || bracoEstado.casas.some((v) => v === -1)) identificarCasas();
    else identificarCasas();
  }

  function desenharBraco() {
    const prefs = carregar();
    const ctx = contexto(prefs);
    const af = afinacaoEmUso(prefs);
    const n = af.ordens.length;
    if (bracoEstado.casas.length !== n) bracoEstado.casas = Array.from({ length: n }, () => 0);
    const maxCasa = Math.max(CASAS_VISIVEIS, prefs.casas);
    const maxInicio = Math.max(1, maxCasa - CASAS_VISIVEIS + 1);
    if (bracoEstado.inicio > maxInicio) bracoEstado.inicio = maxInicio;
    const ordemIndices = Array.from({ length: n }, (_, i) => (prefs.canhoto ? n - 1 - i : i));
    const fim = bracoEstado.inicio + CASAS_VISIVEIS - 1;

    const barra = h('div', { class: 'braco-barra' },
      h('div', { class: 'stepper' },
        h('button', { type: 'button', class: 'btn-icone step-btn', 'aria-label': t('identificar.faixaAnterior'), disabled: bracoEstado.inicio <= 1, onClick: () => { bracoEstado.inicio = Math.max(1, bracoEstado.inicio - 1); desenharBraco(); } }, '−'),
        h('span', { class: 'step-valor' }, t('identificar.casasFaixa', { de: bracoEstado.inicio, ate: fim })),
        h('button', { type: 'button', class: 'btn-icone step-btn', 'aria-label': t('identificar.faixaProxima'), disabled: bracoEstado.inicio >= maxInicio, onClick: () => { bracoEstado.inicio = Math.min(maxInicio, bracoEstado.inicio + 1); desenharBraco(); } }, '+')),
      h('button', { type: 'button', class: 'btn btn-texto peq', onClick: () => { bracoEstado.casas = Array.from({ length: n }, () => 0); bracoEstado.inicio = 1; campoCasas.value = ''; identificado.replaceChildren(); desenharBraco(); } }, t('identificar.limpar')));

    const cab = h('div', { class: 'braco-linha braco-cab' },
      h('span', { class: 'braco-num' }, ''),
      ordemIndices.map((idx) => {
        const val = bracoEstado.casas[idx];
        const nCorda = n - idx;
        const notaCorda = ctx.nota(af.ordens[idx].notas[0]);
        const marca = val === -1 ? '×' : val === 0 ? '○' : String(val);
        const aria = val === -1 ? t('identificar.cordaAbafada', { n: nCorda }) : t('identificar.cordaAberta', { n: nCorda, nota: notaCorda });
        return h('button', {
          type: 'button',
          class: `braco-topo${val === -1 ? ' muda' : val > 0 ? ' presa' : ' solta'}`,
          'aria-label': aria,
          onClick: () => { bracoEstado.casas[idx] = val === 0 ? -1 : 0; aplicarBracoNoCampo(); }
        }, h('span', { class: 'braco-topo-nota' }, notaCorda), h('span', { class: 'braco-topo-estado' }, marca));
      }));

    const linhas = Array.from({ length: CASAS_VISIVEIS }, (_, k) => {
      const casa = bracoEstado.inicio + k;
      return h('div', { class: 'braco-linha' },
        h('span', { class: 'braco-num' }, String(casa)),
        ordemIndices.map((idx) => {
          const nCorda = n - idx;
          const ativo = bracoEstado.casas[idx] === casa;
          return h('button', {
            type: 'button',
            class: ativo ? 'braco-cel on' : 'braco-cel',
            'aria-pressed': ativo ? 'true' : 'false',
            'aria-label': t('identificar.celulaCasa', { corda: nCorda, casa }),
            onClick: () => { bracoEstado.casas[idx] = ativo ? 0 : casa; aplicarBracoNoCampo(); }
          }, h('span', { class: 'braco-fio', 'aria-hidden': 'true' }), ativo ? h('span', { class: 'braco-ponto', 'aria-hidden': 'true' }, String(casa)) : null);
        }));
    });

    trocar(bracoWrap, barra, h('div', { class: bracoEstado.inicio === 1 ? 'braco-grade pestana' : 'braco-grade' }, cab, ...linhas));
  }

  refletirOpcoes();
  sincronizarBracoComAfinacao();

  function identificarCasas() {
    const texto = campoCasas.value.trim();
    if (!texto) { identificado.replaceChildren(); return; }
    const prefs = carregar();
    const ctx = contexto(prefs);
    const afinacao = afinacaoEmUso(prefs);
    const casas = lerCasas(texto, afinacao.ordens.length);
    if (!casas) { trocar(identificado, avisoEl(t('identificar.invalido', { n: afinacao.ordens.length }), { erro: true })); return; }
    bracoEstado.casas = [...casas];
    desenharBraco();
    const achados = identificar(afinacao, casas, { capo: prefs.capo, max: 6 });
    if (!achados.length) { trocar(identificado, avisoEl(t('identificar.nada'))); return; }
    const principal = achados[0];
    const nome = ctx.acorde(principal.acorde);
    const posicao = posicaoDeCasas(afinacao, casas, { capo: prefs.capo, acorde: principal.acorde });
    const comp = compararCandidatos(achados);
    const notaComp = !comp.multiplos ? null : h('p', { class: 'ajuda-campo' }, comp.tipo === 'inversao'
      ? t('didatica.compInversao', { principal: nome, outro: ctx.acorde((comp.outros.find((o) => o.relacao === 'inversao') ?? comp.outros[0]).acorde) })
      : t(comp.tipo === 'enarmonia' ? 'didatica.compEnarmonia' : 'didatica.compIncompleto'));
    trocar(identificado,
      h('p', { class: 'identificado-nomes' }, t('identificar.resultado'), achados.map((a) => h('span', { class: a === principal ? 'tag tag-verde' : 'tag' }, ctx.acorde(a.acorde), a.exato ? null : ` ${t('identificar.incompleto')}`))),
      notaComp,
      cartaoDiagrama({ posicao, afinacao, nome, acorde: principal.acorde, capo: prefs.capo, titulo: nome, acoes: [botaoSalvar(posicao, afinacao, principal.acorde, nome, prefs.capo)] }));
    anunciar(t('identificar.anuncio', { nome }));
  }
  const formCasas = h('form', { class: 'linha-form', onSubmit: (e) => { e.preventDefault(); identificarCasas(); } },
    h('label', { class: 'campo-grupo grow' }, h('span', { class: 'campo-rotulo' }, t('identificar.campo')), campoCasas),
    h('button', { type: 'submit', class: 'btn btn-contorno' }, t('identificar.botao')));

  const no = h('div', null,
    h('div', { class: 'hero' },
      h('h1', { id: 'titulo-pagina', tabindex: '-1' }, t('acordes.titulo')),
      h('p', null, t('acordes.sub')),
      h('div', { class: 'modo-atalho' },
        h('a', { class: 'btn btn-contorno peq', href: '/acordes/progressao' }, icon('forward', 16), t('progressao.atalhoInicio')))),
    h('section', { class: 'painel painel-inst', 'aria-label': t('afinacao.secao') }, afinacaoUi.el, capoBarra,
      h('details', { class: 'opcoes' }, h('summary', null, t('acordes.opcoes')), opcoes)),
    h('section', { class: 'painel painel-montador', 'aria-label': t('acordes.campo') },
      montador.el,
      h('details', { class: 'opcoes digitar-detalhes' },
        h('summary', null, t('acordes.digitar')),
        h('label', { class: 'campo-rotulo', for: 'campo-cifra' }, t('acordes.campo')), caixa.el,
        h('div', { class: 'chips sugestoes', role: 'group', 'aria-label': t('acordes.exemplos') }, EXEMPLOS.map((x) => cifraDeExemplo(x)).map((c) => chip({ rotulo: c, ariaLabel: t('acordes.exemploAria', { cifra: c }), onClick: () => { if (buscar(c)) document.getElementById('resultado-titulo')?.focus({ preventScroll: true }); } }))),
        h('p', { class: 'ajuda-campo' }, t('acordes.ajuda')))),
    resultado,
    h('details', { class: 'painel identificar' }, h('summary', null, t('identificar.titulo')),
      h('p', { class: 'ajuda-campo' }, t('identificar.tocarBraco')), bracoWrap,
      h('p', { class: 'ajuda-campo', id: 'ajuda-casas' }, t('identificar.ajuda')), formCasas, identificado));

  if (inicial) { estado.cifra = inicial; mostrar(); }
  else { estado.cifra = 'C'; mostrar(); }
  return { titulo: t('acordes.tituloAba'), node: no };
}
