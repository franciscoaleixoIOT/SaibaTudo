// Interface principal do SaibaTudo Reforma Tributária (offline-first, 5 idiomas, simulador oficial + Explicar com IA).
import { responderLocal, selecionarTrechosAsk } from './answers.js';
import { catalogo, definirIdioma, fmtMoeda, fmtPct, idiomaAtual } from './i18n.js';
import { normalizar } from './seguranca.js';
import { simularOperacao } from './simulador.js';

const BASE = '/reforma-tributaria/data';
const dados = { manifest: null, regras: null, fontes: null, csts: [], cClassTrib: [], anexos: [], ncmBeneficios: [], impostoSeletivoNcm: [], nbsServicos: [], novidades: null, textos: [] };
let abaAtiva = 'assistente';
let subTabela = 'ncm';
let ultimaResposta = null;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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
  $('app-titulo').textContent = c.titulo;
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
    .map(([k, rot]) => `<button type="button" data-aba="${k}" class="${k === abaAtiva ? 'ativo' : ''}">${esc(rot)}</button>`)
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
  const blocosHtml = (r.blocos || []).map((b) => {
    if (b.tipo === 'aviso') return `<div class="aviso-legal">${esc(b.texto)}</div>`;
    if (b.tipo === 'texto') return `<p>${esc(b.texto)}</p>`;
    if (b.tipo === 'kv') {
      return `<div>${b.itens.map((i) => `<div class="kv ${i.destaque ? 'destaque' : ''}"><span>${esc(i.rotulo)}</span><span>${esc(i.valor)}</span></div>`).join('')}</div>`;
    }
    if (b.tipo === 'lista') {
      return `<div>${b.titulo ? `<strong>${esc(b.titulo)}</strong>` : ''}<ul>${b.itens.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
    }
    return '';
  }).join('');

  const fontesHtml = (r.fontes || []).map((f) => (f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.nome)}</a>` : esc(f.nome))).join(' · ');
  const botaoIa = r.intent !== 'RECUSA_FRAUDE' ? `<div style="margin-top:12px"><button type="button" id="btn-explicar-ia" class="btn-sec">✨ ${esc(c.explicarIa)}</button><div id="area-ia"></div></div>` : '';

  $('resultado-assistente').innerHTML = `
    <article class="card">
      <span class="badge">${esc(r.intent)}</span>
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
          area.innerHTML = `<div class="ia-box"><strong>✨ ${esc(d.model || 'SaibaTudo IA')}</strong><p>${esc(d.answer)}</p><small>${esc(c.iaAviso)}</small></div>`;
        } else {
          area.innerHTML = `<div class="aviso-legal">${esc(c.iaIndisponivel)}</div>`;
        }
      } catch {
        area.innerHTML = `<div class="aviso-legal">${esc(c.iaIndisponivel)}</div>`;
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
      <span class="badge ${x.ano === anoAtual ? 'verde' : ''}">${x.ano}${x.ano === anoAtual ? ' · ATUAL' : ''}</span>
      <span class="badge">${esc(x.fase)}</span>
      <p>${esc(x.resumo)}</p>
    </article>`).join('');
}

