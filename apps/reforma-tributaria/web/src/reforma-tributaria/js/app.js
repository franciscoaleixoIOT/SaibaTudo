// Interface principal do SaibaTudo Reforma Tributária (design oficial SaibaTudo, 5 idiomas completos,
// tema Claro/Escuro/Auto com color-scheme sincronizado, escala de fonte, histórico local e IA verificada).
import { nomeNcm, responderLocal, selecionarTrechosAsk } from './answers.js';
import { htmlBuscaVazia, htmlCarregando, htmlErroCarga } from './estados.js';
import { htmlRespostaIa, ligarCitacoes, perguntarIa } from './ia.js';
import { IDIOMAS, catalogo, definirIdioma, fmtMoeda, fmtPct, idiomaAtual } from './i18n.js';
import { motivoSemIa } from './nlu.js';
import { PERFIS } from './perfis.js';
import { contemDadoPessoal, normalizar, semDadoPessoal } from './seguranca.js';
import { tratamentoDoServico } from './regimes.js';
import { cbsReferenciaDoAno, compararRegimes, compararTransicao, limiteCashback, memoriaCalculo, porDentroParaPorFora, porForaParaPorDentro, reducaoCbsIbs, simularOperacao } from './simulador.js';

const BASE = '/reforma-tributaria/data';
const CHAVE_PREFS = 'strt:prefs';
const CHAVE_PREFS_FALLBACK = 'st26:prefs';
const CICLO_TEMA = ['SISTEMA', 'CLARO', 'ESCURO'];
const CICLO_FONTE = ['NORMAL', 'GRANDE', 'MUITO_GRANDE', 'PEQUENA'];
const ESCALA_FONTE = { PEQUENA: 0.9, NORMAL: 1, GRANDE: 1.15, MUITO_GRANDE: 1.3 };
const ABAS_VALIDAS = ['assistente', 'simulador', 'tabelas', 'transicao', 'novidades'];

const dados = { simplesNacional: null, dfe: null, manifest: null, regras: null, fontes: null, diff: null, csts: [], cClassTrib: [], anexos: [], ncmBeneficios: [], impostoSeletivoNcm: [], nbsServicos: [], novidades: null, textos: [] };
let abaAtiva = 'assistente';
let subTabela = 'ncm';
let limiteTabela = 40;
let ultimaResposta = null;
let estadoCarga = 'carregando';
let erroCarga = null;
let modoIaAtual = 'detalhado';
let itemSimuladoCtx = null;
let consultaAnterior = null;

const ROTULO_INTENT = {
  CONSULTA_ANEXO: 'Anexo / Benefício Legal',
  CONSULTA_NCM: 'Consulta NCM',
  CONSULTA_NBS: 'Consulta NBS / Serviços',
  CONSULTA_CCLASSTRIB: 'Classificação cClassTrib',
  CONSULTA_CST: 'Código CST',
  SIMULAR_CALCULO: 'Simulação Determinística',
  CASHBACK: 'Cashback (CadÚnico)',
  SPLIT_PAYMENT: 'Split Payment',
  SIMPLES_NACIONAL: 'Simples Nacional & MEI',
  IMPOSTO_SELETIVO: 'Imposto Seletivo (IS)',
  CRONOGRAMA_TRANSICAO: 'Transição 2026–2033',
  COMITE_GESTOR: 'CG-IBS (LC 227/2026)',
  ITCMD: 'ITCMD Progressivo',
  SALDOS_CREDORES: 'Saldos Credores',
  ALUGUEL_IMOVEL: 'Aluguel de Imóvel',
  NOTAS_TECNICAS: 'DF-e & Notas Técnicas',
  NOTA_FISCAL_DFE: 'DF-e & Notas Técnicas',
  NOVIDADES: 'Tramitação & Atos Oficiais',
  IBS_CBS: 'IBS e CBS (IVA Dual)',
  REDUCOES: 'Reduções de Alíquota',
  ALIQUOTA_REFERENCIA: 'Alíquota de Referência',
  MARCOS_LEGAIS: 'Marcos Legais',
  BUSCA_PRODUTO: 'Busca por Produto ou Serviço',
  CONCEITO: 'Base Oficial',
  DESCONHECIDA: 'Não encontrado',
  GERAL: 'Base Oficial',
  RECUSA_FRAUDE: 'Integridade Fiscal',
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function lerPrefs() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_PREFS) || 'null')
      || JSON.parse(localStorage.getItem(CHAVE_PREFS_FALLBACK) || 'null')
      || {};
  } catch {
    return {};
  }
}

function lerSite() {
  try { return JSON.parse(localStorage.getItem(CHAVE_PREFS_FALLBACK) || 'null') || {}; } catch { return {}; }
}

function salvarPrefs(parcial) {
  try {
    const atual = JSON.parse(localStorage.getItem(CHAVE_PREFS) || 'null') || lerPrefs();
    localStorage.setItem(CHAVE_PREFS, JSON.stringify({ ...atual, ...parcial }));
    // o tema é um só para o site todo: volta para a chave que a página principal lê
    if (parcial.tema) localStorage.setItem(CHAVE_PREFS_FALLBACK, JSON.stringify({ ...lerSite(), tema: parcial.tema }));
  } catch { /* sem armazenamento */ }
}

const prefsIniciais = lerPrefs();
const temaInicial = lerSite().tema ?? prefsIniciais.tema;
let temaAtual = CICLO_TEMA.includes(temaInicial) ? temaInicial : 'SISTEMA';
let fonteAtual = CICLO_FONTE.includes(prefsIniciais.tamanhoFonte) ? prefsIniciais.tamanhoFonte : 'NORMAL';
let historico = Array.isArray(prefsIniciais.historico) ? prefsIniciais.historico.slice(0, 20) : [];
let histIdx = historico.length ? 0 : -1;
let perfilAtual = PERFIS.some((p) => p.id === prefsIniciais.perfil) ? prefsIniciais.perfil : 'geral';
let favoritos = Array.isArray(prefsIniciais.favoritos) ? prefsIniciais.favoritos.slice(0, 80) : [];

function aplicarTema(t) {
  const r = document.documentElement;
  if (t === 'CLARO') r.setAttribute('data-theme', 'light');
  else if (t === 'ESCURO') r.setAttribute('data-theme', 'dark');
  else r.removeAttribute('data-theme');
  const c = catalogo();
  const rotTexto = c.tema?.[t] || t;
  const btn = $('btn-tema');
  if (btn) {
    const rot = btn.querySelector('.tema-rot');
    if (rot) rot.textContent = rotTexto;
    btn.dataset.tema = CICLO_TEMA.includes(t) ? t : 'SISTEMA'; // o CSS mostra o ícone da escolha (meio círculo, sol, lua)
    btn.title = c.temaTitulo.replace('{0}', rotTexto);
    btn.setAttribute('aria-label', c.temaAria.replace('{0}', rotTexto));
  }
}

function aplicarFonte(f) {
  document.documentElement.style.setProperty('--fs', String(ESCALA_FONTE[f] || 1));
  const btn = $('btn-fonte');
  if (btn) {
    btn.title = `${catalogo().fonteAria} (${Math.round((ESCALA_FONTE[f] || 1) * 100)}%)`;
    btn.setAttribute('aria-label', btn.title);
  }
}

// Detecta idioma inicial via ?lang= > strt:prefs.idioma > pt-BR
const langParam = new URLSearchParams(location.search).get('lang');
const langInicial = (langParam && IDIOMAS.includes(langParam)) ? langParam : (IDIOMAS.includes(prefsIniciais.idioma) ? prefsIniciais.idioma : 'pt-BR');
definirIdioma(langInicial);
$('sel-idioma').value = langInicial;

