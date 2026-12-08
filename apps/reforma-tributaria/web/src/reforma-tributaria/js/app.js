// Interface principal do SaibaTudo Reforma Tributária (design oficial SaibaTudo, 5 idiomas, simulador determinístico + Explicar com IA).
import { responderLocal, selecionarTrechosAsk } from './answers.js';
import { IDIOMAS, catalogo, definirIdioma, fmtMoeda, fmtPct, idiomaAtual } from './i18n.js';
import { normalizar } from './seguranca.js';
import { simularOperacao } from './simulador.js';

const BASE = '/reforma-tributaria/data';
const CHAVE_PREFS = 'st26:prefs';
const CICLO_TEMA = ['SISTEMA', 'CLARO', 'ESCURO'];
const ROTULO_TEMA = { SISTEMA: 'Auto', CLARO: 'Claro', ESCURO: 'Escuro' };

const dados = { manifest: null, regras: null, fontes: null, csts: [], cClassTrib: [], anexos: [], ncmBeneficios: [], impostoSeletivoNcm: [], nbsServicos: [], novidades: null, textos: [] };
let abaAtiva = 'assistente';
let subTabela = 'ncm';
let ultimaResposta = null;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function lerPrefs() {
  try { return JSON.parse(localStorage.getItem(CHAVE_PREFS) || 'null') || {}; } catch { return {}; }
}

function aplicarTema(t) {
  const r = document.documentElement;
  if (t === 'CLARO') r.setAttribute('data-theme', 'light');
  else if (t === 'ESCURO') r.setAttribute('data-theme', 'dark');
  else r.removeAttribute('data-theme');
  const btn = $('btn-tema');
  if (btn) {
    const rot = btn.querySelector('.tema-rot');
    if (rot) rot.textContent = ROTULO_TEMA[t] || 'Auto';
    btn.title = `Tema: ${ROTULO_TEMA[t] || 'Auto'}`;
  }
}

let temaAtual = CICLO_TEMA.includes(lerPrefs().tema) ? lerPrefs().tema : 'SISTEMA';
aplicarTema(temaAtual);

// Detecta idioma inicial via ?lang= (vindo do Portal em /en/, /es/, /de/, /fr/)
const langParam = new URLSearchParams(location.search).get('lang');
if (langParam && IDIOMAS.includes(langParam)) {
  definirIdioma(langParam);
  $('sel-idioma').value = langParam;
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
  Object.assign(dados, { manifest, regras, fontes, csts, cClassTrib, anexos, ncmBeneficios, impostoSeletivoNcm, nbsServicos, novidades, textos });
  $('meta-pacote').textContent = `Pacote oficial assinado ${manifest.version} · Base Receita Federal (MIT): ${manifest.baseRfb?.ultimaMigracao || ''} · ${manifest.contagens?.ncmBeneficios || 0} NCMs, ${manifest.contagens?.cClassTrib || 0} cClassTrib, ${manifest.contagens?.nbsServicos || 0} NBS.`;
}