function renderTabelas() {
  const q = normalizar($('input-tabela').value);
  let html = '';
  if (subTabela === 'ncm') {
    const lista = dados.ncmBeneficios.filter((b) => !q || normalizar(`${b.ncm} ${b.descricao} ${b.tratamento} ${b.cClassTrib} anexo ${b.anexo || ''}`).includes(q));
    html = `<p class="subtitulo">${lista.length} registro(s) (mostrando até 40)</p>` + lista.slice(0, 40).map((b) => {
      const reds = Object.entries(b.reducao || {}).map(([k, v]) => `${k}: -${v}%`).join(' | ');
      return `<article class="card"><span class="badge">NCM ${esc(b.ncm)}</span><span class="badge verde">cClassTrib ${esc(b.cClassTrib)}</span>${b.anexo ? `<span class="badge alerta">Anexo ${esc(b.anexo)}</span>` : ''}<h3>${esc(b.descricao || b.tratamento)}</h3><p>${esc(b.tratamento)}${reds ? ` — <strong>${esc(reds)}</strong>` : ''}</p></article>`;
    }).join('');
  } else if (subTabela === 'cclasstrib') {
    const lista = dados.cClassTrib.filter((c) => !q || normalizar(`${c.codigo} ${c.cst} ${c.descricao}`).includes(q));
    html = `<p class="subtitulo">${lista.length} classificações oficiais</p>` + lista.slice(0, 40).map((c) => {
      const reds = Object.entries(c.reducao || {}).map(([k, v]) => `${k}: -${v}%`).join(' | ');
      return `<article class="card"><span class="badge">cClassTrib ${esc(c.codigo)}</span><span class="badge">CST ${esc(c.cst)}</span>${reds ? `<span class="badge verde">${esc(reds)}</span>` : ''}<h3>${esc(c.descricao)}</h3><p>${esc(c.memoriaCalculo || '')}</p></article>`;
    }).join('');
  } else if (subTabela === 'anexos') {
    const lista = dados.anexos.filter((a) => !q || normalizar(`anexo ${a.numero} ${a.descricao} ${a.itens.map((i) => i.texto).join(' ')}`).includes(q));
    html = lista.map((a) => `<article class="card"><span class="badge alerta">Anexo ${esc(a.numero)}</span><h3>${esc(a.descricao)}</h3><p>${a.itens.length} itens oficiais</p><ul>${a.itens.slice(0, 12).map((i) => `<li>${esc(i.item)}. ${esc(i.texto)}</li>`).join('')}</ul></article>`).join('');
  } else if (subTabela === 'nbs') {
    const lista = dados.nbsServicos.filter((n) => !q || normalizar(`${n.nbs} ${n.descricao} ${n.lc116 || ''}`).includes(q));
    html = `<p class="subtitulo">${lista.length} serviços NBS</p>` + lista.slice(0, 40).map((n) => `<article class="card"><span class="badge">NBS ${esc(n.nbs)}</span>${n.lc116 ? `<span class="badge">LC 116: ${esc(n.lc116)}</span>` : ''}<h3>${esc(n.descricao)}</h3></article>`).join('');
  } else {
    const lista = dados.impostoSeletivoNcm.filter((x) => !q || normalizar(`${x.ncm} ${x.descricao}`).includes(q));
    html = `<p class="subtitulo">${lista.length} itens no Imposto Seletivo</p>` + lista.slice(0, 40).map((x) => `<article class="card"><span class="badge alerta">NCM ${esc(x.ncm)}</span><h3>${esc(x.descricao || 'Produto mapeado para IS')}</h3><p>cClassTrib: ${esc(x.cClassTrib || '—')}</p></article>`).join('');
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
    <article class="card">
      <h3>Resultado Determinístico (${s.ano} · ${s.regime === 'simples' ? 'Simples Nacional' : 'Regime Regular'})</h3>
      <div class="kv"><span>Base de cálculo</span><span>${fmtMoeda(s.base, id)}</span></div>
      ${s.valorIS > 0 ? `<div class="kv"><span>Imposto Seletivo (${fmtPct(s.isAliq, id)})</span><span>${fmtMoeda(s.valorIS, id)}</span></div>` : ''}
      <div class="kv"><span>CBS (${fmtPct(s.cbsAliqEfetiva, id)})</span><span>${fmtMoeda(s.valorCBS, id)}</span></div>
      <div class="kv"><span>IBS (${fmtPct(s.ibsAliqEfetiva, id)})</span><span>${fmtMoeda(s.valorIBS, id)}</span></div>
      <div class="kv destaque"><span>Total de Tributos (${fmtPct(s.aliquotaTotalEfetiva, id)})</span><span>${fmtMoeda(s.totalTributos, id)}</span></div>
      <div class="kv destaque"><span>Total da Operação (por fora)</span><span>${fmtMoeda(s.totalComTributos, id)}</span></div>
      <p style="margin-top:10px">${esc(s.notaAno)}</p>
      <p>${esc(s.notaRegime)}</p>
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
      <ul>${marcos.map((m) => `<li><strong><a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.titulo)}</a></strong> (${esc(m.data)}): ${esc(m.resumo)}</li>`).join('')}</ul>
    </article>
    <article class="card">
      <h2>Notas Técnicas DF-e (NF-e / NFC-e / NFS-e)</h2>
      <ul>${nts.map((n) => `<li><strong>${esc(n.codigo)} (${esc(n.documento)})</strong>: ${esc(n.tema)}</li>`).join('')}</ul>
    </article>
    <article class="card">
      <h2>Tramitação Recente (Câmara dos Deputados & Senado Federal)</h2>
      <ul>${legis.map((i) => `<li><span class="badge">${esc(i.orgao)}</span> <a href="${esc(i.url)}" target="_blank" rel="noopener"><strong>${esc(i.identificacao)}</strong></a>: ${esc(i.resumo)}</li>`).join('')}</ul>
    </article>
    <article class="card">
      <h2>Fontes Oficiais e Licenças</h2>
      <ul>${fontes.map((f) => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener"><strong>${esc(f.nome)}</strong></a> — ${esc(f.licenca)} (atualizado em ${esc(f.acessadoEm)})</li>`).join('')}</ul>
    </article>`;
}

function ligarEventos() {
  $('sel-idioma').addEventListener('change', (e) => { definirIdioma(e.target.value); aplicarIdioma(); });
  $('abas').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-aba]');
    if (!btn) return;
    abaAtiva = btn.dataset.aba;
    document.querySelectorAll('.abas button').forEach((b) => b.classList.toggle('ativo', b.dataset.aba === abaAtiva));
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
carregarPacote().then(aplicarIdioma).catch((err) => {
  $('resultado-assistente').innerHTML = `<div class="aviso-legal">Erro ao carregar pacote oficial: ${esc(err.message)}</div>`;
});
