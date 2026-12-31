// POST /reforma-tributaria/api/ask — explicação por IA ancorada EXCLUSIVAMENTE no pacote oficial assinado no servidor.
// O cliente envia pergunta + idioma + IDs dos trechos oficiais; o servidor carrega o texto oficial do pacote assinado
// (nunca confia em texto arbitrário forjado pelo cliente) e valida a resposta no verificador de fidelidade.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { responderLocal } from '../web/src/reforma-tributaria/js/answers.js';
import { ehConsultaDeCodigo, motivoSemIa } from '../web/src/reforma-tributaria/js/nlu.js';
import { avaliarSegurancaFiscal, semDadoPessoal } from '../web/src/reforma-tributaria/js/seguranca.js';
import { compararRegimes, memoriaCalculo, simularOperacao, textoReducao } from '../web/src/reforma-tributaria/js/simulador.js';
import { createSharedLimiter, orcamentoComCompartilhado } from './_lib/compartilhado.js';
import { citarFonteUnica, corrigirNomeDaFonte, semFraseCortada, verificarFidelidade } from './_lib/fidelidade.js';
import { createDailyBudget, createSlidingWindow, JANELAS } from './_lib/ratelimit.js';

const PACOTE_URL = new URL('../data/reforma-tributaria/', import.meta.url);
const TEXTOS_INDEX_PATH = new URL('textos/index.json', PACOTE_URL);
const TEXTOS_OFICIAIS_PATH = new URL('textos/oficial/lote-001.json', PACOTE_URL);
let cacheTextosOficiais = null;
let cachePacote = null;

// As tabelas e regras do pacote assinado que a resposta local do app usa (os mesmos arquivos de carregarPacote() em
// web/src/reforma-tributaria/js/app.js). Servem só para o servidor repetir a classificação do app (busca de produto):
// nada daqui vai para o modelo. Arquivo obrigatório ausente = erro (a API responde 503, nunca segue sem classificar).
async function carregarPacote() {
  if (cachePacote) return cachePacote;
  const ler = async (rel) => JSON.parse(await readFile(new URL(rel, PACOTE_URL), 'utf8'));
  const opcional = (rel) => ler(rel).catch(() => undefined);
  const [regras, csts, cClassTrib, anexos, ncmBeneficios, impostoSeletivoNcm, nbsServicos, novidades, textos, simplesNacional, dfe, manifest] = await Promise.all([
    ler('regras.json'), ler('tabelas/csts.json'), ler('tabelas/cclasstrib.json'), ler('tabelas/anexos.json'), ler('tabelas/ncm_beneficios.json'),
    ler('tabelas/imposto_seletivo_ncm.json'), ler('tabelas/nbs_servicos.json'), ler('novidades.json'), ler('textos/oficial/lote-001.json'),
    opcional('tabelas/simples_nacional.json'), opcional('tabelas/dfe.json'), opcional('manifest.json'),
  ]);
  cachePacote = { regras, csts, cClassTrib, anexos, ncmBeneficios, impostoSeletivoNcm, nbsServicos, novidades, textos, simplesNacional, dfe, manifest };
  return cachePacote;
}

async function carregarMapaTrechosOficiais() {
  if (cacheTextosOficiais) return cacheTextosOficiais;
  const mapa = new Map();
  const adicionarLote = async (url) => {
    try {
      const arr = JSON.parse(await readFile(url, 'utf8'));
      for (const t of Array.isArray(arr) ? arr : []) {
        if (t?.id) mapa.set(String(t.id), `${t.titulo || t.id} (${t.referenciaLegal || ''}): ${t.textoPt || t.texto || ''}`);
      }
    } catch { /* lote ausente */ }
  };
  try {
    const idx = JSON.parse(await readFile(TEXTOS_INDEX_PATH, 'utf8'));
    const caminhos = [...new Set((idx?.lotes || []).map((l) => String(l?.caminho || '')).filter((c) => /^textos\/[A-Za-z0-9._/-]+\.json$/.test(c)))];
    if (caminhos.length) {
      for (const rel of caminhos) await adicionarLote(new URL(rel, PACOTE_URL));
    } else {
      await adicionarLote(TEXTOS_OFICIAIS_PATH);
    }
  } catch {
    await adicionarLote(TEXTOS_OFICIAIS_PATH);
  }
  cacheTextosOficiais = mapa;
  return cacheTextosOficiais;
}