function aplicarIdioma() {
  const c = catalogo();
  document.documentElement.lang = idiomaAtual();
  document.title = `${c.titulo} — IBS, CBS e Imposto Seletivo`;
  $('app-titulo').textContent = c.titulo;
  $('hero-titulo').textContent = c.titulo;
  $('app-subtitulo').textContent = c.subtitulo;
  $('aviso-legal').textContent = c.aviso;
  $('input-pergunta').placeholder = c.placeholder;
  $('btn-buscar').textContent = c.perguntar;
  $('input-tabela').placeholder = c.buscaTabela;
  $('lbl-valor').textContent = c.sim.valor;
  $('lbl-ano').textContent = c.sim.ano;
  $('lbl-reducao').textContent = c.sim.reducao;
  $('lbl-regime').textContent = c.sim.regime;
  $('opt-regular').textContent = c.sim.regular;
  $('opt-simples').textContent = c.sim.simples;
  $('lbl-cbs').textContent = c.sim.cbsRef;
  $('lbl-ibs').textContent = c.sim.ibsRef;
  $('lbl-is').textContent = c.sim.isPct;
  $('btn-simular').textContent = c.sim.calcular;

  $('abas').innerHTML = Object.entries(c.abas)
    .map(([k, rot]) => `<button type="button" role="tab" aria-selected="${k === abaAtiva}" data-aba="${k}" class="${k === abaAtiva ? 'ativo' : ''}">${esc(rot)}</button>`)
    .join('');

  $('sugestoes').innerHTML = c.sugestoes.map((s) => `<button type="button" class="chip" data-q="${esc(s)}">${esc(s)}</button>`).join('');
  renderTransicao();
  renderTabelas();
  renderSimulador();
  renderNovidades();
  if (ultimaResposta) renderResposta(responderLocal(ultimaResposta.pergunta, dados, { idioma: idiomaAtual() }));
}

function renderResposta(r) {
  ultimaResposta = r;
  const c = catalogo();
  const isRecusa = r.intent === 'RECUSA_FRAUDE';
  const blocosHtml = (r.blocos || []).map((b) => {
    if (b.tipo === 'aviso') return `<div class="bloco-aviso"><span class="bloco-aviso-ic" aria-hidden="true">ℹ️</span><span>${esc(b.texto)}</span></div>`;
    if (b.tipo === 'texto') return `<p>${esc(b.texto)}</p>`;
    if (b.tipo === 'kv') {
      return `<div class="kv-bloco">${b.itens.map((i) => `<div class="kv ${i.destaque ? 'destaque' : ''}"><span class="rot">${esc(i.rotulo)}</span><span class="val">${esc(i.valor)}</span></div>`).join('')}</div>`;
    }
    if (b.tipo === 'lista') {
      return `<div>${b.titulo ? `<strong>${esc(b.titulo)}</strong>` : ''}<ul class="lista-pontos">${b.itens.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
    }
    return '';
  }).join('');

  const fontesHtml = (r.fontes || []).map((f) => (f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.nome)}</a>` : esc(f.nome))).join(' · ');
  const botaoIa = !isRecusa ? `<div class="resp-ia"><button type="button" id="btn-explicar-ia" class="btn btn-contorno peq">✨ ${esc(c.explicarIa)}</button><div id="area-ia"></div></div>` : '';

  $('resultado-assistente').innerHTML = `
    <article class="resposta ${isRecusa ? 'recusa' : ''}">
      <div class="tags-linha"><span class="tag ${isRecusa ? 'tag-no' : 'tag-verde'}">${esc(r.intent)}</span></div>
      <h2>${esc(r.titulo)}</h2>
      ${blocosHtml}
      ${botaoIa}
      <div class="fontes-rodape"><strong>${esc(c.fontes)}:</strong> ${fontesHtml}</div>
    </article>`;

  const btnIa = $('btn-explicar-ia');
  if (btnIa) {
    btnIa.addEventListener('click', async () => {
      btnIa.disabled = true;
      btnIa.textContent = c.explicandoIa;
      const area = $('area-ia');
      try {
        const trechos = selecionarTrechosAsk(dados, r.pergunta, r);
        const resp = await fetch('/reforma-tributaria/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ q: r.pergunta, context: r.resumoEstruturado.slice(0, 3200), trechos, idioma: idiomaAtual(), v: 1 }),
        });
        const d = await resp.json().catch(() => null);
        if (resp.ok && d?.ok && d.answer) {
          area.innerHTML = `<div class="ia-box"><div class="ia-box-titulo">✨ ${esc(d.model || 'SaibaTudo IA')}</div><p>${esc(d.answer)}</p><small>${esc(c.iaAviso)}</small></div>`;
        } else {
          area.innerHTML = `<div class="bloco-aviso">${esc(c.iaIndisponivel)}</div>`;
        }
      } catch {
        area.innerHTML = `<div class="bloco-aviso">${esc(c.iaIndisponivel)}</div>`;
      } finally {
        btnIa.disabled = false;
        btnIa.textContent = `✨ ${c.explicarIa}`;
      }
    });
  }
}

