// Tela Acordes (início): instrumento e afinação, cifra, posições ordenadas por conforto e "que acorde é este?".
// O estado da busca fica na URL (?c=cifra&a=afinação&capo=n): dá para voltar, recarregar e compartilhar o link.
import { salvarNoBanco } from '../banco-local.js';
import { posicaoDeCasas } from '../diagrama.js';
import { h, icon, trocar } from '../dom.js';
import { t } from '../i18n/index.js';
import { interpretarAfinacao, textoDaAfinacao } from '../nucleo/afinacao.js';
import { ErroCifra, interpretarCifra, nomeDoAcorde } from '../nucleo/cifra.js';
import { identificar } from '../nucleo/identificar.js';
import { gerarPosicoes, lerCasas } from '../nucleo/posicoes.js';
import { atualizar, carregar } from '../prefs.js';
import { afinacaoEmUso, anunciar, avisoEl, caixaComHistorico, cartaoDiagrama, chip, cifraDeExemplo, contexto, seletorDeAfinacao, toast } from './componentes.js';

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
      h('h2', { class: 'resultado-titulo', id: 'resultado-titulo', tabindex: '-1' }, nome),
      h('p', { class: 'resultado-notas' }, t('acordes.notasDoAcorde'), doAcorde.map((tom) => h('span', { class: tom.papel === 'tonica' ? 'tag tag-ouro' : 'tag' }, `${ctx.nota(tom.nota)} `, h('span', { class: 'grau' }, tom.rotulo))),
        acorde.baixo ? h('span', { class: 'tag tag-verde' }, t('acordes.baixo', { nota: ctx.nota(acorde.baixo) })) : null),
      avisos,
      r.posicoes.length ? h('p', { class: 'mudo pequeno' }, t('acordes.total', { n: r.posicoes.length })) : avisoEl(t('acordes.semPosicao'), { erro: true }),
      grade, mais);
    anunciar(r.posicoes.length ? t('acordes.anuncio', { nome, n: r.posicoes.length }) : t('acordes.semPosicao'));
  }

  const buscar = (texto) => {
    estado.cifra = texto;
    estado.mostradas = POR_PAGINA;
    gravarUrl(texto);
    mostrar();
    try { interpretarCifra(texto, { alema: contexto().alema }); } catch { return false; } // cifra recusada: o texto fica no campo para corrigir
    return true;
  };

  const caixa = caixaComHistorico({ id: 'campo-cifra', rotulo: t('acordes.campo'), exemplo: t('acordes.exemplo'), chaveHistorico: 'historicoCifras', aoEnviar: buscar, rotuloEnviar: t('acordes.buscar') });
  const afinacaoUi = seletorDeAfinacao({ aoMudar: () => { gravarUrl(estado.cifra); refletirOpcoes(); mostrar(); identificarCasas(); } });

  // opções secundárias (recolhidas): capotraste, número de casas, escala
  const numero = (id, valor, min, max, aoMudar) => h('input', { id, class: 'campo curto', type: 'number', inputmode: 'numeric', min: String(min), max: String(max), step: '1', value: String(valor),
    onChange: (e) => { const v = Math.round(Number(e.target.value)); if (Number.isFinite(v) && v >= min && v <= max) aoMudar(v); else e.target.value = String(valor); } });
  const opcoes = h('div', { class: 'opcoes-grade' });
  function refletirOpcoes() {
    const prefs = carregar();
    const mudar = (campo) => (v) => { atualizar({ [campo]: v }); gravarUrl(estado.cifra); refletirOpcoes(); mostrar(); identificarCasas(); };
    trocar(opcoes, 
      h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('acordes.capo')), numero('op-capo', prefs.capo, 0, 12, mudar('capo')), h('span', { class: 'ajuda-campo' }, t('acordes.capoAjuda'))),
      h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('acordes.casas')), numero('op-casas', prefs.casas, 5, 24, mudar('casas')), h('span', { class: 'ajuda-campo' }, t('acordes.casasAjuda'))),
      h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('acordes.escala')), numero('op-escala', prefs.escalaMm, 200, 1200, mudar('escalaMm')), h('span', { class: 'ajuda-campo' }, t('acordes.escalaAjuda'))));
  }
  refletirOpcoes();

  // que acorde é este?
  const campoCasas = h('input', { id: 'campo-casas', class: 'campo', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '80', placeholder: t('identificar.exemplo'), 'aria-describedby': 'ajuda-casas' });
  function identificarCasas() {
    const texto = campoCasas.value.trim();
    if (!texto) { identificado.replaceChildren(); return; }
    const prefs = carregar();
    const ctx = contexto(prefs);
    const afinacao = afinacaoEmUso(prefs);
    const casas = lerCasas(texto, afinacao.ordens.length);
    if (!casas) { trocar(identificado, avisoEl(t('identificar.invalido', { n: afinacao.ordens.length }), { erro: true })); return; }
    const achados = identificar(afinacao, casas, { capo: prefs.capo, max: 6 });
    if (!achados.length) { trocar(identificado, avisoEl(t('identificar.nada'))); return; }
    const principal = achados[0];
    const nome = ctx.acorde(principal.acorde);
    const posicao = posicaoDeCasas(afinacao, casas, { capo: prefs.capo, acorde: principal.acorde });
    trocar(identificado, 
      h('p', { class: 'identificado-nomes' }, t('identificar.resultado'), achados.map((a) => h('span', { class: a === principal ? 'tag tag-verde' : 'tag' }, ctx.acorde(a.acorde), a.exato ? null : ` ${t('identificar.incompleto')}`))),
      cartaoDiagrama({ posicao, afinacao, nome, acorde: principal.acorde, capo: prefs.capo, titulo: nome, acoes: [botaoSalvar(posicao, afinacao, principal.acorde, nome, prefs.capo)] }));
    anunciar(t('identificar.anuncio', { nome }));
  }
  const formCasas = h('form', { class: 'linha-form', onSubmit: (e) => { e.preventDefault(); identificarCasas(); } },
    h('label', { class: 'campo-grupo grow' }, h('span', { class: 'campo-rotulo' }, t('identificar.campo')), campoCasas),
    h('button', { type: 'submit', class: 'btn btn-contorno' }, t('identificar.botao')));

  const no = h('div', null,
    h('div', { class: 'hero' }, h('h1', { id: 'titulo-pagina', tabindex: '-1' }, t('acordes.titulo')), h('p', null, t('acordes.sub'))),
    h('section', { class: 'painel', 'aria-label': t('afinacao.secao') }, afinacaoUi.el,
      h('details', { class: 'opcoes' }, h('summary', null, t('acordes.opcoes')), opcoes)),
    h('section', { class: 'painel', 'aria-label': t('acordes.campo') },
      h('label', { class: 'campo-rotulo', for: 'campo-cifra' }, t('acordes.campo')), caixa.el,
      h('div', { class: 'chips sugestoes', role: 'group', 'aria-label': t('acordes.exemplos') }, EXEMPLOS.map((x) => cifraDeExemplo(x)).map((c) => chip({ rotulo: c, ariaLabel: t('acordes.exemploAria', { cifra: c }), onClick: () => { if (buscar(c)) document.getElementById('resultado-titulo')?.focus({ preventScroll: true }); } }))),
      h('p', { class: 'ajuda-campo' }, t('acordes.ajuda'))),
    resultado,
    h('details', { class: 'painel identificar' }, h('summary', null, t('identificar.titulo')),
      h('p', { class: 'ajuda-campo', id: 'ajuda-casas' }, t('identificar.ajuda')), formCasas, identificado));

  const inicial = (query.get('c') ?? '').trim().slice(0, 80);
  if (inicial) { estado.cifra = inicial; mostrar(); }
  return { titulo: t('acordes.tituloAba'), node: no };
}