const fmtBr = (n) => `R$ ${Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const REGIMES_SIMULACAO = new Set(['regular', 'simples', 'simples_hibrido']);

/** Parte do estado e do município no IBS; de 2029 em diante a divisão é indicativa (as alíquotas de cada um ainda não foram fixadas). */
function divisaoIbs(s) {
  if (!(s.valorIBS > 0) || s.ibsNoDas) return ''; // a tabela do DAS não separa estado e município
  if (s.ano === 2026) return ', todo do estado (UF)';
  return `, sendo UF ${s.ibsUfAliqEfetiva}% = ${fmtBr(s.valorIBSUf)} e Mun ${s.ibsMunAliqEfetiva}% = ${fmtBr(s.valorIBSMun)}${s.ano >= 2029 ? ' (divisão indicativa)' : ''}`;
}

export function sintetizarTrechoSimulacao(params) {
  const bruto = params && typeof params === 'object' ? params : {};
  const limpo = {
    ...bruto,
    regime: REGIMES_SIMULACAO.has(String(bruto.regime || '').toLowerCase()) ? String(bruto.regime).toLowerCase() : 'regular',
  };
  const s = simularOperacao(limpo);
  // só a lei: os valores da memória já estão nas linhas abaixo, e o serviço corta o trecho em 1.200 caracteres
  const leis = [...new Set(memoriaCalculo(s).map((p) => p.baseLegal))];
  const bases = [...leis.filter((l) => !l.startsWith('LC 214/2025')), ...leis.filter((l) => l.startsWith('LC 214/2025')).map((l, i) => (i ? l.replace('LC 214/2025, ', '') : l))].join('; ');
  const regs = compararRegimes(limpo).filter((x) => x.regime !== s.regime); // o regime da simulação já está nos totais
  // UF e Mun vão também em reais: o modelo escreve esses valores, e sem eles aqui a conferência recusava a conta certa.
  const outros = `Outros regimes no mesmo ano: ${regs.map((x) => `${x.regime}${x.regime === 'regular' ? ' (sem IRPJ, CSLL e folha)' : ''}: líquido ${fmtBr(x.totalTributosLiquido)}, crédito do comprador ${fmtBr(x.creditoTransferidoComprador)}`).join(' | ')}`;
  const baseLegal = `Base legal: ${bases}`;
  let linhas = [
    `Simulação determinística oficial (${s.ano}, regime ${s.regime}, redução legal ${textoReducao(s)}):`,
    `Base de cálculo: ${fmtBr(s.base)}${s.baseIbsCbs !== s.base ? ` | Base IBS/CBS: ${fmtBr(s.baseIbsCbs)}` : ''}`,
    `CBS (${s.cbsAliqEfetiva}%): ${fmtBr(s.valorCBS)} | IBS (${s.ibsAliqEfetiva}%): ${fmtBr(s.valorIBS)}${divisaoIbs(s)}${s.regime === 'simples' && s.ano > 2026 ? (s.ibsNoDas ? ' (ambos dentro do DAS)' : ' (CBS dentro do DAS; IBS fora dele)') : ''}`,
    s.das ? `DAS (Anexo ${s.das.anexo}, ${s.das.faixa}ª faixa, receita de 12 meses ${fmtBr(s.das.receita12m)}): alíquota efetiva ${s.das.efetivaPct}% = ${fmtBr(s.das.total)}${s.regime === 'simples_hibrido' && s.ano > 2026 ? `; sem CBS e IBS, restam ${fmtBr(s.das.restante)}` : ''}` : null,
    s.valorIS > 0 ? `Imposto Seletivo (${s.isAliq}%): ${fmtBr(s.valorIS)}${s.regime === 'simples' ? ' (fora do DAS)' : ' (integra a base de IBS/CBS)'}` : null,
    s.valorLegadoRemanescente > 0 ? `Tributos legados remanescentes: ${fmtBr(s.valorLegadoRemanescente)}` : null,
    s.creditoInsumosB2B > 0 ? `Crédito pleno B2B sobre insumos: ${fmtBr(s.creditoInsumosB2B)}` : null,
    `Total de tributos bruto (${s.aliquotaTotalEfetiva}%): ${fmtBr(s.totalTributos)}${s.totalTributosLiquido !== s.totalTributos ? ` | Carga líquida: ${fmtBr(s.totalTributosLiquido)}` : ''} | Total da operação: ${fmtBr(s.totalComTributos)}`,
    `Crédito transferido ao comprador B2B: ${fmtBr(s.creditoTransferidoComprador)}`,
    s.cashbackTotal > 0 ? `Cashback CadÚnico: CBS ${fmtBr(s.cashbackCBS)} + IBS ${fmtBr(s.cashbackIBS)} = ${fmtBr(s.cashbackTotal)}` : null,
    outros,
    baseLegal,
    s.notaAno,
    s.notaRegime,
  ].filter(Boolean);
  // Só com quase todos os campos preenchidos passa do limite: sai a comparação inteira e, se não bastar, a lista de leis; nunca uma frase pela metade.
  for (const extra of [outros, baseLegal]) if (linhas.join('\n').length > 1200) linhas = linhas.filter((l) => l !== extra);
  return { id: 'calculo-simulador-oficial', texto: linhas.join('\n').slice(0, 1200) };
}

async function sintetizarTrechoCodigo(codigo) {
  const kind = String(codigo?.kind || '').toLowerCase();
  const val = String(codigo?.valor || '').trim().slice(0, 40);
  if (!val) return null;
  const pac = await carregarPacote();
  const limpo = val.replace(/[^0-9A-Za-z]/g, '').toLowerCase();
  if (kind === 'ncm') {
    const b = (pac.ncmBeneficios || []).find((x) => String(x.ncm).replace(/\D/g, '') === limpo)
      || (limpo.length >= 4 ? (pac.ncmBeneficios || []).find((x) => String(x.ncm).replace(/\D/g, '').startsWith(limpo)) : null);
    if (!b) return null;
    const reds = Object.entries(b.reducao || {}).map(([k, v]) => `${k} ${v}%`).join(', ');
    const exc = b.excecoes?.length ? ` Exceções RFB: ${b.excecoes.slice(0, 6).join(', ')}.` : '';
    return { id: `rfb-ncm-${limpo}`, texto: `NCM ${b.ncm} (cClassTrib ${b.cClassTrib}${b.anexo ? `, Anexo ${b.anexo} da LC 214/2025` : ''}): ${b.descricao || ''}. Tratamento oficial: ${b.tratamento}${reds ? ` (${reds})` : ''}.${exc}`.slice(0, 1200) };
  }
  if (kind === 'cclasstrib') {
    const x = (pac.cClassTrib || []).find((c) => String(c.codigo) === val);
    if (!x) return null;
    const reds = Object.entries(x.reducao || {}).map(([k, v]) => `${k} ${v}%`).join(', ');
    return { id: `rfb-cclasstrib-${limpo}`, texto: `cClassTrib ${x.codigo} (CST ${x.cst}): ${x.descricao}. ${reds ? `Reduções: ${reds}. ` : ''}${x.memoriaCalculo || ''}`.slice(0, 1200) };
  }
  if (kind === 'cst') {
    const x = (pac.csts || []).find((c) => String(c.codigo) === val);
    if (!x) return null;
    return { id: `rfb-cst-${limpo}`, texto: `CST ${x.codigo} (Receita Federal — IBS/CBS): ${x.descricao}.`.slice(0, 1200) };
  }
  if (kind === 'nbs') {
    const x = (pac.nbsServicos || []).find((n) => String(n.nbs).replace(/\D/g, '') === limpo);
    if (!x) return null;
    return { id: `rfb-nbs-${limpo}`, texto: `NBS ${x.nbs}${x.lc116 ? ` (LC 116: ${x.lc116})` : ''}: ${x.descricao}.`.slice(0, 1200) };
  }
  if (kind === 'anexo') {
    const a = (pac.anexos || []).find((x) => String(x.numero).toLowerCase() === val.toLowerCase());
    if (!a) return null;
    const amostra = (a.itens || []).slice(0, 8).map((i) => `${i.item}. ${i.texto}`).join('; ');
    return { id: `rfb-anexo-${limpo}`, texto: `Anexo ${a.numero} da LC 214/2025: ${a.descricao}. Exemplos oficiais: ${amostra}`.slice(0, 1200) };
  }
  return null;
}

function lerSseGradio(sseText) {
  let ultimo = null;
  for (const bloco of String(sseText || '').split(/\r?\n\r?\n/)) {
    const linhas = bloco.split(/\r?\n/);
    const ev = (linhas.find((l) => l.startsWith('event:')) || '').slice(6).trim();
    const dado = (linhas.find((l) => l.startsWith('data:')) || '').slice(5).trim();
    if (ev === 'complete' && dado) {
      try { ultimo = JSON.parse(dado)?.[0] ?? null; } catch { /* ignora */ }
    }
  }
  return ultimo;
}

async function fetchJsonOuTextoComTimeout(fetchFn, url, init, timeoutMs = 20000, asText = false, deadline = Infinity) {
  const ctrl = new AbortController();
  const efetivo = Math.max(0, Math.min(timeoutMs, deadline - Date.now()));
  const id = setTimeout(() => ctrl.abort(), efetivo);
  try {
    const r = await fetchFn(url, { ...init, signal: ctrl.signal });
    if (!r.ok) throw new Error(`http_${r.status}`);
    return asText ? await r.text() : await r.json();
  } finally {
    clearTimeout(id);
  }
}

export async function chamarSpace({ spaceUrl, token, q, context, trechos, idioma = 'pt-BR', fetchFn = globalThis.fetch, timeoutMs = 18000, deadline = Infinity }) {
  const base = spaceUrl.replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  const r1 = await fetchJsonOuTextoComTimeout(fetchFn, `${base}/gradio_api/call/ask`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ data: [q, context, JSON.stringify(trechos), idioma] }),
  }, Math.min(timeoutMs, 10000), false, deadline);
  const eventId = r1?.event_id;
  if (!eventId) throw new Error('space_no_event_id');
  const sse = await fetchJsonOuTextoComTimeout(
    fetchFn,
    `${base}/gradio_api/call/ask/${eventId}`,
    { headers: { Authorization: `Bearer ${token}` } },
    timeoutMs,
    true,
    deadline,
  );
  return lerSseGradio(sse);
}

export async function chamarModal({ modalUrl, modalKey, modalSecret, modalBearer, q, context, trechos, idioma = 'pt-BR', fetchFn = globalThis.fetch, timeoutMs = 48000, deadline = Infinity }) {
  const headers = { 'Content-Type': 'application/json' };
  if (modalBearer) {
    headers.Authorization = `Bearer ${modalBearer}`;
  } else if (modalKey && modalSecret) {
    headers['Modal-Key'] = modalKey;
    headers['Modal-Secret'] = modalSecret;
  }
  return fetchJsonOuTextoComTimeout(fetchFn, modalUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({ q, context, trechos, idioma }),
  }, timeoutMs, false, deadline);
}

const MODOS_IA = {
  simples: 'Modo simples: explique em linguagem direta e acessível para leigos, em tópicos curtos, usando apenas os trechos oficiais.',
  detalhado: 'Modo passo a passo: explique de forma detalhada e estruturada, cobrindo o que muda, quem é afetado, prazos e base legal dos trechos oficiais.',
  tecnico: 'Modo técnico/contador: apresente visão técnico-contábil aprofundada com enquadramento legal, artigos, prazos, exceções e impactos operacionais dos trechos oficiais.',
};
const PERFIS_IA = {
  geral: null,
  consumidor: 'Consumidor pessoa física',
  mei: 'MEI (Microempreendedor Individual)',
  simples: 'Empresa do Simples Nacional',
  empresa: 'Empresa do Regime Regular (Lucro Presumido / Real)',
  contador: 'Contador / profissional tributário',
};

function montarContextoEstruturado({ modo, perfil, trechos, anteriorQ = '' }) {
  const linhas = [MODOS_IA[modo] || MODOS_IA.detalhado];
  if (PERFIS_IA[perfil]) linhas.push(`Perfil do consulente: ${PERFIS_IA[perfil]}.`);
  if (anteriorQ) linhas.push(`Consulta imediatamente anterior (continuidade): ${anteriorQ}`);
  linhas.push(`Trechos oficiais anexados (${trechos.length}): ${trechos.map((t) => `[${t.id}]`).join(', ')}.`);
  return linhas.join('\n');
}

const TTL_CACHE_MS = 6 * 60 * 60 * 1000;
const MAX_CACHE = 300;

function limiteEnv(nome, padrao) {
  const bruto = String(process.env[nome] ?? '').trim();
  const n = Number(bruto);
  return bruto !== '' && Number.isInteger(n) && n >= 0 ? n : padrao;
}

/** IP do cliente (a borda da Vercel define estes cabeçalhos). Só vira chave em memória, em resumo; nunca vai para log, Redis ou modelo. */
function chaveDoCliente(req) {
  const h = req.headers || {};
  const ip = String(h['x-vercel-forwarded-for'] || h['x-real-ip'] || h['x-forwarded-for'] || '').split(',')[0].trim() || 'desconhecido';
  return createHash('sha256').update(ip).digest('hex').slice(0, 32);
}

/** Estado por instância: limite por IP, orçamento diário por provedor (compartilhado no Redis quando configurado), cache e pedidos em curso. */
export function criarEstadoAsk({ now = Date.now } = {}) {
  const compartilhado = createSharedLimiter({ now });
  return {
    now,
    porMinuto: createSlidingWindow({ windowMs: JANELAS.MINUTO, now }),
    porDia: createSlidingWindow({ windowMs: JANELAS.DIA, now }),
    orcamento: {
      modal: orcamentoComCompartilhado(createDailyBudget({ now }), compartilhado, 'ask-modal-reforma'),
      hf_space: orcamentoComCompartilhado(createDailyBudget({ now }), compartilhado, 'ask-hf-reforma'),
    },
    cache: new Map(),
    emCurso: new Map(),
  };
}

export function criarAskHandler(estado = criarEstadoAsk()) {
  return (req, res) => atender(req, res, estado);
}

export default criarAskHandler();

async function atender(req, res, estado) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method_not_allowed' }); return; }

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
  } catch {
    res.status(400).json({ ok: false, error: 'invalid_json' });
    return;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({ ok: false, error: 'bad_request' });
    return;
  }

  // CPF e CNPJ saem antes de qualquer uso: a pergunta vira texto para o modelo, chave do cache e continuidade
  const q = semDadoPessoal(String(body.q || '').slice(0, 2000)).trim().slice(0, 300); // antes do corte: número partido no meio não seria reconhecido
  const idioma = ['pt-BR', 'en', 'es', 'de', 'fr'].includes(body.idioma) ? body.idioma : 'pt-BR';
  const modo = Object.hasOwn(MODOS_IA, body.modo) ? body.modo : 'detalhado';
  const perfil = Object.hasOwn(PERFIS_IA, body.perfil) ? body.perfil : 'geral';
  const tipo = body.tipo === 'simulacao' || body.tipo === 'codigo' ? body.tipo : 'conceito';
  const anteriorQ = typeof body.anterior?.q === 'string' ? semDadoPessoal(body.anterior.q.slice(0, 2000)).trim().slice(0, 200) : '';
  if (q.length < 3 || body.v !== 1) { res.status(400).json({ ok: false, error: 'bad_request' }); return; }
  if (avaliarSegurancaFiscal(q).recusar || (anteriorQ && avaliarSegurancaFiscal(`${anteriorQ} ${q}`).recusar)) {
    res.status(422).json({ ok: false, error: 'seguranca_fiscal' });
    return;
  }

  const cliente = chaveDoCliente(req);
  const minuto = estado.porMinuto.check(cliente, limiteEnv('ASK_IP_POR_MINUTO', 10));
  const dia = estado.porDia.check(cliente, limiteEnv('ASK_IP_POR_DIA', 120));
  if (!minuto.allowed || !dia.allowed) {
    res.setHeader('Retry-After', String(Math.ceil(Math.max(minuto.retryAfterMs, dia.retryAfterMs) / 1000)));
    res.status(429).json({ ok: false, error: 'rate_limited' });
    return;
  }
  estado.porMinuto.record(cliente);
  estado.porDia.record(cliente);

  const trechos = [];
  if (tipo === 'simulacao') {
    if (!body.simulacao || typeof body.simulacao !== 'object' || Array.isArray(body.simulacao)) {
      res.status(400).json({ ok: false, error: 'bad_request' });
      return;
    }
    trechos.push(sintetizarTrechoSimulacao(body.simulacao));
  } else if (tipo === 'codigo') {
    const trCod = await sintetizarTrechoCodigo(body.codigo).catch(() => null);
    if (!trCod) { res.status(404).json({ ok: false, error: 'code_not_found' }); return; }
    trechos.push(trCod);
  } else {
    // Consulta de código (NCM, NBS, CST, cClassTrib) em texto livre: bloqueada sem registro estruturado.
    if (ehConsultaDeCodigo(q)) { res.status(422).json({ ok: false, error: 'consulta_codigo' }); return; }
    let semIa = motivoSemIa(q);
    if (!semIa) {
      try {
        semIa = motivoSemIa(q, responderLocal(q, await carregarPacote(), { idioma }).intent);
      } catch {
        res.status(503).json({ ok: false, error: 'evidence_unavailable' });
        return;
      }
    }
    if (semIa) { res.status(422).json({ ok: false, error: semIa }); return; }
  }

  // Resolve trechos EXCLUSIVAMENTE a partir do pacote oficial assinado no servidor (impede injeção de evidência forjada pelo cliente!)
  const mapaOficial = await carregarMapaTrechosOficiais();
  const idsSolicitados = [
    ...(Array.isArray(body.trechoIds)
      ? body.trechoIds.map((x) => String(x || '').trim()).filter(Boolean)
      : Array.isArray(body.trechos)
        ? body.trechos.map((t) => String(t?.id || '').trim()).filter(Boolean)
        : []),
    ...(Array.isArray(body.anterior?.trechoIds) ? body.anterior.trechoIds.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 3) : []),
  ];

  const vistosIds = new Set(trechos.map((t) => t.id));
  for (const id of idsSolicitados) {
    if (trechos.length >= 6) break;
    if (mapaOficial.has(id) && !vistosIds.has(id)) {
      vistosIds.add(id);
      trechos.push({ id, texto: mapaOficial.get(id) });
    }
  }
  // Fallback seguro: se nenhum ID oficial casou, seleciona os 2 trechos mais relevantes do pacote no servidor
  if (trechos.length === 0 && mapaOficial.size > 0) {
    const qLow = q.toLowerCase();
    const ranked = [...mapaOficial.entries()]
      .map(([id, texto]) => ({
        id,
        texto,
        score: qLow.split(/\s+/).filter((w) => w.length >= 3 && texto.toLowerCase().includes(w)).length,
      }))
      .sort((a, b) => b.score - a.score);
    for (const r of ranked.slice(0, 2)) trechos.push({ id: r.id, texto: r.texto });
  }
  if (trechos.length === 0) {
    res.status(503).json({ ok: false, error: 'evidence_unavailable' });
    return;
  }
  // Contexto enviado ao modelo inclui continuidade (`anteriorQ`); contexto do verificador de fidelidade
  // NUNCA inclui texto livre do cliente, impedindo forja de números/artigos/valores via `anterior.q`.
  const context = montarContextoEstruturado({ modo, perfil, trechos, anteriorQ }).slice(0, 3600);
  const contextoFidelidade = montarContextoEstruturado({ modo, perfil, trechos }).slice(0, 3600);

  const spaceUrl = process.env.HF_ASK_SPACE_URL || '';
  const token = process.env.HF_TOKEN || '';
  const modalUrl = process.env.MODAL_ASK_URL || '';
  const modalKey = process.env.MODAL_ASK_KEY || '';
  const modalSecret = process.env.MODAL_ASK_SECRET || '';
  const modalBearer = process.env.MODAL_ASK_BEARER || '';

  const temSpace = Boolean(spaceUrl && token);
  const temModal = Boolean(modalUrl);
  if (process.env.ASK_ENABLED !== '1' || (!temSpace && !temModal)) {
    res.status(503).json({ ok: false, error: 'disabled' });
    return;
  }

  // Pergunta repetida (mesmos trechos, modo e perfil) sai do cache; pedidos iguais ao mesmo tempo dividem uma única chamada.
  const chave = createHash('sha256').update(JSON.stringify([q, idioma, modo, context, trechos, process.env.ASK_MODEL_VERSION || ''])).digest('hex');
  const guardada = estado.cache.get(chave);
  if (guardada && guardada.expira > estado.now()) {
    res.status(200).json({ ...guardada.corpo, cached: true });
    return;
  }
  let pendente = estado.emCurso.get(chave);
  if (!pendente) {
    pendente = gerar().finally(() => estado.emCurso.delete(chave));
    estado.emCurso.set(chave, pendente);
  }
  const { status, corpo } = await pendente;
  if (status === 200) {
    estado.cache.set(chave, { corpo, expira: estado.now() + TTL_CACHE_MS });
    if (estado.cache.size > MAX_CACHE) estado.cache.delete(estado.cache.keys().next().value);
  }
  res.status(status).json(corpo);

  async function gerar() {
    // Orçamento global de 55s (< maxDuration 60s): nenhum provedor pode estourar o limite da função,
    // mesmo somando Modal + POST/SSE do Space no pior caso.
    const prazoFinal = Date.now() + 55000;
    const tentativas = [];
    // Ordem dos provedores: por padrão Modal -> Space. ASK_PRIMARY=hf_space inverte (Space primeiro, Modal de reserva);
    // o Space ganha um pouco mais de prazo quando é o primeiro, e a reserva usa o que sobrar do orçamento global.
    const spacePrimeiro = temSpace && String(process.env.ASK_PRIMARY || '').trim() === 'hf_space';
    const modalTimeout = temSpace ? 34000 : 50000;
    const tModal = { nome: 'modal', fn: () => chamarModal({ modalUrl, modalKey, modalSecret, modalBearer, q, context, trechos, idioma, timeoutMs: modalTimeout, deadline: prazoFinal }) };
    const tSpace = { nome: 'hf_space', fn: () => chamarSpace({ spaceUrl, token, q, context, trechos, idioma, timeoutMs: spacePrimeiro ? 24000 : 18000, deadline: prazoFinal }) };
    if (spacePrimeiro) { tentativas.push(tSpace); if (temModal) tentativas.push(tModal); }
    else { if (temModal) tentativas.push(tModal); if (temSpace) tentativas.push(tSpace); }

    // Tetos diários: o Space gasta cota de ZeroGPU e a reserva do Modal roda numa GPU paga. Sem teto, perguntas em série viravam conta.
    const tetos = { modal: limiteEnv('MODAL_ASK_DAILY_BUDGET', 15), hf_space: limiteEnv('HF_ASK_DAILY_BUDGET', 200) };
    let ultimoMotivo = 'upstream_failed';
    let semOrcamento = 0;
    for (const t of tentativas) {
      if (Date.now() > prazoFinal - 3000) break;
      if (!(await estado.orcamento[t.nome].consume(tetos[t.nome]))) { semOrcamento += 1; continue; }
      try {
        const out = await t.fn();
        if (!out || out.ok !== true || typeof out.answer !== 'string') continue;
        const answer = corrigirNomeDaFonte(citarFonteUnica(semFraseCortada(out.answer), trechos), trechos);
        const ver = verificarFidelidade({ pergunta: q, contexto: contextoFidelidade, trechos, resposta: answer, idioma });
        if (ver.ok) {
          return {
            status: 200,
            corpo: {
              ok: true,
              answer,
              model: out.model || process.env.ASK_MODEL_VERSION || 'Qwen3-30B-A3B-Instruct-2507',
              provider: t.nome,
              modo,
              fontes: ver.fontes,
            },
          };
        }
        ultimoMotivo = ver.motivo || 'rejected';
      } catch {
        /* tenta próximo provedor se disponível */
      }
    }

    if (semOrcamento === tentativas.length) return { status: 503, corpo: { ok: false, error: 'budget' } };
    if (ultimoMotivo === 'upstream_failed') return { status: 502, corpo: { ok: false, error: 'upstream_failed', motivo: ultimoMotivo } };
    return { status: 422, corpo: { ok: false, error: 'rejected', motivo: ultimoMotivo } };
  }
}

export const config = { maxDuration: 60 };