function renderTransicao() {
  const anoAtual = new Date().getUTCFullYear();
  const itens = dados.regras?.cronogramaTransicao || [];
  $('lista-transicao').innerHTML = itens.map((x) => `
    <article class="card">
      <div class="tags-linha">
        <span class="tag ${x.ano === anoAtual ? 'tag-verde' : 'tag-neutro'}">${x.ano}${x.ano === anoAtual ? ' · ATUAL' : ''}</span>
        <span class="tag tag-ouro">${esc(x.fase)}</span>
      </div>
      <p>${esc(x.resumo)}</p>
    </article>`).join('');
}

function renderTabelas() {
  const q = normalizar($('input-tabela').value);
  let html = '';
  if (subTabela === 'ncm') {
    const lista = dados.ncmBeneficios.filter((b) => !q || normalizar(`${b.ncm} ${b.descricao} ${b.tratamento} ${b.cClassTrib} anexo ${b.anexo || ''}`).includes(q));
    html = `<p class="contagem-tabela">${lista.length} registro(s) (mostrando até 40)</p>` + lista.slice(0, 40).map((b) => {
      const reds = Object.entries(b.reducao || {}).map(([k, v]) => `${k}: -${v}%`).join(' | ');
      return `<article class="card"><div class="tags-linha"><span class="tag tag-neutro">NCM ${esc(b.ncm)}</span><span class="tag tag-verde">cClassTrib ${esc(b.cClassTrib)}</span>${b.anexo ? `<span class="tag tag-ouro">Anexo ${esc(b.anexo)}</span>` : ''}</div><h3>${esc(b.descricao || b.tratamento)}</h3><p>${esc(b.tratamento)}${reds ? ` — <strong>${esc(reds)}</strong>` : ''}</p></article>`;
    }).join('');
  } else if (subTabela === 'cclasstrib') {
    const lista = dados.cClassTrib.filter((c) => !q || normalizar(`${c.codigo} ${c.cst} ${c.descricao}`).includes(q));
    html = `<p class="contagem-tabela">${lista.length} classificações oficiais</p>` + lista.slice(0, 40).map((c) => {
      const reds = Object.entries(c.reducao || {}).map(([k, v]) => `${k}: -${v}%`).join(' | ');
      return `<article class="card"><div class="tags-linha"><span class="tag tag-neutro">cClassTrib ${esc(c.codigo)}</span><span class="tag tag-neutro">CST ${esc(c.cst)}</span>${reds ? `<span class="tag tag-verde">${esc(reds)}</span>` : ''}</div><h3>${esc(c.descricao)}</h3><p class="mudo">${esc(c.memoriaCalculo || '')}</p></article>`;
    }).join('');
  } else if (subTabela === 'anexos') {
    const lista = dados.anexos.filter((a) => !q || normalizar(`anexo ${a.numero} ${a.descricao} ${a.itens.map((i) => i.texto).join(' ')}`).includes(q));
    html = lista.map((a) => `<article class="card"><div class="tags-linha"><span class="tag tag-ouro">Anexo ${esc(a.numero)}</span><span class="tag tag-neutro">${a.itens.length} itens oficiais</span></div><h3>${esc(a.descricao)}</h3><ul class="lista-pontos">${a.itens.slice(0, 12).map((i) => `<li>${esc(i.item)}. ${esc(i.texto)}</li>`).join('')}</ul></article>`).join('');
  } else if (subTabela === 'nbs') {
    const lista = dados.nbsServicos.filter((n) => !q || normalizar(`${n.nbs} ${n.descricao} ${n.lc116 || ''}`).includes(q));
    html = `<p class="contagem-tabela">${lista.length} serviços NBS</p>` + lista.slice(0, 40).map((n) => `<article class="card"><div class="tags-linha"><span class="tag tag-neutro">NBS ${esc(n.nbs)}</span>${n.lc116 ? `<span class="tag tag-verde">LC 116: ${esc(n.lc116)}</span>` : ''}</div><h3>${esc(n.descricao)}</h3></article>`).join('');
  } else {
    const lista = dados.impostoSeletivoNcm.filter((x) => !q || normalizar(`${x.ncm} ${x.descricao}`).includes(q));
    html = `<p class="contagem-tabela">${lista.length} itens no Imposto Seletivo</p>` + lista.slice(0, 40).map((x) => `<article class="card"><div class="tags-linha"><span class="tag tag-ouro">NCM ${esc(x.ncm)}</span></div><h3>${esc(x.descricao || 'Produto mapeado para IS')}</h3><p class="mudo">cClassTrib: ${esc(x.cClassTrib || '—')}</p></article>`).join('');
  }
  $('lista-tabelas').innerHTML = html;
}

