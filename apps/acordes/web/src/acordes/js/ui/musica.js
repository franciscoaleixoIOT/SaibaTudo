// Tela Música: a pessoa cola a letra com cifra que ela mesma copiou e vê os acordes da música no instrumento e na afinação em uso.
//
// O app NÃO busca, raspa nem copia nada de site de cifras (letras e cifras de músicas são de quem as fez e publicou): os botões de
// procurar são só links que abrem o site em outra aba; nenhuma requisição sai daqui. Além de colar, o texto pode chegar pelo
// "Compartilhar" do celular ou pelo favorito do navegador (receber.js), sempre por ação de quem usa e sem passar por servidor. O texto colado fica neste aparelho (musica-local.js)
// e entra na página apenas como texto (h() usa createTextNode), nunca como HTML.
//
// Músicas em domínio público: o app traz um acervo pequeno (acervo.js; fonte em apps/acordes/acervo/, com autoria e datas em FONTES.md).
// O campo do nome procura primeiro nele; abrir uma música põe o texto no campo e segue o mesmo caminho da cifra colada.
//
// "A partir de um áudio": a pessoa escolhe uma gravação do aparelho e o app estima os acordes no tempo (audio-analise.js e nucleo/audio/).
// O arquivo é lido na memória, analisado e solto; não é enviado nem guardado (o player usa um endereço blob: do próprio arquivo, revogado
// ao limpar ou sair da tela). O resultado vira uma "música" só de acordes e segue o mesmo desenho (transposição, diagramas, banco).
import { buscarNoAcervo, carregarAcervo } from '../acervo.js';
import { ErroDeAnalise, MAX_ARQUIVO_MB, MAX_MINUTOS, analisarAmostras, decodificarArquivo, trechosDoResultado } from '../audio-analise.js';
import { salvarNoBanco } from '../banco-local.js';
import { contextoIaMusica, copiarTexto, dadosProfessorMusica } from '../contexto-ia.js';
import { blocoProfessorIa } from '../ia-professor.js';
import { debounce, h, icon, trocar } from '../dom.js';
import { t, tl } from '../i18n/index.js';
import { MAX_NOME, apagarMusica, gravarMusica, lerMusica } from '../musica-local.js';
import { textoDaAfinacao } from '../nucleo/afinacao.js';
import { estimarTom, grafiaDoTom } from '../nucleo/audio/tom.js';
import { interpretarCifra, nomeDoAcorde, transporAcorde } from '../nucleo/cifra.js';
import { analisarHarmonia, sugerirCapotraste } from '../nucleo/harmonia.js';
import { LIMITE_TEXTO, analisarMusica, analiseDeTrechos, formatarTempo, normalizarTom, reescreverPartes, transporMusica } from '../nucleo/musica.js';
import { MODOS_OTIMIZACAO, MAX_ACORDES_PROGRESSAO, otimizarAcordesDaMusica } from '../nucleo/progressao.js';
import { codigoDoFavorito, destinoDoFavorito, escolherCompartilhado, lerFragmento, pegarCompartilhado } from '../receber.js';
import { atualizar, carregar } from '../prefs.js';
import { mensagemDeErroDeCifra } from './acordes.js';
import { afinacaoEmUso, afinacaoPorExtenso, anunciar, avisoEl, cartaoDiagrama, contexto, seletorDeAfinacao, toast } from './componentes.js';
import { dicaDeTransicao } from './progressao.js';

/** Quantos acordes diferentes ganham diagrama (uma música tem bem menos; o limite protege de um texto que não é música). */
export const MAX_DIAGRAMAS = 60;
/** Sites de cifras que a tela sabe abrir: só o endereço da página inicial e o da busca (o app não chama nenhum dos dois). */
const SITES = {
  cifraclub: { inicio: 'https://www.cifraclub.com.br/', busca: 'https://www.cifraclub.com.br/?q=' },
  ultimate: { inicio: 'https://www.ultimate-guitar.com/', busca: 'https://www.ultimate-guitar.com/search.php?search_type=title&value=' }
};

/** Endereço da busca num site de cifras ('cifraclub' ou 'ultimate'), para um link que abre em outra aba (o app não faz a busca). */
export function urlDaBusca(nome, site = 'cifraclub') {
  const s = Object.hasOwn(SITES, site) ? SITES[site] : SITES.cifraclub;
  const q = String(nome ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NOME);
  return q ? s.busca + encodeURIComponent(q) : s.inicio;
}

/** Códigos de falha da análise de áudio → chave da mensagem (os que não interessam a quem usa viram "interno"). */
const ERROS_DE_AUDIO = new Set(['taxa', 'curto', 'longo', 'cancelado', 'decodificar', 'semSuporte', 'grande', 'nenhum']);
export const chaveDoErroDeAudio = (codigo) => (ERROS_DE_AUDIO.has(codigo) ? codigo : 'interno');

/** O que a tela aberta por último deixou pendurado (análise em curso, endereço do arquivo no player): a tela seguinte solta. */
let pendente = null;