// Detecta aba via hash (#simulador, #tabelas, etc.)
const hashIni = location.hash.replace(/^#/, '');
if (ABAS_VALIDAS.includes(hashIni)) abaAtiva = hashIni;

aplicarTema(temaAtual);
aplicarFonte(fonteAtual);

function urlPortalIdioma(id) {
  return id === 'pt-BR' ? '/' : `/${id}/`;
}

function atualizarHistoricoUI() {
  const box = $('box-historico');
  if (!box) return;
  if (!historico.length) { box.hidden = true; return; }
  box.hidden = false;
  $('lbl-historico').textContent = catalogo().historico;
  $('btn-hist-limpar').textContent = catalogo().limparHist;
  $('txt-historico').textContent = historico[histIdx] || historico[0];
  $('btn-hist-ant').disabled = histIdx >= historico.length - 1;
  $('btn-hist-prox').disabled = histIdx <= 0;
}

function registrarHistorico(q) {
  const limpo = String(q || '').trim();
  if (limpo.length < 3 || contemDadoPessoal(limpo)) return; // CPF/CNPJ nunca fica gravado, nem no aparelho
  historico = [limpo, ...historico.filter((x) => x !== limpo)].slice(0, 20);
  histIdx = 0;
  salvarPrefs({ historico });
  atualizarHistoricoUI();
}

function ativarAba(novaAba) {
  if (!ABAS_VALIDAS.includes(novaAba)) return;
  abaAtiva = novaAba;
  document.querySelectorAll('.abas button').forEach((b) => {
    const on = b.dataset.aba === abaAtiva;
    b.classList.toggle('ativo', on);
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  document.querySelectorAll('.painel').forEach((p) => {
    const on = p.id === `painel-${abaAtiva}`;
    p.classList.toggle('ativo', on);
    p.hidden = !on;
  });
  if (location.hash !== `#${abaAtiva}`) {
    history.replaceState(null, '', `${location.pathname}${location.search}#${abaAtiva}`);
  }
}

async function carregarJson(rel) {
  const r = await fetch(`${BASE}/${rel}`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${rel}`);
  return r.json();
}

async function carregarPacote() {
  const [manifest, regras, fontes, csts, cClassTrib, anexos, ncmBeneficios, impostoSeletivoNcm, nbsServicos, novidades, textos] = await Promise.all([
    carregarJson('manifest.json'),
    carregarJson('regras.json'),
    carregarJson('fontes.json'),
    carregarJson('tabelas/csts.json'),
    carregarJson('tabelas/cclasstrib.json'),
    carregarJson('tabelas/anexos.json'),
    carregarJson('tabelas/ncm_beneficios.json'),
    carregarJson('tabelas/imposto_seletivo_ncm.json'),
    carregarJson('tabelas/nbs_servicos.json'),
    carregarJson('novidades.json'),
    carregarJson('textos/oficial/lote-001.json'),
  ]);
  const [diff, simplesNacional, dfe] = await Promise.all([
    carregarJson('diff.json').catch(() => null),
    carregarJson('tabelas/simples_nacional.json').catch(() => null),
    carregarJson('tabelas/dfe.json').catch(() => null),
  ]);
  Object.assign(dados, { simplesNacional, dfe, manifest, regras, fontes, diff, csts, cClassTrib, anexos, ncmBeneficios, impostoSeletivoNcm, nbsServicos, novidades, textos });
  atualizarMetaPacote();
}

function atualizarMetaPacote() {
  const m = dados.manifest;
  if (!m) return;
  const loc = idiomaAtual();
  const fmt = new Intl.NumberFormat(loc);
  $('meta-pacote').textContent = `${m.version} · RFB MIT ${m.baseRfb?.versao || ''} · ${fmt.format(m.contagens?.ncmBeneficios || 0)} NCM · ${fmt.format(m.contagens?.cClassTrib || 0)} cClassTrib · ${fmt.format(m.contagens?.csts || 0)} CST · ${fmt.format(m.contagens?.nbsServicos || 0)} NBS`;
}

function anunciarStatus(txt) {
  const el = $('status-carga');
  if (el) el.textContent = txt;
}

function htmlEstadoCarga() {
  return estadoCarga === 'erro' ? htmlErroCarga(catalogo(), erroCarga) : htmlCarregando();
}

function renderEstadoNaoPronto() {
  $('resultado-assistente').innerHTML = htmlEstadoCarga();
  renderTabelas();
  renderTransicao();
  renderNovidades();
}

let qInicialExecutada = false;

async function iniciarCarga(retry = false) {
  estadoCarga = 'carregando';
  erroCarga = null;
  renderEstadoNaoPronto();
  anunciarStatus(catalogo().carregando);
  try {
    await carregarPacote();
    estadoCarga = 'pronto';
    aplicarIdioma();
    anunciarStatus(catalogo().dadosCarregados);
    if (!retry && !qInicialExecutada) {
      qInicialExecutada = true;
      const qParam = new URLSearchParams(location.search).get('q')?.trim().slice(0, 200);
      if (qParam) {
        $('input-pergunta').value = qParam;
        perguntar(qParam);
      }
    }
    if (retry) $(`tab-${abaAtiva}`)?.focus();
  } catch (err) {
    estadoCarga = 'erro';
    erroCarga = err;
    renderEstadoNaoPronto();
    anunciarStatus(`${catalogo().erroCargaTitulo} ${catalogo().tentarNovamente}`);
    document.querySelector(`#painel-${abaAtiva} button[data-acao="recarregar"]`)?.focus();
  }
}

function limparBuscaTabela() {
  $('input-tabela').value = '';
  limiteTabela = 40;
  renderTabelas();
  $('input-tabela').focus();
}

function aplicarIdioma() {
  const c = catalogo();
  const id = idiomaAtual();
  document.documentElement.lang = id;
  document.title = `${c.titulo} — IBS, CBS & IS`;
  $('link-skip').textContent = c.pular;
  $('app-titulo').textContent = c.titulo;
  $('appbar-sub').textContent = c.appbarSub;
  $('hero-titulo').textContent = c.titulo;
  $('app-subtitulo').textContent = c.subtitulo;
  $('aviso-legal').textContent = c.aviso;
  $('txt-portal-topo').textContent = c.portalTopo;
  $('link-portal-topo').setAttribute('aria-label', c.portalAria);
  $('link-portal-topo').title = c.portalAria;
  $('link-portal-topo').href = urlPortalIdioma(id);
  $('sel-idioma').setAttribute('aria-label', c.idiomaAria);
  $('link-portal-rodape').textContent = c.portal;
  $('link-portal-rodape').href = urlPortalIdioma(id);
  $('link-privacidade').textContent = c.privacidade;
  $('link-github').textContent = c.codigoAberto;
  $('btn-instalar').setAttribute('aria-label', c.instalarApp);
  $('btn-instalar').title = c.instalarApp;
  $('input-pergunta').placeholder = c.placeholder;
  $('btn-buscar').textContent = c.perguntar;
  $('input-tabela').placeholder = c.buscaTabela;
  $('lbl-valor').textContent = c.sim.valor;
  $('lbl-ano').textContent = c.sim.ano;
  $('lbl-reducao').textContent = c.sim.reducao;
  $('lbl-regime').textContent = c.sim.regime;
  $('opt-regular').textContent = c.sim.regular;
  $('opt-simples').textContent = c.sim.simples;
  $('opt-simples-hibrido').textContent = c.sim.simplesHibrido;
  $('lbl-anexo').textContent = c.sim.anexo;
  $('sim-anexo').innerHTML = Object.entries(c.sim.anexos).map(([k, rot]) => `<option value="${k}"${k === ($('sim-anexo').value || 'I') ? ' selected' : ''}>${k} — ${esc(rot)}</option>`).join('');
  $('lbl-receita').textContent = c.sim.receita12m;
  $('lbl-cbs').textContent = c.sim.cbsRef;
  $('lbl-ibs').textContent = c.sim.ibsRef;
  $('lbl-is').textContent = c.sim.isPct;
  $('lbl-insumos').textContent = c.sim.insumosB2B;
  $('lbl-legado').textContent = c.sim.icmsLegado;
  $('lbl-cat-cashback').textContent = c.sim.catCashback;
  $('opt-cat-geral').textContent = c.sim.catGeral;
  $('opt-cat-gas').textContent = c.sim.catGas;
  $('opt-cat-energia').textContent = c.sim.catEnergia;
  $('lbl-cadunico').textContent = c.sim.cadUnico;
  $('btn-simular').textContent = c.sim.calcular;

  aplicarTema(temaAtual);
  aplicarFonte(fonteAtual);
  atualizarHistoricoUI();
  atualizarMetaPacote();

  $('abas').innerHTML = Object.entries(c.abas)
    .map(([k, rot]) => `<button type="button" id="tab-${k}" role="tab" aria-controls="painel-${k}" aria-selected="${k === abaAtiva}" tabindex="${k === abaAtiva ? 0 : -1}" data-aba="${k}" class="${k === abaAtiva ? 'ativo' : ''}">${esc(rot)}</button>`)
    .join('');

  const conts = dados.manifest?.contagens || {};
  const fmt = new Intl.NumberFormat(id);
  const subDefs = [
    ['ncm', c.subTabelas.ncm, conts.ncmBeneficios],
    ['cclasstrib', c.subTabelas.cclasstrib, conts.cClassTrib],
    ['cst', c.subTabelas.cst, conts.csts],
    ['anexos', c.subTabelas.anexos, conts.anexos],
    ['nbs', c.subTabelas.nbs, conts.nbsServicos],
    ['is', c.subTabelas.is, conts.impostoSeletivoNcm],
    ['favoritos', 'Favoritos', favoritos.length],
  ];
  $('sub-tabs-tabela').innerHTML = subDefs
    .map(([k, rot, n]) => `<button type="button" data-sub="${k}" aria-pressed="${k === subTabela}" class="chip ${k === subTabela ? 'ativo' : ''}">${esc(rot)}${n ? ` (${fmt.format(n)})` : ''}</button>`)
    .join('');

  const pBar = $('perfil-bar');
  if (pBar) {
    pBar.innerHTML = PERFIS.map((p) => `<button type="button" data-perfil="${p.id}" aria-pressed="${p.id === perfilAtual}" class="chip perfil-chip ${p.id === perfilAtual ? 'ativo' : ''}">${esc(c.perfis?.[p.id] || p.rotulo)}</button>`).join('');
  }
  const perfilObj = PERFIS.find((p) => p.id === perfilAtual);
  const sugs = (id === 'pt-BR' && perfilObj?.sugestoes) ? perfilObj.sugestoes : c.sugestoes;
  $('sugestoes').innerHTML = sugs.map((s) => `<button type="button" class="chip" data-q="${esc(s)}">${esc(s)}</button>`).join('');
  ativarAba(abaAtiva);
  renderTransicao();
  renderTabelas();
  renderSimulador();
  renderConversorECashback();
  renderNovidades();
  if (estadoCarga === 'pronto') {
    if (ultimaResposta) renderResposta(responderLocal(ultimaResposta.pergunta, dados, { idioma: id }));
    else $('resultado-assistente').innerHTML = ''; // tira o esqueleto de carregamento: ainda não há resposta
  } else {
    $('resultado-assistente').innerHTML = htmlEstadoCarga();
  }
}

function renderResposta(r) {
  ultimaResposta = r;
  const c = catalogo();
  const isRecusa = r.intent === 'RECUSA_FRAUDE';
  let secaoAnterior = '';
  const blocosHtml = (r.blocos || []).map((b) => {
    const secao = b.secao && b.secao !== secaoAnterior ? `<h3 class="resp-secao">${esc(c.secoes?.[b.secao] || b.secao)}</h3>` : '';
    secaoAnterior = b.secao || '';
    return secao + htmlBloco(b);
  }).join('');
  function htmlBloco(b) {
    if (b.tipo === 'aviso') return `<div class="bloco-aviso"><span>${esc(b.texto)}</span></div>`;
    if (b.tipo === 'texto') return `<p>${esc(b.texto)}</p>`;
    if (b.tipo === 'kv') {
      return `<div class="kv-bloco">${b.titulo ? `<strong>${esc(b.titulo)}</strong>` : ''}${b.itens.map((i) => `<div class="kv ${i.destaque ? 'destaque' : ''}"><span class="rot">${esc(i.rotulo)}</span><span class="val">${esc(i.valor)}</span></div>`).join('')}</div>`;
    }
    if (b.tipo === 'lista') {
      return `<div>${b.titulo ? `<strong>${esc(b.titulo)}</strong>` : ''}<ul class="lista-pontos">${b.itens.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
    }
    return '';
  }

  const relacionadasHtml = (r.relacionadas || []).length
    ? `<section class="relacionadas" aria-labelledby="relacionadas-titulo">
         <h3 id="relacionadas-titulo" class="resp-secao">${esc(c.relacionadasTitulo)}</h3>
         <div class="chips">${r.relacionadas.map((b) => `<button type="button" class="chip" data-q="${esc(b.q)}" data-rel="${esc(b.id)}">${esc(b.rotulo)}</button>`).join('')}</div>
       </section>`
    : '';
  const dataDados = r.dataDados ? new Date(r.dataDados) : null;
  const origemHtml = dataDados && !Number.isNaN(dataDados.getTime())
    ? `<p class="resp-origem">${esc(c.origemLocal.replace('{0}', new Intl.DateTimeFormat(idiomaAtual(), { dateStyle: 'medium', timeZone: 'UTC' }).format(dataDados)))}</p>`
    : '';

  const fontesHtml = (r.fontes || []).map((f) => (f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.nome)}</a>` : esc(f.nome))).join(' · ');
  const issueUrl = `https://github.com/franciscoaleixoIOT/SaibaTudo/issues/new?labels=reforma-tributaria&title=${encodeURIComponent(`[Reforma Tributária] Relato: ${r.titulo.slice(0, 70)}`)}`;
  // Consulta de código (NCM, NBS, CST, cClassTrib), simulação, anexo e busca de produto: a resposta é o registro da
  // tabela oficial ou a conta do simulador, que a IA da nuvem não recebe — sem "Explicar com IA" (a API recusa do mesmo
  // jeito) e com uma frase que diz por quê. Copiar e relatar continuam.
  const comIa = !motivoSemIa(r.pergunta, r.intent);
  const modosBar = comIa
    ? `<div class="ia-modos-bar" role="group" aria-label="${esc(c.iaModos.titulo)}">
         <span class="ia-modos-rot">${esc(c.iaModos.titulo)}</span>
         ${(['simples', 'detalhado', 'tecnico']).map((m) => `<button type="button" class="chip ${m === modoIaAtual ? 'ativo' : ''}" data-ia-modo="${m}" aria-pressed="${m === modoIaAtual}">${esc(c.iaModos[m])}</button>`).join('')}
       </div>`
    : '';
  const acoesIa = !isRecusa
    ? `<div class="resp-ia">
         <div class="resp-acoes-bar">
           ${comIa ? `<button type="button" id="btn-explicar-ia" class="btn btn-contorno peq">${esc(c.explicarIa)}</button>` : ''}
           <button type="button" id="btn-copiar" class="btn btn-contorno peq">${esc(c.copiar)}</button>
           <a class="btn btn-contorno peq" href="${issueUrl}" target="_blank" rel="noopener noreferrer">${esc(c.relatar)}</a>
         </div>
         ${modosBar}
         ${comIa ? `<p class="ia-consent">${esc(c.iaConsent)}${contemDadoPessoal(r.pergunta) ? ` ${esc(c.iaSemCpf)}` : ''}</p>
         <div id="area-ia"></div>` : `<p class="ia-consent" id="ia-sem-motivo">${esc(c.iaSemExata)}</p>`}
       </div>`
    : '';

  $('resultado-assistente').innerHTML = `
    <article class="resposta ${isRecusa ? 'recusa' : ''}">
      <div class="resp-topo"><div class="tags-linha"><span class="tag ${isRecusa ? 'tag-no' : 'tag-verde'}">${esc(ROTULO_INTENT[r.intent] || r.intent)}</span></div><button type="button" id="btn-fechar-resposta" class="btn-fechar" aria-label="${esc(c.fechar)}" title="${esc(c.fechar)}">×</button></div>
      <h2 id="resposta-titulo" tabindex="-1">${esc(r.titulo)}</h2>
      ${blocosHtml}
      ${relacionadasHtml}
      ${acoesIa}
      <div class="fontes-rodape"><strong>${esc(c.fontes)}:</strong> ${fontesHtml}</div>
      ${origemHtml}
    </article>`;

  $('btn-fechar-resposta')?.addEventListener('click', () => {
    ultimaResposta = null;
    $('resultado-assistente').innerHTML = '';
    $('input-pergunta').focus();
  });
  const btnCopiar = $('btn-copiar');
  btnCopiar?.addEventListener('click', async () => {
    const texto = `${r.resumoEstruturado}\n\n${c.fontes}: ${(r.fontes || []).map((f) => (f.url ? `${f.nome} (${f.url})` : f.nome)).join('; ')}\nhttps://saibatudo.net/reforma-tributaria/`;
    try {
      await navigator.clipboard.writeText(texto);
      btnCopiar.textContent = c.copiado;
      anunciarStatus(c.copiado);
      setTimeout(() => { btnCopiar.textContent = c.copiar; }, 2000);
    } catch { /* área de transferência indisponível: o texto continua na tela */ }
  });

  const btnIa = $('btn-explicar-ia');
  let iaJaGerada = false;
  let iaReqSeq = 0;
  const setControlesIaDisabled = (dis) => {
    if (btnIa) btnIa.disabled = dis;
    document.querySelectorAll('.ia-modos-bar button[data-ia-modo]').forEach((x) => { x.disabled = dis; });
  };
  const executarExplicacaoIa = async (modoEscolhido = modoIaAtual) => {
    if (!btnIa) return;
    const seq = ++iaReqSeq;
    modoIaAtual = modoEscolhido;
    document.querySelectorAll('.ia-modos-bar button[data-ia-modo]').forEach((b) => {
      const on = b.dataset.iaModo === modoIaAtual;
      b.classList.toggle('ativo', on);
      b.setAttribute('aria-pressed', String(on));
    });
    setControlesIaDisabled(true);
    btnIa.textContent = c.explicandoIa;
    const area = $('area-ia');
    try {
      const trechos = selecionarTrechosAsk(dados, r.pergunta, r);
      const trechoIds = trechos.map((t) => t.id);
      const trechosMapa = new Map((dados.textos || []).map((t) => [String(t.id), t]));
      for (const t of trechos) if (!trechosMapa.has(String(t.id))) trechosMapa.set(String(t.id), { id: t.id, titulo: t.id, textoPt: t.texto });
      const anterior = consultaAnterior && consultaAnterior.q !== r.pergunta ? consultaAnterior : undefined;
      const { ok, d } = await perguntarIa({ q: r.pergunta, trechoIds, idioma: idiomaAtual(), modo: modoIaAtual, perfil: perfilAtual, anterior, v: 1 }, {
        continuar: () => seq === iaReqSeq,
        aoEsperar: () => { if (seq === iaReqSeq) area.innerHTML = `<div class="bloco-aviso" role="status">${esc(c.iaAcordando)}</div>`; },
      });
      if (seq !== iaReqSeq) return;
      if (ok) {
        iaJaGerada = true;
        consultaAnterior = { q: semDadoPessoal(r.pergunta).slice(0, 200), trechoIds: trechoIds.slice(0, 3) };
        area.innerHTML = htmlRespostaIa(d, { rotModo: c.iaModos?.[d.modo || modoIaAtual], aviso: c.iaAviso, trechosMapa });
        ligarCitacoes(area, trechosMapa);
      } else {
        area.innerHTML = `<div class="bloco-aviso">${esc(c.iaIndisponivel)}</div>`;
      }
    } catch {
      if (seq === iaReqSeq) area.innerHTML = `<div class="bloco-aviso">${esc(c.iaIndisponivel)}</div>`;
    } finally {
      if (seq === iaReqSeq) {
        setControlesIaDisabled(false);
        btnIa.textContent = c.explicarIa;
      }
    }
  };
  if (btnIa) {
    btnIa.addEventListener('click', () => executarExplicacaoIa(modoIaAtual));
    document.querySelectorAll('.ia-modos-bar button[data-ia-modo]').forEach((b) => {
      b.addEventListener('click', () => {
        const novoModo = b.dataset.iaModo;
        modoIaAtual = novoModo;
        document.querySelectorAll('.ia-modos-bar button[data-ia-modo]').forEach((x) => {
          const on = x.dataset.iaModo === modoIaAtual;
          x.classList.toggle('ativo', on);
          x.setAttribute('aria-pressed', String(on));
        });
        if (iaJaGerada) executarExplicacaoIa(novoModo);
      });
    });
  }
}

/** Um só caminho para a caixa de pergunta, os chips de sugestão e os botões de temas relacionados. */
function perguntar(q, { foco = false } = {}) {
  const texto = String(q || '').trim();
  if (!texto) return;
  if (estadoCarga !== 'pronto') {
    anunciarStatus(estadoCarga === 'erro' ? catalogo().erroCargaTitulo : catalogo().carregando);
    return;
  }
  $('input-pergunta').value = texto;
  registrarHistorico(texto);
  renderResposta(responderLocal(texto, dados, { idioma: idiomaAtual() }));
  if (foco) {
    const titulo = $('resposta-titulo');
    titulo?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    titulo?.focus({ preventScroll: true });
  }
}

function renderTransicao() {
  if (estadoCarga !== 'pronto') {
    $('lista-transicao').innerHTML = htmlEstadoCarga();
    return;
  }
  const c = catalogo();
  const anoAtual = new Date().getUTCFullYear();
  const itens = dados.regras?.cronogramaTransicao || [];
  $('lista-transicao').innerHTML = itens.map((x) => `
    <article class="card">
      <div class="tags-linha">
        <span class="tag ${x.ano === anoAtual ? 'tag-verde' : 'tag-neutro'}">${x.ano}${x.ano === anoAtual ? ` · ${esc(c.atual)}` : ''}</span>
        <span class="tag tag-ouro">${esc(x.fase)}</span>
      </div>
      <p>${esc(x.resumo)}</p>
    </article>`).join('');
}

const RED_ZERO = { cbs: 0, ibs: 0 };
const rotReducao = (r) => (r.cbs === r.ibs ? `${r.cbs}% red.` : `CBS ${r.cbs}% / IBS ${r.ibs}% red.`);

/** Redução do serviço pela mesma regra do assistente; tratamento que só vale para certas vendas fica na regra geral. */
function reducaoDoServico(servico) {
  const t = tratamentoDoServico([servico], dados.cClassTrib, dados.nbsServicos);
  return t && !t.condicional ? reducaoCbsIbs(t.reducao) : RED_ZERO;
}

/** Favorito guarda só o código: a redução vem da tabela de hoje (os salvos antes traziam 40% como 30% e 70% como 60%). */
function reducaoDoFavorito(f) {
  const [tipo, cod, cClass] = String(f.chave).split(' ');
  const achado = tipo === 'NCM' ? dados.ncmBeneficios.find((b) => b.ncm === cod && `(${b.cClassTrib})` === cClass)
    : tipo === 'cClassTrib' ? dados.cClassTrib.find((x) => x.codigo === cod) : null;
  if (achado) return reducaoCbsIbs(achado.reducao);
  const servico = tipo === 'NBS' && dados.nbsServicos.find((n) => n.nbs === cod);
  return servico ? reducaoDoServico(servico) : { cbs: Number(f.redPct) || 0, ibs: Number(f.redPct) || 0 };
}

function toggleFavorito(chave, titulo, redPct) {
  const idx = favoritos.findIndex((f) => f.chave === chave);
  if (idx >= 0) favoritos.splice(idx, 1);
  else favoritos.unshift({ chave, titulo: titulo.slice(0, 140), redPct: Number(redPct) || 0 });
  favoritos = favoritos.slice(0, 80);
  salvarPrefs({ favoritos });
  const btnFav = document.querySelector('#sub-tabs-tabela button[data-sub="favoritos"]');
  if (btnFav) btnFav.textContent = favoritos.length ? `Favoritos (${favoritos.length})` : 'Favoritos';
  renderTabelas();
}

function simularComCodigo(red, chave = '', titulo = '') {
  const sel = $('sim-reducao');
  if (![...sel.options].some((o) => o.value === String(red.cbs))) sel.add(new Option(`${red.cbs}%`, String(red.cbs))); // redução nova na tabela oficial
  sel.value = String(red.cbs);
  itemSimuladoCtx = chave ? { chave, titulo, ...red } : null;
  ativarAba('simulador');
  renderSimulador();
  $('painel-simulador').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderTabelas() {
  if (estadoCarga !== 'pronto') {
    $('lista-tabelas').innerHTML = htmlEstadoCarga();
    return;
  }
  const c = catalogo();
  const q = normalizar($('input-tabela').value);
  let total = 0;
  let cards = '';
  const favSet = new Set(favoritos.map((f) => f.chave));
  const btnAcoes = (chave, titulo, red) => {
    const on = favSet.has(chave);
    return `<div class="card-acoes">
      <button type="button" class="btn btn-contorno peq" data-sim-red="${red.cbs}" data-sim-red-ibs="${red.ibs}" data-sim-key="${esc(chave)}" data-sim-title="${esc(titulo)}">Simular (${rotReducao(red)})</button>
      <button type="button" class="btn btn-contorno peq ${on ? 'ativo-fav' : ''}" data-fav-key="${esc(chave)}" data-fav-title="${esc(titulo)}" data-fav-red="${red.cbs}" aria-pressed="${on}">${on ? 'Salvo' : 'Favoritar'}</button>
    </div>`;
  };

  if (subTabela === 'ncm') {
    const lista = dados.ncmBeneficios.filter((b) => !q || normalizar(`${b.ncm} ${b.grupo || ''} ${b.descricao} ${b.tratamento} ${b.cClassTrib} anexo ${b.anexo || ''}`).includes(q));
    total = lista.length;
    cards = lista.slice(0, limiteTabela).map((b) => {
      const reds = Object.entries(b.reducao || {}).map(([k, v]) => `${k}: -${v}%`).join(' | ');
      const excHtml = b.excecoes?.length
        ? `<p class="alerta-exc"><strong>Exceções RFB (não se aplica a):</strong> ${esc(b.excecoes.slice(0, 8).join(', '))}${b.excecoes.length > 8 ? ` (+${b.excecoes.length - 8})` : ''}</p>`
        : '';
      return `<article class="card"><div class="tags-linha"><span class="tag tag-neutro">NCM ${esc(b.ncm)}</span><span class="tag tag-verde">cClassTrib ${esc(b.cClassTrib)}</span>${b.anexo ? `<span class="tag tag-ouro">Anexo ${esc(b.anexo)}</span>` : ''}${b.excecoes?.length ? `<span class="tag tag-no">${b.excecoes.length} exceção(ões)</span>` : ''}</div><h3>${esc(nomeNcm(b) || b.tratamento)}</h3><p>${esc(b.tratamento)}${reds ? ` — <strong>${esc(reds)}</strong>` : ''}</p>${excHtml}${btnAcoes(`NCM ${b.ncm} (${b.cClassTrib})`, b.descricao || b.tratamento, reducaoCbsIbs(b.reducao))}</article>`;
    }).join('');
  } else if (subTabela === 'cclasstrib') {
    const lista = dados.cClassTrib.filter((x) => !q || normalizar(`${x.codigo} ${x.cst} ${x.descricao}`).includes(q));
    total = lista.length;
    cards = lista.slice(0, limiteTabela).map((x) => {
      const reds = Object.entries(x.reducao || {}).map(([k, v]) => `${k}: -${v}%`).join(' | ');
      return `<article class="card"><div class="tags-linha"><span class="tag tag-neutro">cClassTrib ${esc(x.codigo)}</span><span class="tag tag-neutro">CST ${esc(x.cst)}</span>${reds ? `<span class="tag tag-verde">${esc(reds)}</span>` : ''}</div><h3>${esc(x.descricao)}</h3><p class="mudo">${esc(x.memoriaCalculo || '')}</p>${btnAcoes(`cClassTrib ${x.codigo}`, x.descricao, reducaoCbsIbs(x.reducao))}</article>`;
    }).join('');
  } else if (subTabela === 'cst') {
    const lista = dados.csts.filter((x) => !q || normalizar(`${x.codigo} ${x.descricao}`).includes(q));
    total = lista.length;
    cards = lista.slice(0, limiteTabela).map((x) => `<article class="card"><div class="tags-linha"><span class="tag tag-verde">CST ${esc(x.codigo)}</span></div><h3>${esc(x.descricao)}</h3></article>`).join('');
  } else if (subTabela === 'anexos') {
    const lista = dados.anexos.filter((a) => !q || normalizar(`anexo ${a.numero} ${a.descricao} ${a.itens.map((i) => i.texto).join(' ')}`).includes(q));
    total = lista.length;
    cards = lista.map((a) => `<article class="card"><div class="tags-linha"><span class="tag tag-ouro">Anexo ${esc(a.numero)}</span><span class="tag tag-neutro">${a.itens.length} ${esc(c.itensOficiais)}</span></div><h3>${esc(a.descricao)}</h3><ul class="lista-pontos">${a.itens.slice(0, 20).map((i) => `<li>${esc(i.item)}. ${esc(i.texto)}</li>`).join('')}</ul></article>`).join('');
  } else if (subTabela === 'nbs') {
    const lista = dados.nbsServicos.filter((n) => !q || normalizar(`${n.nbs} ${n.descricao} ${n.lc116 || ''}`).includes(q));
    total = lista.length;
    cards = lista.slice(0, limiteTabela).map((n) => {
      return `<article class="card"><div class="tags-linha"><span class="tag tag-neutro">NBS ${esc(n.nbs)}</span>${n.lc116 ? `<span class="tag tag-verde">LC 116: ${esc(n.lc116)}</span>` : ''}</div><h3>${esc(n.descricao)}</h3>${btnAcoes(`NBS ${n.nbs}`, n.descricao, reducaoDoServico(n))}</article>`;
    }).join('');
  } else if (subTabela === 'favoritos') {
    const lista = favoritos.filter((f) => !q || normalizar(`${f.chave} ${f.titulo}`).includes(q));
    total = lista.length;
    cards = lista.length
      ? lista.map((f) => `<article class="card"><div class="tags-linha"><span class="tag tag-ouro">${esc(f.chave)}</span></div><h3>${esc(f.titulo)}</h3>${btnAcoes(f.chave, f.titulo, reducaoDoFavorito(f))}</article>`).join('')
      : `<article class="card"><p class="mudo">Nenhum código favoritado ainda. Use "Favoritar" nos cartões de NCM, cClassTrib ou NBS para salvar localmente no seu aparelho.</p></article>`;
  } else {
    const lista = dados.impostoSeletivoNcm.filter((x) => !q || normalizar(`${x.ncm} ${x.grupo || ''} ${x.descricao}`).includes(q));
    total = lista.length;
    cards = lista.slice(0, limiteTabela).map((x) => `<article class="card"><div class="tags-linha"><span class="tag tag-ouro">NCM ${esc(x.ncm)}</span></div><h3>${esc(nomeNcm(x) || 'IS NCM')}</h3><p class="mudo">cClassTrib: ${esc(x.cClassTrib || '—')}</p></article>`).join('');
  }

  if (!total && q) {
    $('lista-tabelas').innerHTML = htmlBuscaVazia(c);
    return;
  }

  const temMais = subTabela !== 'anexos' && subTabela !== 'favoritos' && total > limiteTabela;
  $('lista-tabelas').innerHTML = `
    <p class="contagem-tabela">${new Intl.NumberFormat(idiomaAtual()).format(total)} ${esc(c.registros)}</p>
    ${cards}
    ${temMais ? `<div class="paginacao-box"><button type="button" id="btn-mais-tabelas" class="btn btn-contorno peq">${esc(c.mostrarMais)}</button></div>` : ''}`;
  $('btn-mais-tabelas')?.addEventListener('click', () => { limiteTabela += 40; renderTabelas(); });
}

let cbsEditada = false; // sem edição, a CBS de referência acompanha o ano (10,5% em 2027, fixada pelo Senado; estimativa nos demais)

function renderSimulador() {
  const c = catalogo();
  const id = idiomaAtual();
  const noSimples = $('sim-regime').value !== 'regular';
  $('campo-anexo').hidden = !noSimples;
  $('campo-receita').hidden = !noSimples;
  if (!cbsEditada) $('sim-cbs').value = String(cbsReferenciaDoAno($('sim-ano').value));
  if (itemSimuladoCtx && $('sim-reducao').value !== String(itemSimuladoCtx.cbs)) itemSimuladoCtx = null; // trocou a redução à mão: a conta não é mais a do item
  const params = {
    valor: $('sim-valor').value,
    ano: $('sim-ano').value,
    reducaoPct: $('sim-reducao').value,
    ...(itemSimuladoCtx && itemSimuladoCtx.ibs !== itemSimuladoCtx.cbs ? { reducaoIbsPct: itemSimuladoCtx.ibs } : {}),
    regime: $('sim-regime').value,
    cbsRefPct: cbsEditada ? $('sim-cbs').value : '',
    ibsRefPct: $('sim-ibs').value,
    isPct: $('sim-is').value,
    percentualInsumosB2B: $('sim-insumos').value,
    aliquotaIcmsIssLegadoPct: $('sim-legado').value,
    cadUnico: $('sim-cadunico').checked,
    categoriaCashback: $('sim-cat-cashback').value,
    ...(noSimples ? { anexoSimples: $('sim-anexo').value, receita12m: $('sim-receita').value } : {}),
  };
  const s = simularOperacao(params);
  const serie = compararTransicao(params);
  const regimes = compararRegimes(params);
  const passos = memoriaCalculo(s);
  const equivDentro = porForaParaPorDentro(s.aliquotaIbsCbsEfetiva);
  const rotRegime = { simples: c.sim.simples, simples_hibrido: c.sim.simplesHibrido, regular: c.sim.regular };
  const ctxBanner = itemSimuladoCtx
    ? `<div class="sim-item-ctx"><span><strong>${esc(c.sim.itemSelecionado)}:</strong> ${esc(itemSimuladoCtx.chave)} — ${esc(itemSimuladoCtx.titulo)} (${rotReducao(itemSimuladoCtx)})</span><button type="button" id="btn-limpar-sim-item" class="btn btn-contorno peq">${esc(c.sim.limparItem)}</button></div>`
    : '';
  const memoriaHtml = passos.length
    ? `<details class="sim-memoria"><summary>${esc(c.sim.memoriaTitulo)}</summary><ol>${passos.map((p) => `<li><strong>${esc(p.baseLegal)}:</strong> ${esc(p.formula)}</li>`).join('')}</ol></details>`
    : '';

  $('resultado-simulador').innerHTML = `
    <article class="res-calc">
      ${ctxBanner}
      <h3>${esc(c.sim.resTitulo)} (${s.ano})</h3>
      <div class="kv-bloco">
        <div class="kv"><span class="rot">${esc(c.sim.base)}</span><span class="val">${fmtMoeda(s.base, id)}</span></div>
        ${s.valorIS > 0 ? `<div class="kv"><span class="rot">IS (${fmtPct(s.isAliq, id)})</span><span class="val">${fmtMoeda(s.valorIS, id)}</span></div>` : ''}
        <div class="kv"><span class="rot">CBS (${fmtPct(s.cbsAliqEfetiva, id)})</span><span class="val">${fmtMoeda(s.valorCBS, id)}</span></div>
        <div class="kv"><span class="rot">IBS (${fmtPct(s.ibsAliqEfetiva, id)}${s.ibsNoDas ? '' : ` · UF ${fmtPct(s.ibsUfAliqEfetiva, id)} + Mun ${fmtPct(s.ibsMunAliqEfetiva, id)}`})</span><span class="val">${fmtMoeda(s.valorIBS, id)}</span></div>
        ${s.das ? `<div class="kv"><span class="rot">${esc(s.regime === 'simples' || s.ano === 2026 ? c.sim.das : c.sim.dasRestante)} (${esc(c.sim.anexo.replace(/ .*/, ''))} ${s.das.anexo} · ${s.das.faixa}ª · ${fmtPct(s.das.efetivaPct, id)})</span><span class="val">${fmtMoeda(s.regime === 'simples' ? s.das.total : s.das.restante, id)}</span></div>` : ''}
        ${s.valorLegadoRemanescente > 0 ? `<div class="kv"><span class="rot">${esc(c.sim.legado)}</span><span class="val">${fmtMoeda(s.valorLegadoRemanescente, id)}</span></div>` : ''}
        ${s.creditoInsumosB2B > 0 ? `<div class="kv"><span class="rot">${esc(c.sim.creditoB2B)}</span><span class="val">-${fmtMoeda(s.creditoInsumosB2B, id)}</span></div>` : ''}
        <div class="kv destaque"><span class="rot">${esc(c.sim.totalBruto)} (${fmtPct(s.aliquotaTotalEfetiva, id)})</span><span class="val">${fmtMoeda(s.totalTributos, id)}</span></div>
        ${s.creditoInsumosB2B > 0 ? `<div class="kv destaque"><span class="rot">${esc(c.sim.totalLiquido)}</span><span class="val">${fmtMoeda(s.totalTributosLiquido, id)}</span></div>` : ''}
        <div class="kv destaque"><span class="rot">${esc(c.sim.totalOp)}</span><span class="val">${fmtMoeda(s.totalComTributos, id)}</span></div>
        <div class="kv"><span class="rot">${esc(c.sim.equivDentro)}</span><span class="val">${fmtPct(equivDentro, id)}</span></div>
        ${s.cashbackTotal > 0 ? `<div class="kv destaque"><span class="rot">${esc(c.sim.cashback)} (CBS ${fmtMoeda(s.cashbackCBS, id)} + IBS ${fmtMoeda(s.cashbackIBS, id)})</span><span class="val">-${fmtMoeda(s.cashbackTotal, id)}</span></div>` : ''}
      </div>
      ${memoriaHtml}
      <div class="resp-ia">
        <div class="resp-acoes-bar">
          <button type="button" id="btn-sim-ia" class="btn btn-contorno peq">${esc(c.sim.explicarSimIa)}</button>
        </div>
        <div class="ia-modos-bar" id="sim-ia-modos" role="group" aria-label="${esc(c.iaModos.titulo)}">
          <span class="ia-modos-rot">${esc(c.iaModos.titulo)}</span>
          ${(['simples', 'detalhado', 'tecnico']).map((m) => `<button type="button" class="chip ${m === modoIaAtual ? 'ativo' : ''}" data-sim-ia-modo="${m}" aria-pressed="${m === modoIaAtual}">${esc(c.iaModos[m])}</button>`).join('')}
        </div>
        <div id="area-sim-ia"></div>
      </div>
      <p class="sim-nota">${esc(s.notaAno)}</p>
      <p class="sim-nota">${esc(s.notaRegime)}</p>
      <div class="tabela-rolagem">
        <table class="comparativo-tabela">
          <caption>${esc(c.sim.compRegimesTitulo)}</caption>
          <thead><tr><th>${esc(c.sim.colRegime)}</th><th>${esc(c.sim.colBruto)}</th><th>${esc(c.sim.colCreditoB2B)}</th><th>${esc(c.sim.colLiquido)}</th><th>${esc(c.sim.colCreditoComprador)}</th></tr></thead>
          <tbody>
            ${regimes.map((x) => `<tr class="${x.regime === s.regime ? 'linha-ativa' : ''}"><td>${esc(rotRegime[x.regime] || x.regime)}</td><td>${fmtMoeda(x.totalTributos, id)}</td><td>${fmtMoeda(x.creditoInsumosB2B, id)}</td><td><strong>${fmtMoeda(x.totalTributosLiquido, id)}</strong></td><td>${fmtMoeda(x.creditoTransferidoComprador, id)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
      <p class="sim-nota">${esc(c.sim.notaComparacao)}</p>
      <div class="tabela-rolagem">
        <table class="comparativo-tabela">
          <caption>${esc(c.sim.compTitulo)}</caption>
          <thead><tr><th>Ano</th><th>CBS</th><th>IBS</th><th>IS / Legado</th><th>Total</th></tr></thead>
          <tbody>
            ${serie.map((x) => `<tr><td>${x.ano}</td><td>${fmtMoeda(x.valorCBS, id)}</td><td>${fmtMoeda(x.valorIBS, id)}</td><td>${fmtMoeda(x.valorIS + x.valorLegadoRemanescente, id)}</td><td><strong>${fmtMoeda(x.totalTributosLiquido, id)}</strong></td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </article>`;
  $('btn-limpar-sim-item')?.addEventListener('click', () => { itemSimuladoCtx = null; renderSimulador(); });
  const btnSimIa = $('btn-sim-ia');
  let simIaReq = 0;
  let simIaGerada = false;
  const rodarSimIa = async (modoEscolhido = modoIaAtual) => {
    if (!btnSimIa) return;
    const seq = ++simIaReq;
    modoIaAtual = modoEscolhido;
    document.querySelectorAll('#sim-ia-modos button[data-sim-ia-modo]').forEach((b) => {
      const on = b.dataset.simIaModo === modoIaAtual;
      b.classList.toggle('ativo', on);
      b.setAttribute('aria-pressed', String(on));
      b.disabled = true;
    });
    btnSimIa.disabled = true;
    btnSimIa.textContent = c.explicandoIa;
    const area = $('area-sim-ia');
    try {
      const qSim = `Explique esta simulação de ${fmtMoeda(s.base, id)} em ${s.ano} (${rotRegime[s.regime] || s.regime})`;
      const { ok, d } = await perguntarIa({ v: 1, tipo: 'simulacao', q: qSim, simulacao: params, idioma: id, modo: modoIaAtual, perfil: perfilAtual }, {
        continuar: () => seq === simIaReq,
        aoEsperar: () => { if (seq === simIaReq) area.innerHTML = `<div class="bloco-aviso" role="status">${esc(c.iaAcordando)}</div>`; },
      });
      if (seq !== simIaReq) return;
      if (ok) {
        simIaGerada = true;
        const mapa = new Map([['calculo-simulador-oficial', { id: 'calculo-simulador-oficial', titulo: c.sim.resTitulo, textoPt: `${s.notaAno} ${s.notaRegime}` }]]);
        area.innerHTML = htmlRespostaIa(d, { rotModo: c.iaModos?.[d.modo || modoIaAtual], aviso: c.iaAviso, trechosMapa: mapa });
        ligarCitacoes(area, mapa);
      } else {
        area.innerHTML = `<div class="bloco-aviso">${esc(c.iaIndisponivel)}</div>`;
      }
    } catch {
      if (seq === simIaReq) area.innerHTML = `<div class="bloco-aviso">${esc(c.iaIndisponivel)}</div>`;
    } finally {
      if (seq === simIaReq) {
        btnSimIa.disabled = false;
        btnSimIa.textContent = c.sim.explicarSimIa;
        document.querySelectorAll('#sim-ia-modos button[data-sim-ia-modo]').forEach((b) => { b.disabled = false; });
      }
    }
  };
  btnSimIa?.addEventListener('click', () => rodarSimIa(modoIaAtual));
  document.querySelectorAll('#sim-ia-modos button[data-sim-ia-modo]').forEach((b) => {
    b.addEventListener('click', () => {
      modoIaAtual = b.dataset.simIaModo;
      document.querySelectorAll('#sim-ia-modos button[data-sim-ia-modo]').forEach((x) => {
        const on = x.dataset.simIaModo === modoIaAtual;
        x.classList.toggle('ativo', on);
        x.setAttribute('aria-pressed', String(on));
      });
      if (simIaGerada) rodarSimIa(modoIaAtual);
    });
  });
}

function renderConversorECashback() {
  const id = idiomaAtual();
  const pct = Number($('conv-pct')?.value || 0);
  const resConv = $('conv-res');
  if (resConv) {
    resConv.innerHTML = `<strong>${fmtPct(pct, id)} por dentro</strong> = ${fmtPct(porDentroParaPorFora(pct), id)} por fora · <strong>${fmtPct(pct, id)} por fora</strong> = ${fmtPct(porForaParaPorDentro(pct), id)} por dentro`;
  }
  const renda = Math.max(0, Number($('cb-renda')?.value || 0));
  const pessoas = Math.max(1, Number($('cb-pessoas')?.value || 1));
  const perCapita = renda / pessoas;
  const { ano, salario, limite, desatualizado } = limiteCashback();
  const elegivel = perCapita <= limite;
  const elCb = $('cb-eleg');
  if (elCb) {
    elCb.innerHTML = `Renda per capita: <strong>${fmtMoeda(perCapita, id)}</strong> — ${elegivel
      ? '<span class="tag tag-verde">Potencialmente elegível (≤ ½ SM, CadÚnico ativo; CBS 2027+, IBS 2029+)</span>'
      : '<span class="tag tag-neutro">Acima de ½ SM por pessoa (regra geral LC 214 art. 113)</span>'}<br><small>Limite: ${fmtMoeda(limite, id)} por pessoa, metade do salário mínimo de ${ano} (${fmtMoeda(salario, id)}).${desatualizado ? ' O salário mínimo deste ano ainda não está no app: confira o valor atual.' : ''}</small>`;
  }
}

function renderNovidades() {
  if (estadoCarga !== 'pronto') {
    $('lista-novidades').innerHTML = htmlEstadoCarga();
    return;
  }
  const c = catalogo();
  const marcos = dados.regras?.marcosLegais || [];
  const nts = dados.regras?.notasTecnicasDfe || [];
  const ests = dados.regras?.aliquotaReferenciaEstimada?.estimativasOficiais || [];
  const legis = dados.novidades?.itens || [];
  const fontes = dados.fontes?.fontes || [];
  const diff = dados.diff;
  const m = dados.manifest;

  const diffCard = diff
    ? `<article class="card">
        <h2>O que mudou nesta versão (Sobre os dados)</h2>
        <p class="mudo">Pacote <strong>${esc(m?.version || '')}</strong> · Assinado ECDSA P-256 · Base RFB: <strong>${esc(diff.ultimaMigracaoAtual || '')}</strong> (${esc(m?.baseRfb?.versao || '')}) · ${m?.contagens?.ncmComExcecoes || 0} NCMs com exceções oficiais · ${m?.contagens?.estadosIbge || 27} UFs IBGE.</p>
        ${Object.keys(diff.alteracoesContagens || {}).length
          ? `<ul class="lista-pontos">${Object.entries(diff.alteracoesContagens).map(([k, v]) => `<li>${esc(k)}: <strong>${v > 0 ? `+${v}` : v}</strong></li>`).join('')}</ul>`
          : `<p class="mudo">Sem alteração de contagens frente à publicação imediatamente anterior.</p>`}
        ${ests.length ? `<ul class="lista-pontos">${ests.map((e) => `<li><strong>${esc(e.orgao)} (${e.competencia}):</strong> ${esc(e.tributo)} ${e.valorPct}% — <a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">ver fonte</a></li>`).join('')}</ul>` : ''}
      </article>`
    : '';

  $('lista-novidades').innerHTML = `
    ${diffCard}
    <article class="card">
      <h2>${esc(c.normasTitulos.marcos)}</h2>
      <ul class="lista-pontos">${marcos.map((mk) => `<li><strong><a href="${esc(mk.url)}" target="_blank" rel="noopener noreferrer">${esc(mk.titulo)}</a></strong> (${esc(mk.data)}): ${esc(mk.resumo)}</li>`).join('')}</ul>
    </article>
    <article class="card">
      <h2>${esc(c.normasTitulos.nts)}</h2>
      <ul class="lista-pontos">${nts.map((n) => `<li><strong><a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.codigo)} (${esc(n.documento)})</a></strong>${n.atoAprovacao ? ` · <em>${esc(n.atoAprovacao)}</em>` : ''}: ${esc(n.tema)}</li>`).join('')}</ul>
    </article>
    <article class="card">
      <h2>${esc(c.normasTitulos.legis)}</h2>
      <ul class="lista-pontos">${legis.map((i) => `<li><span class="tag tag-neutro">${esc(i.orgao)}</span> <a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer"><strong>${esc(i.identificacao)}</strong></a>: ${esc(i.resumo)}</li>`).join('')}</ul>
    </article>
    <article class="card">
      <h2>${esc(c.normasTitulos.fontes)}</h2>
      <ul class="lista-pontos">${fontes.map((f) => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer"><strong>${esc(f.nome)}</strong></a> — ${esc(f.licenca)} (${esc(f.acessadoEm)})</li>`).join('')}</ul>
    </article>`;
}

function ligarEventos() {
  $('sel-idioma').addEventListener('change', (e) => {
    const novo = definirIdioma(e.target.value);
    salvarPrefs({ idioma: novo });
    const u = new URL(location.href);
    if (novo === 'pt-BR') u.searchParams.delete('lang');
    else u.searchParams.set('lang', novo);
    history.replaceState(null, '', u.toString());
    aplicarIdioma();
  });

  $('btn-tema')?.addEventListener('click', () => {
    temaAtual = CICLO_TEMA[(CICLO_TEMA.indexOf(temaAtual) + 1) % CICLO_TEMA.length];
    salvarPrefs({ tema: temaAtual });
    aplicarTema(temaAtual);
  });
  // tema trocado em outra aba (ou na página principal, ao voltar pelo navegador): o botão acompanha
  const relerTema = () => {
    const t = lerSite().tema;
    if (!CICLO_TEMA.includes(t) || t === temaAtual) return;
    temaAtual = t;
    aplicarTema(temaAtual);
  };
  window.addEventListener('storage', (e) => { if (e.key === CHAVE_PREFS_FALLBACK) relerTema(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) relerTema(); });

  $('btn-fonte')?.addEventListener('click', () => {
    fonteAtual = CICLO_FONTE[(CICLO_FONTE.indexOf(fonteAtual) + 1) % CICLO_FONTE.length];
    salvarPrefs({ tamanhoFonte: fonteAtual });
    aplicarFonte(fonteAtual);
  });

  $('abas').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-aba]');
    if (btn) ativarAba(btn.dataset.aba);
  });

  $('abas').addEventListener('keydown', (e) => {
    const botoes = [...document.querySelectorAll('.abas button[data-aba]')];
    const i = botoes.indexOf(document.activeElement);
    if (i < 0) return;
    let prox = i;
    if (e.key === 'ArrowRight') prox = (i + 1) % botoes.length;
    else if (e.key === 'ArrowLeft') prox = (i - 1 + botoes.length) % botoes.length;
    else if (e.key === 'Home') prox = 0;
    else if (e.key === 'End') prox = botoes.length - 1;
    else return;
    e.preventDefault();
    botoes[prox].focus();
    ativarAba(botoes[prox].dataset.aba);
  });

  $('form-busca').addEventListener('submit', (e) => {
    e.preventDefault();
    perguntar($('input-pergunta').value);
  });

  // Botões "Você também pode perguntar": clicar pergunta de novo, com o texto do botão
  $('resultado-assistente').addEventListener('click', (e) => {
    const chip = e.target.closest('.relacionadas button[data-q]');
    if (chip) perguntar(chip.dataset.q, { foco: true });
  });

  $('btn-hist-ant')?.addEventListener('click', () => {
    if (histIdx < historico.length - 1) { histIdx++; $('input-pergunta').value = historico[histIdx]; atualizarHistoricoUI(); }
  });
  $('btn-hist-prox')?.addEventListener('click', () => {
    if (histIdx > 0) { histIdx--; $('input-pergunta').value = historico[histIdx]; atualizarHistoricoUI(); }
  });
  $('btn-hist-limpar')?.addEventListener('click', () => {
    historico = []; histIdx = -1; salvarPrefs({ historico: [] }); atualizarHistoricoUI();
  });

  $('sugestoes').addEventListener('click', (e) => {
    const chip = e.target.closest('button[data-q]');
    if (chip) perguntar(chip.dataset.q);
  });

  $('conteudo').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-acao]');
    if (!btn) return;
    if (btn.dataset.acao === 'recarregar') iniciarCarga(true);
    else if (btn.dataset.acao === 'limpar-busca') limparBuscaTabela();
  });

  $('input-tabela').addEventListener('input', () => { limiteTabela = 40; renderTabelas(); });
  $('sub-tabs-tabela').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-sub]');
    if (!btn) return;
    subTabela = btn.dataset.sub;
    limiteTabela = 40;
    document.querySelectorAll('#sub-tabs-tabela button').forEach((b) => {
      const on = b.dataset.sub === subTabela;
      b.classList.toggle('ativo', on);
      b.setAttribute('aria-pressed', String(on));
    });
    renderTabelas();
  });

  $('form-simulador').addEventListener('submit', (e) => { e.preventDefault(); renderSimulador(); });
  $('form-simulador').addEventListener('change', renderSimulador);

  $('perfil-bar')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-perfil]');
    if (!btn) return;
    perfilAtual = btn.dataset.perfil;
    salvarPrefs({ perfil: perfilAtual });
    const p = PERFIS.find((x) => x.id === perfilAtual);
    if (p) {
      $('sim-regime').value = p.regime;
      $('sim-cadunico').checked = Boolean(p.cadUnico);
      if (p.modoPadrao) modoIaAtual = p.modoPadrao;
    }
    aplicarIdioma();
  });

  $('lista-tabelas')?.addEventListener('click', (e) => {
    const btnSim = e.target.closest('button[data-sim-red]');
    if (btnSim) { simularComCodigo({ cbs: Number(btnSim.dataset.simRed), ibs: Number(btnSim.dataset.simRedIbs) }, btnSim.dataset.simKey || '', btnSim.dataset.simTitle || ''); return; }
    const btnFav = e.target.closest('button[data-fav-key]');
    if (btnFav) { toggleFavorito(btnFav.dataset.favKey, btnFav.dataset.favTitle, btnFav.dataset.favRed); }
  });

  $('sim-cbs').addEventListener('input', () => { cbsEditada = true; });
  $('btn-preset-senado')?.addEventListener('click', () => {
    $('sim-ano').value = '2027';
    cbsEditada = false;
    renderSimulador();
  });
  $('btn-preset-trava')?.addEventListener('click', () => {
    $('sim-ano').value = '2033';
    cbsEditada = false;
    $('sim-ibs').value = '17.7';
    renderSimulador();
  });
  $('conv-pct')?.addEventListener('input', renderConversorECashback);
  $('cb-renda')?.addEventListener('input', renderConversorECashback);
  $('cb-pessoas')?.addEventListener('input', renderConversorECashback);
}

ligarEventos();
aplicarIdioma();

let eventoInstalar = null;
const btnInstalar = $('btn-instalar');
const jaInstalado = () => window.matchMedia?.('(display-mode: standalone)')?.matches === true || window.navigator?.standalone === true;
if (btnInstalar && !jaInstalado()) btnInstalar.hidden = false;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); eventoInstalar = e; if (btnInstalar && !jaInstalado()) btnInstalar.hidden = false; });
window.addEventListener('appinstalled', () => { eventoInstalar = null; if (btnInstalar) btnInstalar.hidden = true; });
btnInstalar?.addEventListener('click', async () => {
  if (eventoInstalar) {
    const e = eventoInstalar;
    eventoInstalar = null;
    await e.prompt();
    return;
  }
  const c = catalogo();
  const msg = c.instalarAjuda || c.instalarApp;
  const alvo = $('aviso-legal');
  if (alvo) {
    alvo.textContent = msg;
    alvo.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  } else if (typeof alert === 'function') {
    alert(msg);
  }
});
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname))) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/reforma-tributaria/sw.js', { scope: '/reforma-tributaria/' }).catch(() => {});
  });
}

iniciarCarga();