function renderSimulador() {
  const s = simularOperacao({
    valor: Number($('sim-valor').value),
    ano: Number($('sim-ano').value),
    reducaoPct: Number($('sim-reducao').value),
    regime: $('sim-regime').value,
    cbsRefPct: Number($('sim-cbs').value),
    ibsRefPct: Number($('sim-ibs').value),
    isPct: Number($('sim-is').value),
  });
  const id = idiomaAtual();
  $('resultado-simulador').innerHTML = `
    <article class="res-calc">
      <h3>Resultado Determinístico (${s.ano} · ${s.regime === 'simples' ? 'Simples Nacional' : 'Regime Regular'})</h3>
      <div class="kv-bloco">
        <div class="kv"><span class="rot">Base de cálculo</span><span class="val">${fmtMoeda(s.base, id)}</span></div>
        ${s.valorIS > 0 ? `<div class="kv"><span class="rot">Imposto Seletivo (${fmtPct(s.isAliq, id)})</span><span class="val">${fmtMoeda(s.valorIS, id)}</span></div>` : ''}
        <div class="kv"><span class="rot">CBS (${fmtPct(s.cbsAliqEfetiva, id)})</span><span class="val">${fmtMoeda(s.valorCBS, id)}</span></div>
        <div class="kv"><span class="rot">IBS (${fmtPct(s.ibsAliqEfetiva, id)})</span><span class="val">${fmtMoeda(s.valorIBS, id)}</span></div>
        <div class="kv destaque"><span class="rot">Total de Tributos (${fmtPct(s.aliquotaTotalEfetiva, id)})</span><span class="val">${fmtMoeda(s.totalTributos, id)}</span></div>
        <div class="kv destaque"><span class="rot">Total da Operação (por fora)</span><span class="val">${fmtMoeda(s.totalComTributos, id)}</span></div>
      </div>
      <p class="sim-nota">${esc(s.notaAno)}</p>
      <p class="sim-nota">${esc(s.notaRegime)}</p>
    </article>`;
}