export function viewMusica({ query = null } = {}) {
  pendente?.();
  pendente = null;
  const guardada = lerMusica();
  // `audio`: resultado do reconhecimento em exibição ({ resultado, nome, url, player }); fica só na memória desta tela
  // `obra`: id da música do acervo que está desenhada ('' = texto de quem usa)
  const estado = { analise: null, analisado: null, tom: guardada.tom, audio: null, inversoes: false, obra: '', verGraus: false, capoAplicado: 0, modoDiagramas: 'equilibrado', fixas: {}, chavePrefs: '' };
  const cacheCapo = { chave: '', valor: null };
  let tomDoTexto = guardada.tom;
  let obraDoTexto = guardada.acervo; // a música do acervo que está no campo (sai quando o texto é editado)
  let acervo = null; // a lista, depois de carregada
  const resultado = h('section', { class: 'resultado' });

  const campoNome = h('input', { id: 'campo-musica-nome', class: 'campo', type: 'text', value: guardada.nome, maxlength: String(MAX_NOME), autocomplete: 'off', enterkeyhint: 'search',
    placeholder: t('musica.nomeExemplo'), 'aria-describedby': 'ajuda-musica-acervo ajuda-musica-busca', 'aria-controls': 'mu-achados' });
  const linkDe = (site, rotulo) => h('a', { class: 'btn btn-contorno', href: urlDaBusca(guardada.nome, site), target: '_blank', rel: 'noopener noreferrer', 'data-site': site }, icon('search', 18), rotulo);
  const links = [linkDe('cifraclub', t('musica.procurar')), linkDe('ultimate', t('musica.procurarUg'))];
  const refletirLinks = () => { for (const a of links) a.href = urlDaBusca(campoNome.value, a.dataset.site); };
  const recado = h('div', { class: 'musica-recado', role: 'status', 'aria-live': 'polite' });
  const campo = h('textarea', { id: 'campo-musica', class: 'campo musica-campo', rows: '10', value: guardada.texto, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
    wrap: 'off', placeholder: t('musica.campoExemplo'), 'aria-describedby': 'ajuda-musica' });

  // a transposição do texto colado e o resultado estimado do áudio (só os acordes, nunca o arquivo) ficam guardados em sta:musica
  const gravar = () => {
    if (!estado.audio) tomDoTexto = estado.tom;
    const audio = estado.audio ? { nome: estado.audio.nome, tom: estado.tom, inversoes: estado.inversoes, resultado: estado.audio.resultado } : null;
    return gravarMusica({ nome: campoNome.value, texto: campo.value, tom: tomDoTexto, acervo: obraDoTexto, audio });
  };
  const gravarDepois = debounce(gravar, 500);
  // busca no acervo do app: a lista aparece embaixo do campo; ↓ entra nela, ↑/↓ andam, Esc volta ao campo, Enter abre a primeira
  const achados = h('ul', { class: 'acervo-lista', id: 'mu-achados', 'aria-label': t('musica.acervo.achadosRotulo') });
  const estadoDaBusca = h('p', { class: 'ajuda-campo acervo-estado', role: 'status', 'aria-live': 'polite' });
  const autoresDe = (m) => {
    if (m.origem === 'tradicional') return t('musica.acervo.tradicional');
    const partes = m.musica && m.musica === m.letra ? [t('musica.acervo.letraEMusica', { nome: m.musica })]
      : [m.musica ? t('musica.acervo.musicaDe', { nome: m.musica }) : t('musica.acervo.musicaTradicional'), m.letra ? t('musica.acervo.letraDe', { nome: m.letra }) : t('musica.acervo.letraTradicional')];
    if (m.versao) partes.push(t('musica.acervo.versao', { nome: m.versao }));
    return partes.join(' · ');
  };
  const andarNaLista = (e) => {
    const botoes = [...e.currentTarget.closest('ul').querySelectorAll('button')];
    const i = botoes.indexOf(e.currentTarget);
    if (e.key === 'ArrowDown') { e.preventDefault(); botoes[Math.min(botoes.length - 1, i + 1)].focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); if (i > 0) botoes[i - 1].focus(); else if (e.currentTarget.closest('ul') === achados) campoNome.focus(); } else if (e.key === 'Escape' && e.currentTarget.closest('ul') === achados) { e.preventDefault(); campoNome.focus(); }
  };
  const itemDoAcervo = (m) => h('li', null, h('button', { type: 'button', class: 'acervo-item', 'data-obra': m.id, onClick: () => abrirObra(m), onKeydown: andarNaLista },
    h('span', { class: 'acervo-item-titulo' }, m.titulo), h('span', { class: 'acervo-item-autores' }, autoresDe(m))));
  let achadosAgora = [];
  const procurarNoAcervo = () => {
    const consulta = campoNome.value;
    achadosAgora = acervo ? buscarNoAcervo(acervo, consulta) : [];
    trocar(achados, achadosAgora.map(itemDoAcervo));
    achados.hidden = !achadosAgora.length;
    const aberta = acervo?.find((m) => m.id === obraDoTexto);
    // o nome que a própria música aberta pôs no campo não é uma busca
    const calar = !acervo || consulta.trim().length < 2 || (aberta && aberta.titulo === consulta && achadosAgora.length === 1);
    if (calar) { achados.hidden = true; estadoDaBusca.textContent = ''; return; }
    estadoDaBusca.textContent = achadosAgora.length ? t('musica.acervo.achados', { n: achadosAgora.length }) : t('musica.acervo.nada');
  };
  achados.hidden = true;
  campoNome.addEventListener('input', () => { refletirLinks(); gravarDepois(); procurarNoAcervo(); });
  campoNome.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const visiveis = achados.hidden ? [] : achadosAgora;
    if (e.key === 'Enter') { e.preventDefault(); if (visiveis.length) abrirObra(visiveis[0]); else links[0].click(); } else if (e.key === 'ArrowDown' && visiveis.length) { e.preventDefault(); achados.querySelector('button')?.focus(); }
  });
  campo.addEventListener('input', () => { obraDoTexto = ''; gravarDepois(); });

  // no banco, como na tela Acordes: a cifra vai na escrita internacional em letras; o nome é o que se vê
  const guardarNoBanco = ({ posicao, acorde, nome }, afinacao, capo) => salvarNoBanco({ nome, cifra: nomeDoAcorde(acorde, { ascii: true }), afinacao: textoDaAfinacao(afinacao),
    afinacaoId: afinacao.id ?? null, escalaMm: afinacao.escalaMm, capo, casas: posicao.casas });
  const avisarErroDoBanco = (e) => toast(e instanceof Error && e.message === 'banco:cheio' ? t('banco.cheio') : t('erros.inesperado'));

  const marcarAtual = () => {
    const au = estado.audio;
    if (!au?.player) return;
    const agora = au.player.currentTime;
    const tocou = agora > 0 || !au.player.paused;
    for (const b of resultado.querySelectorAll('.mu-cifra[data-inicio]')) {
      const atual = tocou && agora >= Number(b.dataset.inicio) && agora < Number(b.dataset.fim);
      b.classList.toggle('mu-atual', atual);
      if (atual) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    }
  };
  const montarAudio = () => {
    const estreita = globalThis.matchMedia?.('(max-width: 600px)').matches === true;
    estado.analise = analiseDeTrechos(trechosDoResultado(estado.audio.resultado, { inversoes: estado.inversoes, detalhado: true }), { porLinha: estreita ? 2 : 4, largura: estreita ? 9 : 10 });
  };
  const soltarAudio = () => {
    const au = estado.audio;
    if (!au) return;
    estado.audio = null;
    if (au.player) try { au.player.pause(); au.player.removeAttribute('src'); au.player.load(); } catch { /* sem player */ }
    if (au.url) try { URL.revokeObjectURL(au.url); } catch { /* já solto */ }
  };

  function desenhar() {
    const a = estado.analise;
    if (!a) { resultado.replaceChildren(); return; }
    const au = a.gerada ? estado.audio : null;
    const obra = !au && estado.obra && acervo ? acervo.find((m) => m.id === estado.obra) ?? null : null;
    const prefs = carregar();
    const ctx = contexto(prefs);
    const afinacao = afinacaoEmUso(prefs);
    const chavePrefs = `${textoDaAfinacao(afinacao)}|${prefs.escalaMm}|${prefs.casas}|${prefs.capo}`;
    if (estado.chavePrefs && estado.chavePrefs !== chavePrefs) estado.fixas = {};
    estado.chavePrefs = chavePrefs;
    const tr = transporMusica(a, estado.tom);
    // na letra, a cifra fica como foi colada; transposta, sai na escrita e na notação em uso, em sinais de teclado (colunas certas)
    const cifraDe = (acorde) => nomeDoAcorde(acorde, { escrita: ctx.escrita, alema: ctx.alema, ascii: true });
    const naLetra = (i) => (tr.acordes[i] && tr.tom !== 0 ? cifraDe(tr.acordes[i]) : a.acordes[i].escrito);
    const lida = (i) => Boolean(a.acordes[i].acorde);
    const idDe = (i) => `mu-cartao-${i}`;
    const irAoDiagrama = (i) => {
      const el = document.getElementById(idDe(i));
      if (!el) return;
      el.scrollIntoView({ block: 'center' });
      el.focus({ preventScroll: true });
    };
    const irAoTempo = (seg) => {
      if (!au?.player) return;
      try { au.player.currentTime = seg; au.player.play?.()?.catch?.(() => {}); } catch { /* sem player */ }
      marcarAtual();
    };
    const cifraTr = (nome) => {
      try { return ctx.acorde(transporAcorde(interpretarCifra(nome, { silabas: false }), tr.tom, tr.grafia)); } catch { return nome; }
    };
    const trocarAlt = (p) => {
      if (!au || !p.alternativa || !Array.isArray(p.origem)) return;
      const alt = p.alternativa;
      const lista = au.resultado.acordes;
      const gn = grafiaDoTom(au.resultado.tom);
      for (const idx of p.origem) {
        const s = lista[idx];
        if (!s) continue;
        const ant = { tonica: s.tonica, tipo: s.tipo, nome: gn[s.tonica] + s.tipo, confianca: s.confianca ?? 0.5 };
        s.tonica = alt.tonica; s.tipo = alt.tipo; s.baixo = null; s.confianca = 1; s.alternativa = ant;
      }
      const nt = estimarTom(lista);
      const ns = grafiaDoTom(nt);
      au.resultado.tom = nt ? { ...nt, nome: ns[nt.tonica] + (nt.modo === 'menor' ? 'm' : '') } : null;
      estado.fixas = {};
      montarAudio(); gravar(); desenhar();
      const msg = t('musica.audio.trocado', { cifra: cifraTr(alt.nome) });
      toast(msg); anunciar(msg);
    };

    const itensH = tr.acordes.map((ac, i) => (ac ? { acorde: ac, vezes: a.acordes[i].vezes } : null)).filter(Boolean);
    const harmonia = itensH.length ? analisarHarmonia(itensH) : null;
    const grauDe = (i) => (tr.acordes[i] && harmonia ? harmonia.porChave.get(nomeDoAcorde(tr.acordes[i], { ascii: true })) ?? null : null);

    let capoSug = null;
    const validos = tr.acordes.filter(Boolean);
    if (validos.length) {
      const ch = `${validos.map((x) => nomeDoAcorde(x, { ascii: true })).join(',')}|${textoDaAfinacao(afinacao)}|${prefs.escalaMm}|${prefs.casas}`;
      if (cacheCapo.chave !== ch) { cacheCapo.chave = ch; cacheCapo.valor = sugerirCapotraste(validos, afinacao, { maxCapo: 7, casas: prefs.casas }); }
      capoSug = cacheCapo.valor;
    }

    const linhas = a.linhas.map((l) => {
      if (l.tipo !== 'acordes') return h('div', { class: `mu-linha mu-${l.tipo}` }, l.texto);
      return h('div', { class: 'mu-linha mu-cifras' }, reescreverPartes(l.partes, (p) => naLetra(p.indice)).map((p) => {
        if (p.tipo === 'rotulo') {
          return au?.player && p.inicio != null
            ? h('button', { type: 'button', class: 'mu-rotulo mu-tempo', 'data-inicio': String(p.inicio), title: t('musica.audio.pularPara', { tempo: formatarTempo(p.inicio) }), onClick: () => irAoTempo(p.inicio) }, p.texto)
            : h('span', { class: 'mu-rotulo' }, p.texto);
        }
        if (p.tipo !== 'acorde') return p.texto;
        const g = estado.verGraus ? grauDe(p.indice) : null;
        const btn = h('button', { type: 'button', class: lida(p.indice) ? 'mu-cifra' : 'mu-cifra mu-recusada', title: t('musica.irPara', { cifra: p.texto }), 'data-inicio': p.inicio == null ? null : String(p.inicio),
          'data-fim': p.fim == null ? null : String(p.fim), onClick: () => irAoDiagrama(p.indice) }, p.texto);
        const ex = [];
        if (g) ex.push(h('span', { class: g.foraDoCampo ? 'mu-grau mu-grau-fora' : 'mu-grau' }, g.grau));
        if (au && p.confianca != null) {
          const niv = p.confianca >= 0.75 ? 'alta' : p.confianca >= 0.45 ? 'media' : 'baixa';
          const rotN = t(`musica.audio.conf.${niv}`);
          const ariaC = t('musica.audio.confAria', { nivel: rotN, pct: Math.round(p.confianca * 100) });
          ex.push(h('span', { class: `mu-conf mu-conf-${niv}`, title: ariaC, 'aria-label': ariaC }, rotN));
          if (p.confianca < 0.75 && p.alternativa?.nome) {
            const rAlt = cifraTr(p.alternativa.nome);
            const ariaA = t('musica.audio.trocarPara', { cifra: rAlt });
            ex.push(h('button', { type: 'button', class: 'mu-alt-btn', title: ariaA, 'aria-label': ariaA, onClick: () => trocarAlt(p) }, `⇄ ${rAlt}`));
          }
        }
        return ex.length ? h('span', { class: 'mu-cifra-grupo' }, btn, ...ex) : btn;
      }));
    });

    const sequenciaIndices = a.linhas
      .filter((l) => l.tipo === 'acordes')
      .flatMap((l) => l.partes.filter((p) => p.tipo === 'acorde').map((p) => p.indice));
    const fatiaAcordes = tr.acordes.slice(0, MAX_DIAGRAMAS);
    const otMusica = otimizarAcordesDaMusica(afinacao, fatiaAcordes, sequenciaIndices, {
      modo: estado.modoDiagramas,
      casas: prefs.casas,
      capo: prefs.capo,
      escolhasFixas: estado.fixas,
    });

    const comPosicao = [];
    const cartoes = a.acordes.slice(0, MAX_DIAGRAMAS).map((item, i) => {
      const acorde = tr.acordes[i];
      const semDiagrama = (nome, etiqueta, texto) => h('article', { class: 'cartao-diagrama mu-sem', id: idDe(i), tabindex: '-1' },
        h('h3', { class: 'cartao-diagrama-titulo' }, nome), h('p', null, h('span', { class: 'tag tag-no' }, etiqueta)), texto ? h('p', { class: 'mini' }, texto) : null);
      if (!acorde) return semDiagrama(item.escrito, t('musica.naoReconhecido'), mensagemDeErroDeCifra(item.erro));
      const nome = ctx.acorde(acorde);
      const passoOt = otMusica.itens[i];
      const posicao = passoOt?.posicao ?? null;
      if (!posicao) return semDiagrama(nome, t('musica.semPosicao'), null);
      const dados = { posicao, acorde, nome };
      comPosicao.push(dados);
      const btnAlternarForma = passoOt.candidatos.length > 1
        ? h('button', {
            type: 'button',
            class: passoOt.fixado ? 'btn btn-contorno peq' : 'btn btn-texto peq',
            onClick: () => {
              const prox = (passoOt.indiceCandidato + 1) % passoOt.candidatos.length;
              estado.fixas = { ...estado.fixas, [i]: prox };
              desenhar();
            },
          }, t('progressao.trocarForma', { atual: passoOt.indiceCandidato + 1, total: passoOt.candidatos.length }))
        : null;
      const btnSoltarForma = passoOt.fixado
        ? h('button', {
            type: 'button',
            class: 'btn btn-texto peq',
            onClick: () => {
              const copia = { ...estado.fixas };
              delete copia[i];
              estado.fixas = copia;
              desenhar();
            },
          }, t('progressao.otimizarAuto'))
        : null;
      const salvar = h('button', { type: 'button', class: 'btn btn-texto peq', onClick: () => {
        try {
          const r = guardarNoBanco(dados, afinacao, prefs.capo);
          toast(r.repetido ? t('banco.jaSalvo') : r.gravou ? t('banco.salvo', { nome }) : t('banco.semEspaco'));
        } catch (e) { avisarErroDoBanco(e); }
      } }, icon('bookmark', 16), t('acordes.salvar'));
      const mais = h('a', { class: 'btn btn-texto peq', href: `/acordes/?c=${encodeURIComponent(cifraDe(acorde))}`, 'aria-label': t('musica.maisPosicoesAria', { cifra: nome }) }, t('musica.maisPosicoes'));
      const gInfo = grauDe(i);
      const saida = passoOt.saidaPrincipal;
      const acDestino = saida ? tr.acordes[saida.destinoIndice] : null;
      const dicaTrocaCard = saida && acDestino
        ? h('div', { class: `prog-transicao mu-troca-dica nivel-${saida.transicao.nivel}` },
            h('div', { class: 'prog-transicao-cab' },
              h('span', { class: 'prog-seta' }, `→ ${ctx.acorde(acDestino)}${saida.vezes > 1 ? ` (${saida.vezes}×)` : ''}`),
              h('span', { class: `prog-nivel-tag nivel-${saida.transicao.nivel}` }, t(`progressao.nivel.${saida.transicao.nivel}`))),
            h('p', { class: 'prog-transicao-dica' }, dicaDeTransicao(saida.transicao)))
        : null;
      const extraCard = [
        gInfo ? h('p', { class: 'mini' }, h('span', { class: gInfo.foraDoCampo ? 'tag tag-ouro' : 'tag' }, gInfo.grau, ' · ', gInfo.motivo ? t(`harmonia.motivo.${gInfo.motivo}`) : t(`harmonia.funcao.${gInfo.funcao}`))) : null,
        posicao.faltam.length ? h('p', { class: 'mini mudo' }, t('acordes.semGraus', { graus: posicao.faltam.join(', ') })) : null,
        dicaTrocaCard,
      ];
      const cartao = cartaoDiagrama({ posicao, afinacao, nome, acorde, capo: prefs.capo, titulo: nome, extra: extraCard, acoes: [btnAlternarForma, btnSoltarForma, salvar, mais].filter(Boolean) });
      cartao.id = idDe(i);
      cartao.tabIndex = -1;
      return cartao;
    });

    const seletorModoMusica = comPosicao.length >= 2
      ? h('div', { class: 'prog-modos', role: 'group', 'aria-label': t('progressao.focoRotulo') },
          h('span', { class: 'campo-rotulo' }, t('progressao.focoRotulo')),
          h('div', { class: 'chips' }, MODOS_OTIMIZACAO.map((m) =>
            h('button', {
              type: 'button',
              class: m === estado.modoDiagramas ? 'chip on' : 'chip',
              'aria-pressed': m === estado.modoDiagramas ? 'true' : 'false',
              onClick: () => {
                estado.modoDiagramas = m;
                estado.fixas = {};
                desenhar();
              },
            }, t(`progressao.modos.${m}`)))))
      : null;

    const badgesResumoMusica = comPosicao.length >= 2
      ? h('div', { class: 'prog-resumo-tags' },
          h('span', { class: 'tag' }, t('progressao.resumoPestanas', { n: otMusica.resumo.totalPestanas })),
          otMusica.resumo.totalTrocas > 0 ? h('span', { class: 'tag tag-verde' }, t('progressao.resumoPivos', { n: otMusica.resumo.totalAncoras })) : null,
          otMusica.resumo.totalTrocas > 0 ? h('span', { class: 'tag' }, t('progressao.resumoSaltoMax', { casas: otMusica.resumo.saltoMaximoCasas })) : null)
      : null;

    const seqParaProgressao = [];
    for (const idx of sequenciaIndices) {
      const ac = tr.acordes[idx];
      if (!ac) continue;
      const cif = cifraDe(ac);
      if (seqParaProgressao[seqParaProgressao.length - 1] !== cif) seqParaProgressao.push(cif);
      if (seqParaProgressao.length >= MAX_ACORDES_PROGRESSAO) break;
    }
    const linkProgressao = seqParaProgressao.length >= 2
      ? h('a', {
          class: 'btn btn-contorno peq',
          href: `/acordes/progressao?p=${encodeURIComponent(seqParaProgressao.join(' - '))}${estado.modoDiagramas !== 'equilibrado' ? `&m=${estado.modoDiagramas}` : ''}`,
        }, icon('forward', 16), t('progressao.tituloAba'))
      : null;

    const salvarTodos = () => {
      let novos = 0;
      let repetidos = 0;
      try {
        for (const dados of comPosicao) {
          const r = guardarNoBanco(dados, afinacao, prefs.capo);
          if (r.repetido) repetidos++; else if (r.gravou) novos++; else { toast(t('banco.semEspaco')); return; }
        }
        toast(t('musica.salvos', { novos, repetidos }));
      } catch (e) { avisarErroDoBanco(e); }
    };
    const mudarTom = (para, foco) => {
      estado.tom = normalizarTom(para);
      if (estado.tom === 0) estado.capoAplicado = 0;
      estado.fixas = {};
      gravar();
      desenhar();
      (document.getElementById(foco) ?? document.getElementById('mu-subir'))?.focus({ preventScroll: true });
      anunciar(t('musica.tomAtual', { n: estado.tom }));
    };
    const aplicarCapo = (k) => {
      if (carregar().capo !== 0) atualizar({ capo: 0 });
      estado.tom = normalizarTom(estado.tom - k);
      estado.capoAplicado = k;
      estado.fixas = {};
      gravar(); desenhar();
      const msg = t('harmonia.capoAplicado', { n: k });
      toast(msg); anunciar(msg);
    };
    const copiarIa = async () => {
      const inst = afinacao.id ? t(`predefinicoes.${afinacao.id}`) : t('banco.afinacaoPropria');
      const sequencia = a.linhas.filter((l) => l.tipo === 'acordes').flatMap((l) => l.partes.filter((p) => p.tipo === 'acorde')).map((p) => ({ nome: naLetra(p.indice), grau: grauDe(p.indice)?.grau ?? null }));
      const acordesUnicos = a.acordes.map((it, i) => ({ nome: tr.acordes[i] ? ctx.acorde(tr.acordes[i]) : it.escrito, grau: grauDe(i)?.grau ?? null }));
      const ok = await copiarTexto(contextoIaMusica({ instrumento: inst, afinacaoTexto: afinacaoPorExtenso(afinacao, ctx), capo: estado.capoAplicado || prefs.capo, transposicao: tr.tom, harmonia, sequencia, acordesUnicos, capoSugerido: capoSug }));
      const msg = t(ok ? 'ia.copiado' : 'ia.naoCopiou');
      toast(msg); anunciar(msg);
    };
    const botaoTom = (id, sinal, rotulo, para) => h('button', { type: 'button', id, class: 'btn btn-contorno peq musica-tom-btn', 'aria-label': rotulo, title: rotulo, onClick: () => mudarTom(para, id) }, sinal);

    let cardHarmonia = null;
    if (a.acordes.length && (harmonia?.tom || capoSug)) {
      const tomTxt = harmonia?.tom ? `${cifraTr(harmonia.tom.nome)} (${t(`harmonia.modo.${harmonia.tom.modo}`)})` : t('musica.audio.tomIncerto');
      const bCampo = harmonia?.campo?.length ? h('div', { class: 'harmonia-campo' },
        h('span', { class: 'campo-rotulo' }, t('harmonia.campo')),
        h('div', { class: 'etiquetas' }, harmonia.campo.map((g) => h('span', { class: g.funcao === 'tonica' ? 'tag tag-verde' : g.funcao === 'dominante' ? 'tag tag-ouro' : 'tag', title: t(`harmonia.funcao.${g.funcao}`) }, h('strong', null, g.grau), ' ', cifraTr(g.cifra))))) : null;
      const m = capoSug?.melhor;
      const bCapo = estado.capoAplicado > 0 ? avisoEl(t('harmonia.capoAplicado', { n: estado.capoAplicado }))
        : m ? h('div', { class: 'harmonia-capo' },
          h('p', { class: 'pequeno' }, h('strong', null, t('harmonia.capoSugestao', { capo: m.capo, pestanas: m.pestanas, antes: capoSug.base.pestanas }))),
          h('p', { class: 'ajuda-campo' }, t('harmonia.capoFormas', { formas: m.formas.slice(0, 6).map((f) => ctx.acorde(f.forma)).join(', ') })),
          h('button', { type: 'button', id: 'mu-aplicar-capo', class: 'btn btn-contorno peq', onClick: () => aplicarCapo(m.capo) }, t('harmonia.capoAplicar')))
          : capoSug?.base ? h('p', { class: 'ajuda-campo' }, t('harmonia.capoOtimo')) : null;
      const profMusica = blocoProfessorIa({
        tipo: 'musica',
        montarDados: () => {
          const inst = afinacao.id ? t(`predefinicoes.${afinacao.id}`) : t('banco.afinacaoPropria');
          const sequencia = a.linhas.filter((l) => l.tipo === 'acordes').flatMap((l) => l.partes.filter((p) => p.tipo === 'acorde')).map((p) => ({ nome: naLetra(p.indice), grau: grauDe(p.indice)?.grau ?? null }));
          const acordesUnicos = a.acordes.map((it, i) => ({ nome: tr.acordes[i] ? ctx.acorde(tr.acordes[i]) : it.escrito, grau: grauDe(i)?.grau ?? null }));
          return dadosProfessorMusica({ instrumento: inst, afinacaoTexto: afinacaoPorExtenso(afinacao, ctx), capo: estado.capoAplicado || prefs.capo, harmonia, sequencia, acordesUnicos, capoSugerido: capoSug });
        },
      });
      cardHarmonia = h('section', { class: 'painel harmonia-card', 'aria-labelledby': 'mu-harmonia-titulo' },
        h('div', { class: 'harmonia-cab' },
          h('h3', { class: 'painel-titulo', id: 'mu-harmonia-titulo' }, t('harmonia.titulo')),
          h('div', { class: 'harmonia-acoes' },
            harmonia?.tom ? h('button', { type: 'button', id: 'mu-ver-graus', class: estado.verGraus ? 'chip on' : 'chip', 'aria-pressed': estado.verGraus ? 'true' : 'false', onClick: () => { estado.verGraus = !estado.verGraus; desenhar(); } }, t('harmonia.verGraus')) : null,
            h('button', { type: 'button', class: 'btn btn-contorno peq', onClick: copiarIa }, icon('copy', 16), t('ia.copiar')))),
        harmonia?.tom ? h('p', { class: 'pequeno' }, `${t('musica.audio.tom')}: `, h('strong', null, tomTxt)) : null,
        bCampo, bCapo, profMusica);
    }

    let dadosDoAudio = null;
    if (au) {
      const r = au.resultado;
      let tom = t('musica.audio.tomIncerto');
      try { if (r.tom) tom = ctx.acorde(transporAcorde(interpretarCifra(r.tom.nome, { silabas: false, minusculas: false }), tr.tom, tr.grafia)); } catch { /* fica incerto */ }
      const cents = Math.round(r.afinacao.cents);
      const hz = (Math.round(r.afinacao.hz * 10) / 10).toLocaleString(document.documentElement.lang || undefined);
      const mudarInversoes = (e) => {
        estado.inversoes = e.target.checked === true;
        estado.fixas = {};
        montarAudio();
        gravar();
        desenhar();
        document.getElementById('mu-inversoes')?.focus({ preventScroll: true });
      };
      dadosDoAudio = [
        h('p', { class: 'ajuda-campo' }, t('musica.audio.arquivo', { nome: au.nome })),
        h('dl', { class: 'musica-dados' },
          h('div', null, h('dt', null, t('musica.audio.tom')), h('dd', null, tom)),
          h('div', null, h('dt', null, t('musica.audio.afinacao')), h('dd', null, t('musica.audio.afinacaoValor', { hz, cents: `${cents > 0 ? '+' : cents < 0 ? '−' : '±'}${Math.abs(cents)}` })))),
        au.player ? h('p', { class: 'ajuda-campo', id: 'ajuda-player' }, t('musica.audio.playerAjuda')) : null,
        au.player,
        h('label', { class: 'chave' }, h('input', { type: 'checkbox', id: 'mu-inversoes', checked: estado.inversoes, onChange: mudarInversoes }),
          h('span', null, h('strong', null, t('musica.audio.inversoes')), h('span', { class: 'ajuda-campo' }, t('musica.audio.inversoesAjuda')))),
        avisoEl(t('musica.audio.aviso'))
      ];
    }

    const dadosDaObra = obra ? [
      h('p', { class: 'acervo-autores' }, autoresDe(obra)),
      h('p', { class: 'acervo-marcas' },
        h('span', { class: 'tag tag-verde' }, obra.origem === 'tradicional' ? t('musica.acervo.tradicionalMarca') : t('musica.acervo.dominioPublico')),
        h('span', { class: 'tag tag-ouro', id: 'mu-harmonizacao' }, t('musica.acervo.harmonizacao'))),
      avisoEl(t('musica.acervo.harmonizacaoAjuda')),
      h('p', { class: 'ajuda-campo acervo-credito' }, t('musica.acervo.credito'), ' ',
        h('a', { href: obra.fonte.url, target: '_blank', rel: 'noopener noreferrer' }, obra.fonte.nome))
    ] : null;
    const tituloDaFolha = au ? t('musica.audio.resultado') : obra ? (obra.ano ? t('musica.acervo.tituloComAno', { titulo: obra.titulo, ano: obra.ano }) : obra.titulo) : t('musica.folha');

    trocar(resultado,
      h('h2', { class: 'musica-titulo', id: 'musica-titulo', tabindex: '-1' }, tituloDaFolha),
      dadosDoAudio,
      dadosDaObra,
      a.truncado ? avisoEl(t('musica.truncada', { n: LIMITE_TEXTO })) : null,
      a.acordes.length ? h('div', { class: 'musica-tom', role: 'group', 'aria-label': t('musica.tom') },
        h('span', { class: 'campo-rotulo' }, t('musica.tom')),
        botaoTom('mu-descer', '−', t('musica.descer'), tr.tom - 1),
        h('span', { class: 'musica-tom-valor' }, t('musica.tomAtual', { n: tr.tom })),
        botaoTom('mu-subir', '+', t('musica.subir'), tr.tom + 1),
        tr.tom ? h('button', { type: 'button', id: 'mu-original', class: 'btn btn-texto peq', onClick: () => mudarTom(0, 'mu-subir') }, t('musica.original')) : null)
        : avisoEl(t('musica.semAcordes'), { erro: true }),
      cardHarmonia,
      h('div', { class: 'musica-folha', role: 'region', 'aria-label': au ? t('musica.audio.resultado') : t('musica.folha'), tabindex: '0' }, linhas),
      a.acordes.length ? [
        h('h2', { class: 'musica-titulo' }, t('musica.acordes', { n: a.acordes.length })),
        h('p', { class: 'ajuda-campo' }, t('musica.acordesAjuda')),
        prefs.capo > 0 ? avisoEl(t('acordes.avisoCapo', { n: prefs.capo })) : null,
        a.acordes.length > MAX_DIAGRAMAS ? avisoEl(t('musica.muitos', { n: MAX_DIAGRAMAS })) : null,
        seletorModoMusica,
        badgesResumoMusica,
        comPosicao.length ? h('div', { class: 'musica-acoes' },
          h('button', { type: 'button', class: 'btn btn-contorno peq', onClick: salvarTodos }, icon('bookmark', 16), t('musica.salvarTodos')),
          linkProgressao) : null,
        h('div', { class: 'grade-diagramas musica-grade' }, cartoes)
      ] : null);
    marcarAtual();
  }

  /** Lê o que está no campo. `aviso`: a pessoa pediu (leva o foco ao resultado e anuncia); sem ele é a música guardada, ao abrir a tela. */
  function analisar(aviso) {
    const bruto = campo.value;
    if (estado.audio) { soltarAudio(); estado.tom = bruto === estado.analisado ? tomDoTexto : 0; } // o texto colado toma o lugar do resultado do áudio
    if (bruto !== estado.analisado) estado.fixas = {};
    if (bruto !== estado.analisado && aviso) { estado.tom = 0; estado.capoAplicado = 0; } // outra música: volta ao tom original
    estado.analisado = bruto;
    estado.obra = bruto.trim() ? obraDoTexto : '';
    estado.analise = bruto.trim() ? analisarMusica(bruto, { alema: contexto().alema }) : null;
    if (aviso) { gravarDepois.cancel(); gravar(); }
    desenhar();
    if (!aviso || !estado.analise) return;
    document.getElementById('musica-titulo')?.focus({ preventScroll: true });
    document.getElementById('musica-titulo')?.scrollIntoView({ block: 'start' });
    anunciar(estado.analise.acordes.length ? t('musica.anuncio', { n: estado.analise.acordes.length }) : t('musica.semAcordes'));
  }

  const limpar = () => {
    tarefa?.cancelar();
    soltarAudio();
    recadoAudio.replaceChildren();
    gravarDepois.cancel();
    campo.value = '';
    campoNome.value = '';
    obraDoTexto = '';
    estado.obra = '';
    procurarNoAcervo();
    refletirLinks();
    recado.replaceChildren();
    estado.analise = null;
    estado.analisado = null;
    estado.tom = 0;
    estado.capoAplicado = 0;
    estado.fixas = {};
    apagarMusica();
    desenhar();
    toast(t('musica.limpo'));
    campo.focus();
  };

  // Áudio: o arquivo escolhido é decodificado e analisado aqui mesmo (audio-analise.js); nada dele é enviado nem guardado.
  let tarefa = null; // { cancelar } da análise em curso
  let vez = 0;
  const etapaEl = h('span', { id: 'mu-etapa', class: 'musica-etapa', role: 'status', 'aria-live': 'polite' });
  const barra = h('progress', { id: 'mu-progresso', class: 'musica-barra', max: '100', 'aria-labelledby': 'mu-etapa' });
  const andamento = h('div', { class: 'musica-andamento', hidden: true }, etapaEl, barra,
    h('button', { type: 'button', id: 'mu-cancelar', class: 'btn btn-contorno peq', onClick: () => tarefa?.cancelar() }, t('musica.audio.cancelar')));
  const recadoAudio = h('div', { class: 'musica-recado', role: 'status', 'aria-live': 'polite' });
  const campoAudio = h('input', { id: 'campo-audio', class: 'campo musica-arquivo', type: 'file', accept: 'audio/*', 'aria-describedby': 'ajuda-audio' });
  let etapaAtual = null;
  const mostrarEtapa = (etapa) => {
    if (etapa === etapaAtual) return;
    etapaAtual = etapa;
    etapaEl.textContent = t(`musica.audio.etapas.${etapa}`);
  };
  const mostrarProgresso = ({ etapa, progresso }) => {
    mostrarEtapa(etapa);
    barra.value = Math.round(100 * Math.min(1, Math.max(0, progresso)));
  };

  function mostrarAudio(r, arquivo) {
    soltarAudio();
    const url = URL.createObjectURL(arquivo);
    const player = h('audio', { class: 'musica-player', controls: '', preload: 'metadata', src: url, 'aria-label': t('musica.audio.player'), 'aria-describedby': 'ajuda-player' });
    for (const ev of ['timeupdate', 'seeked', 'play', 'ended']) player.addEventListener(ev, marcarAtual);
    estado.audio = { resultado: r, nome: String(arquivo.name ?? '').slice(0, MAX_NOME), url, player };
    estado.tom = 0;
    estado.inversoes = false;
    estado.fixas = {};
    montarAudio();
    gravar();
    desenhar();
    document.getElementById('musica-titulo')?.focus({ preventScroll: true });
    document.getElementById('musica-titulo')?.scrollIntoView({ block: 'start' });
    anunciar(t('musica.anuncio', { n: estado.analise.acordes.length }));
  }

  async function analisarAudio(arquivo) {
    tarefa?.cancelar();
    const minha = ++vez;
    let exec = null;
    let cancelado = false;
    let cortar;
    const corte = new Promise((_, falha) => { cortar = falha; });
    corte.catch(() => {});
    tarefa = { cancelar: () => { cancelado = true; exec?.cancelar(); cortar(new ErroDeAnalise('cancelado')); } };
    recadoAudio.replaceChildren();
    andamento.hidden = false;
    const rodar = async (semWorker) => {
      etapaAtual = null;
      mostrarEtapa('ler');
      barra.removeAttribute('value'); // sem valor: barra indeterminada enquanto o navegador abre o arquivo
      const { amostras, taxa } = await Promise.race([decodificarArquivo(arquivo), corte]);
      if (cancelado) throw new ErroDeAnalise('cancelado');
      exec = analisarAmostras(amostras, taxa, { semWorker, aoProgresso: (p) => { if (minha === vez && !cancelado) mostrarProgresso(p); } });
      return Promise.race([exec.promessa, corte]);
    };
    try {
      let r;
      // o worker recebe as amostras por transferência: se ele não carregar, o arquivo é aberto de novo e a conta roda aqui, em fatias
      try { r = await rodar(false); } catch (e) { if (e instanceof ErroDeAnalise && e.codigo === 'trabalhador' && !cancelado) r = await rodar(true); else throw e; }
      if (minha !== vez) return;
      if (!r?.acordes?.length) throw new ErroDeAnalise('nenhum');
      mostrarAudio(r, arquivo);
    } catch (e) {
      if (minha !== vez) return;
      const chave = chaveDoErroDeAudio(e instanceof ErroDeAnalise ? e.codigo : null);
      trocar(recadoAudio, avisoEl(t(`musica.audio.erros.${chave}`, { min: MAX_MINUTOS, mb: MAX_ARQUIVO_MB }), { erro: chave !== 'cancelado' }));
    } finally {
      if (minha === vez) { andamento.hidden = true; tarefa = null; campoAudio.value = ''; }
    }
  }
  campoAudio.addEventListener('change', () => { const arquivo = campoAudio.files?.[0]; if (arquivo) analisarAudio(arquivo); });
  pendente = () => { tarefa?.cancelar(); soltarAudio(); };

  // Favorito do navegador (computador): o link é para arrastar à barra de favoritos. Aqui dentro o clique não faz nada (e a CSP do app,
  // que fica como está, não deixaria o código rodar nesta página); para quem não consegue arrastar, o mesmo código fica num campo de copiar.
  const codigo = codigoDoFavorito({ destino: destinoDoFavorito() });
  const linkFavorito = h('a', { class: 'btn btn-contorno peq', href: codigo, draggable: 'true', onClick: (e) => { e.preventDefault(); toast(t('musica.favorito.arraste')); } }, icon('bookmark', 16), t('musica.favorito.link'));
  const campoCodigo = h('textarea', { id: 'campo-favorito', class: 'campo musica-codigo', rows: '3', readonly: true, value: codigo, spellcheck: 'false', 'aria-describedby': 'ajuda-favorito', onFocus: (e) => e.target.select() });
  const copiarCodigo = async () => {
    try { await navigator.clipboard.writeText(codigo); toast(t('musica.favorito.copiado')); } catch {
      campoCodigo.focus();
      campoCodigo.select();
      toast(t('musica.favorito.naoCopiou'));
    }
  };

  /** Abre uma música do acervo: o texto vai para o campo e segue o mesmo caminho do texto colado (diagramas, transposição, banco). */
  function abrirObra(m) {
    campo.value = m.texto;
    campoNome.value = m.titulo;
    refletirLinks();
    obraDoTexto = m.id;
    recado.replaceChildren();
    achados.hidden = true;
    estadoDaBusca.textContent = '';
    analisar(true);
  }
  const listaDoAcervo = h('ul', { class: 'acervo-lista', 'aria-labelledby': 'mu-acervo-titulo' });
  const tituloDoAcervo = h('summary', { id: 'mu-acervo-titulo' }, t('musica.acervo.secao', { n: 0 }));
  const blocoDoAcervo = h('details', { class: 'opcoes', id: 'mu-acervo', hidden: true }, tituloDoAcervo,
    h('p', { class: 'ajuda-campo' }, t('musica.acervo.ajuda')), listaDoAcervo);
  carregarAcervo().then((lista) => {
    acervo = lista;
    tituloDoAcervo.textContent = t('musica.acervo.secao', { n: lista.length });
    trocar(listaDoAcervo, lista.map(itemDoAcervo));
    blocoDoAcervo.hidden = false;
    if (estado.obra) desenhar(); // a música guardada era do acervo: agora dá para mostrar de quem é
    if (document.activeElement === campoNome) procurarNoAcervo();
  }, () => { estadoDaBusca.textContent = t('musica.acervo.erro'); });

  /** Põe na tela um texto que veio de fora (compartilhamento ou favorito): segue o mesmo caminho do texto colado. */
  const receber = (texto, nome = '') => {
    campo.value = texto;
    obraDoTexto = '';
    if (nome && !campoNome.value.trim()) { campoNome.value = nome; refletirLinks(); }
    recado.replaceChildren();
    analisar(true);
    toast(t('musica.receber.recebida'));
  };
  const recados = { nada: t('musica.receber.nada'), soUrl: t('musica.receber.soUrl'), semApp: t('musica.receber.semApp') };
  const avisar = (qual) => trocar(recado, avisoEl(recados[qual]));
  /** Depois de a tela entrar na página: texto no fragmento (favorito) ou guardado pelo service worker (compartilhamento). */
  async function aoAbrir() {
    const fragmento = lerFragmento(globalThis.location?.hash);
    const compartilhado = query?.get('compartilhado') ?? null;
    if (!fragmento && compartilhado == null) return;
    try { // o texto e a marca saem do endereço: recarregar ou voltar não repete a entrega
      const url = new URL(location.href);
      url.searchParams.delete('compartilhado');
      history.replaceState(history.state, '', url.pathname + url.search);
    } catch { /* sem history */ }
    if (fragmento) { if (fragmento.texto.trim()) receber(fragmento.texto); else avisar('nada'); return; }
    if (compartilhado === 'semapp') { avisar('semApp'); return; }
    const r = escolherCompartilhado(await pegarCompartilhado());
    if (r.texto) receber(r.texto, r.nome); else avisar(r.soUrl ? 'soUrl' : 'nada');
  }

  const afinacaoUi = seletorDeAfinacao({ aoMudar: () => { estado.fixas = {}; desenhar(); }, idBase: 'mu' });
  const no = h('div', null,
    h('div', { class: 'hero' }, h('h1', { id: 'titulo-pagina', tabindex: '-1' }, t('musica.titulo')), h('p', null, t('musica.sub'))),
    recado,
    h('section', { class: 'painel', 'aria-label': t('afinacao.secao') }, afinacaoUi.el),
    h('section', { class: 'painel', 'aria-labelledby': 'musica-busca-titulo' },
      h('h2', { class: 'painel-titulo', id: 'musica-busca-titulo' }, t('musica.buscaSecao')),
      h('ol', { class: 'lista-passos' }, tl('musica.passos').map((p) => h('li', null, p))),
      h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('musica.nome')), campoNome),
      h('p', { class: 'ajuda-campo', id: 'ajuda-musica-acervo' }, t('musica.acervo.buscaAjuda')),
      estadoDaBusca,
      achados,
      blocoDoAcervo,
      h('div', { class: 'musica-acoes' }, links),
      h('p', { class: 'ajuda-campo', id: 'ajuda-musica-busca' }, t('musica.procurarAjuda')),
      h('p', { class: 'ajuda-campo' }, t('musica.receber.dica')),
      h('details', { class: 'opcoes' }, h('summary', null, t('musica.favorito.titulo')),
        h('p', { class: 'ajuda-campo' }, t('musica.favorito.ajuda')),
        h('p', { class: 'musica-acoes' }, linkFavorito),
        h('label', { class: 'campo-rotulo', for: 'campo-favorito' }, t('musica.favorito.codigo')), campoCodigo,
        h('p', { class: 'ajuda-campo', id: 'ajuda-favorito' }, t('musica.favorito.codigoAjuda')),
        h('button', { type: 'button', class: 'btn btn-texto peq', onClick: copiarCodigo }, t('musica.favorito.copiar')))),
    h('form', { class: 'painel', onSubmit: (e) => { e.preventDefault(); analisar(true); } },
      h('label', { class: 'campo-rotulo', for: 'campo-musica' }, t('musica.campo')), campo,
      h('p', { class: 'ajuda-campo', id: 'ajuda-musica' }, t('musica.campoAjuda', { n: LIMITE_TEXTO })),
      h('div', { class: 'musica-acoes' },
        h('button', { type: 'submit', class: 'btn btn-primario' }, icon('musica', 18), t('musica.mostrar')),
        h('button', { type: 'button', class: 'btn btn-texto perigo', onClick: limpar }, icon('trash', 16), t('musica.limpar')))),
    avisoEl(t('musica.aviso')),
    h('section', { class: 'painel', 'aria-labelledby': 'musica-audio-titulo' },
      h('h2', { class: 'painel-titulo', id: 'musica-audio-titulo' }, t('musica.audio.secao')),
      h('label', { class: 'campo-rotulo', for: 'campo-audio' }, t('musica.audio.campo')), campoAudio,
      h('p', { class: 'ajuda-campo', id: 'ajuda-audio' }, t('musica.audio.ajuda', { min: MAX_MINUTOS })),
      andamento,
      recadoAudio,
      avisoEl(t('musica.audio.aviso'))),
    resultado);

  if (guardada.audio) {
    estado.audio = { resultado: guardada.audio.resultado, nome: guardada.audio.nome, url: null, player: null };
    estado.tom = guardada.audio.tom;
    estado.inversoes = guardada.audio.inversoes;
    montarAudio();
    desenhar();
  } else if (guardada.texto.trim()) analisar(false);
  return { titulo: t('musica.tituloAba'), node: no, depois: () => { aoAbrir(); } };
}