function renderNovidades() {
  const marcos = dados.regras?.marcosLegais || [];
  const nts = dados.regras?.notasTecnicasDfe || [];
  const legis = dados.novidades?.itens || [];
  const fontes = dados.fontes?.fontes || [];
  $('lista-novidades').innerHTML = `
    <article class="card">
      <h2>Marcos Legais Vigentes</h2>
      <ul class="lista-pontos">${marcos.map((m) => `<li><strong><a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${esc(m.titulo)}</a></strong> (${esc(m.data)}): ${esc(m.resumo)}</li>`).join('')}</ul>
    </article>
    <article class="card">
      <h2>Notas Técnicas DF-e (NF-e / NFC-e / NFS-e)</h2>
      <ul class="lista-pontos">${nts.map((n) => `<li><strong>${esc(n.codigo)} (${esc(n.documento)})</strong>: ${esc(n.tema)}</li>`).join('')}</ul>
    </article>
    <article class="card">
      <h2>Tramitação Recente (Câmara dos Deputados & Senado Federal)</h2>
      <ul class="lista-pontos">${legis.map((i) => `<li><span class="tag tag-neutro">${esc(i.orgao)}</span> <a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer"><strong>${esc(i.identificacao)}</strong></a>: ${esc(i.resumo)}</li>`).join('')}</ul>
    </article>
    <article class="card">
      <h2>Fontes Oficiais e Licenças</h2>
      <ul class="lista-pontos">${fontes.map((f) => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer"><strong>${esc(f.nome)}</strong></a> — ${esc(f.licenca)} (atualizado em ${esc(f.acessadoEm)})</li>`).join('')}</ul>
    </article>`;
}

function ligarEventos() {
  $('sel-idioma').addEventListener('change', (e) => { definirIdioma(e.target.value); aplicarIdioma(); });
  $('btn-tema')?.addEventListener('click', () => {
    temaAtual = CICLO_TEMA[(CICLO_TEMA.indexOf(temaAtual) + 1) % CICLO_TEMA.length];
    try { localStorage.setItem(CHAVE_PREFS, JSON.stringify({ ...lerPrefs(), tema: temaAtual })); } catch { /* sem armazenamento */ }
    aplicarTema(temaAtual);
  });
  $('abas').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-aba]');
    if (!btn) return;
    abaAtiva = btn.dataset.aba;
    document.querySelectorAll('.abas button').forEach((b) => {
      const on = b.dataset.aba === abaAtiva;
      b.classList.toggle('ativo', on);
      b.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('.painel').forEach((p) => p.classList.toggle('ativo', p.id === `painel-${abaAtiva}`));
  });
  $('form-busca').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('input-pergunta').value.trim();
    if (q) renderResposta(responderLocal(q, dados, { idioma: idiomaAtual() }));
  });
  $('sugestoes').addEventListener('click', (e) => {
    const chip = e.target.closest('button[data-q]');
    if (!chip) return;
    $('input-pergunta').value = chip.dataset.q;
    renderResposta(responderLocal(chip.dataset.q, dados, { idioma: idiomaAtual() }));
  });
  $('input-tabela').addEventListener('input', renderTabelas);
  $('sub-tabs-tabela').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-sub]');
    if (!btn) return;
    subTabela = btn.dataset.sub;
    document.querySelectorAll('#sub-tabs-tabela button').forEach((b) => b.classList.toggle('ativo', b.dataset.sub === subTabela));
    renderTabelas();
  });
  $('form-simulador').addEventListener('submit', (e) => { e.preventDefault(); renderSimulador(); });
  $('form-simulador').addEventListener('change', renderSimulador);
}

ligarEventos();

// Instalação PWA + Service Worker offline-first
let eventoInstalar = null;
const btnInstalar = $('btn-instalar');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  eventoInstalar = e;
  if (btnInstalar) btnInstalar.hidden = false;
});
window.addEventListener('appinstalled', () => {
  eventoInstalar = null;
  if (btnInstalar) btnInstalar.hidden = true;
});
btnInstalar?.addEventListener('click', async () => {
  if (!eventoInstalar) return;
  const e = eventoInstalar;
  eventoInstalar = null;
  btnInstalar.hidden = true;
  await e.prompt();
});
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname))) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/reforma-tributaria/sw.js', { scope: '/reforma-tributaria/' }).catch(() => {});
  });
}

carregarPacote().then(aplicarIdioma).catch((err) => {
  $('resultado-assistente').innerHTML = `<div class="bloco-aviso">Erro ao carregar pacote oficial: ${esc(err.message)}</div>`;
});
