// Motor de rubato (CauxRubato): STFT, fluxo espectral multibanda, tempograma multirresolução em log2(BPM), Viterbi com trava de oitava,
// fermatas, batidas, Tempo Map MIDI (Format 0), CC de 14 bits e leitura de moduleinfo.json de bundle .vst3. Núcleo puro: sem DOM, sem rede.
import { criarFFT, janelaHann } from './fft.js';

export const PADROES_RUBATO = Object.freeze({ bpmMin: 35, bpmMax: 220, sensibilidade: 0.65, travaOitava: 0.8, limiarFermataS: 1.2 });

const QUADROS_POR_S = 100; // o envelope de onsets é amostrado a 100 Hz (hop de ~10 ms)
const PASSO_TEMPO_S = 0.25; // um ponto da curva de BPM a cada 250 ms
const JANELAS_S = [3, 6]; // multirresolução do tempograma
const BANDAS_HZ = [40, 200, 800, 3200, 9000];
const lim = (x, a, b) => (x < a ? a : x > b ? b : x);
const num = (v, pad, a, b) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? lim(Number(v), a, b) : pad);

/** Opções saneadas (qualquer lixo volta ao padrão; bpmMin < bpmMax sempre). */
export function normalizarOpcoes(op = {}) {
  const o = op && typeof op === 'object' ? op : {};
  let bpmMin = num(o.bpmMin, PADROES_RUBATO.bpmMin, 20, 300);
  let bpmMax = num(o.bpmMax, PADROES_RUBATO.bpmMax, 20, 300);
  if (bpmMax < bpmMin * 1.25) { bpmMax = Math.min(300, bpmMin * 1.25); if (bpmMax < bpmMin * 1.25) bpmMin = bpmMax / 1.25; }
  return { bpmMin, bpmMax, sensibilidade: num(o.sensibilidade, PADROES_RUBATO.sensibilidade, 0, 1), travaOitava: num(o.travaOitava, PADROES_RUBATO.travaOitava, 0, 1), limiarFermataS: num(o.limiarFermataS, PADROES_RUBATO.limiarFermataS, 0.3, 10) };
}

/** Envelope de onsets a 100 Hz: fluxo espectral positivo de log-magnitude em 4 bandas, com normalização adaptativa. */
function envelopeDeOnsets(x, taxa) {
  const n = 1 << Math.max(8, Math.min(12, Math.round(Math.log2(taxa * 0.046))));
  const hop = Math.max(1, Math.round(taxa / QUADROS_POR_S));
  const quadros = Math.max(0, Math.floor((x.length - n) / hop) + 1);
  const fft = criarFFT(n);
  const w = janelaHann(n);
  const bin = (hz) => lim(Math.round((hz * n) / taxa), 1, n / 2);
  const bordas = BANDAS_HZ.map(bin).filter((b, i, a) => i === 0 || b > a[i - 1]);
  const nb = bordas.length - 1;
  if (nb < 1 || quadros < 8) return { o: new Float64Array(0), hop };
  const re = new Float64Array(n); const im = new Float64Array(n);
  let anterior = null;
  const fluxo = Array.from({ length: nb }, () => new Float64Array(quadros));
  for (let q = 0; q < quadros; q++) {
    const base = q * hop;
    for (let i = 0; i < n; i++) { re[i] = x[base + i] * w[i]; im[i] = 0; }
    fft.transformar(re, im);
    const atual = new Float64Array(n / 2 + 1);
    for (let k = 0; k <= n / 2; k++) atual[k] = Math.log1p(60 * Math.hypot(re[k], im[k]) / n * 8);
    if (anterior) for (let b = 0; b < nb; b++) { let s = 0; for (let k = bordas[b]; k < bordas[b + 1]; k++) { const d = atual[k] - anterior[k]; if (d > 0) s += d; } fluxo[b][q] = s / (bordas[b + 1] - bordas[b]); }
    anterior = atual;
  }
  // por banda: tira a média móvel (~0,6 s) e divide pelo desvio global; soma as bandas
  const o = new Float64Array(quadros);
  const meia = Math.round(0.3 * QUADROS_POR_S);
  for (let b = 0; b < nb; b++) {
    const f = fluxo[b];
    const acc = new Float64Array(quadros + 1);
    for (let q = 0; q < quadros; q++) acc[q + 1] = acc[q] + f[q];
    const r = new Float64Array(quadros);
    let s2 = 0;
    for (let q = 0; q < quadros; q++) { const a = Math.max(0, q - meia); const c = Math.min(quadros, q + meia + 1); r[q] = Math.max(0, f[q] - (acc[c] - acc[a]) / (c - a)); s2 += r[q] * r[q]; }
    const dp = Math.sqrt(s2 / quadros);
    if (dp > 1e-9) for (let q = 0; q < quadros; q++) o[q] += r[q] / dp;
  }
  // suaviza (3 pontos) para o pico cair entre quadros sem perder a fase
  const s = new Float64Array(quadros);
  for (let q = 0; q < quadros; q++) s[q] = 0.25 * o[Math.max(0, q - 1)] + 0.5 * o[q] + 0.25 * o[Math.min(quadros - 1, q + 1)];
  return { o: s, hop };
}

const interp = (a, p) => { const i = Math.floor(p); if (i < 0 || i + 1 >= a.length) return 0; const f = p - i; return a[i] * (1 - f) + a[i + 1] * f; };

function percentil(a, p) {
  const c = Float64Array.from(a).sort();
  return c.length ? c[Math.min(c.length - 1, Math.floor(p * c.length))] : 0;
}

/**
 * Analisa o rubato de um áudio mono. Devolve a curva de BPM, as batidas, as fermatas e as estatísticas.
 * @param {Float32Array|Float64Array} amostras
 * @param {number} taxa Hz
 * @param {object} [op] ver PADROES_RUBATO
 */
export function analisarRubato(amostras, taxa, op = {}) {
  const P = normalizarOpcoes(op);
  const vazio = { pontos: [], batidasS: [], bpmMedio: 0, bpmMinDet: 0, bpmMaxDet: 0, fermatas: [] };
  if (!amostras || !(taxa >= 4000) || amostras.length < taxa) return vazio;
  const { o, hop } = envelopeDeOnsets(amostras, taxa);
  const fps = taxa / hop;
  const nq = o.length;
  if (nq < 8 * QUADROS_POR_S / 10) return vazio;
  // grade de BPM em log2
  const oit = Math.log2(P.bpmMax / P.bpmMin);
  const nbins = Math.max(24, Math.min(96, Math.round(oit * 36)));
  const lbpm = (b) => Math.log2(P.bpmMin) + (oit * b) / (nbins - 1);
  const bpmDe = (b) => 2 ** lbpm(b);
  const binsPorOitava = (nbins - 1) / oit;
  const nt = Math.max(1, Math.floor((nq / fps) / PASSO_TEMPO_S));
  const col = Array.from({ length: nt }, () => new Float64Array(nbins));
  const forca = new Float64Array(nt);
  for (const dur of JANELAS_S) {
    const wq = Math.round(dur * fps);
    const wh = janelaHann(wq);
    for (let k = 0; k < nt; k++) {
      const c = Math.round(k * PASSO_TEMPO_S * fps);
      const ini = c - (wq >> 1);
      const bruto = new Float64Array(nbins);
      let e = 0;
      for (let b = 0; b < nbins; b++) {
        const per = (60 / bpmDe(b)) * fps;
        let s = 0;
        for (let m = 0; m < 3; m++) {
          const lag = per * (1 << m);
          if (lag > wq * 0.75) break;
          let a = 0;
          for (let j = 0; j < wq; j++) { const q = ini + j; if (q < 0 || q >= nq) continue; const v = o[q]; if (v > 0) a += wh[j] * v * interp(o, q + lag); }
          s += a / (1 << m) ** 0.5;
        }
        bruto[b] = s; e += s;
      }
      let mx = 0; for (let b = 0; b < nbins; b++) if (bruto[b] > mx) mx = bruto[b];
      if (mx > 1e-9) { for (let b = 0; b < nbins; b++) col[k][b] += bruto[b] / mx; forca[k] += mx; }
    }
  }
  // normaliza coluna e aplica o prior perceptivo (centro ~110 BPM, ±0,9 oitava)
  const pico = Math.max(1e-9, percentil(forca, 0.9));
  const emis = [];
  for (let k = 0; k < nt; k++) {
    const e = new Float64Array(nbins);
    const ativo = forca[k] > 0.02 * pico;
    let mx = 0; for (let b = 0; b < nbins; b++) if (col[k][b] > mx) mx = col[k][b];
    for (let b = 0; b < nbins; b++) {
      const s = ativo && mx > 0 ? col[k][b] / mx : 0.5;
      const d = lbpm(b) - Math.log2(110);
      e[b] = Math.log(0.04 + s) - 0.35 * (d / 0.9) ** 2;
    }
    emis.push({ e, ativo, mx });
  }
  // Viterbi: custo quadrático por salto (limitado) + penalidade extra para saltos de ±1 oitava
  const sigma = 1 + 4 * P.sensibilidade;
  const cap = 6;
  const trans = new Float64Array(2 * nbins + 1);
  for (let d = -nbins; d <= nbins; d++) {
    let c = Math.min(cap, 0.5 * (d / (sigma * nbins / 40)) ** 2);
    if (Math.abs(Math.abs(d) - binsPorOitava) < 0.18 * binsPorOitava) c = cap + 9 * P.travaOitava;
    trans[d + nbins] = -c;
  }
  let delta = Float64Array.from(emis[0].e);
  const volta = [];
  for (let k = 1; k < nt; k++) {
    const nd = new Float64Array(nbins); const ant = new Int16Array(nbins);
    for (let b = 0; b < nbins; b++) {
      let melhor = -Infinity; let bi = b;
      for (let a = 0; a < nbins; a++) { const v = delta[a] + trans[b - a + nbins]; if (v > melhor) { melhor = v; bi = a; } }
      nd[b] = melhor + emis[k].e[b]; ant[b] = bi;
    }
    delta = nd; volta.push(ant);
  }
  const caminho = new Int16Array(nt);
  let ult = 0; for (let b = 1; b < nbins; b++) if (delta[b] > delta[ult]) ult = b;
  caminho[nt - 1] = ult;
  for (let k = nt - 1; k > 0; k--) caminho[k - 1] = volta[k - 1][caminho[k]];
  // BPM refinado por interpolação parabólica da coluna ao redor do bin escolhido
  const bpmK = new Float64Array(nt); const conf = new Float64Array(nt);
  for (let k = 0; k < nt; k++) {
    const b = caminho[k]; const y = col[k];
    let fr = 0;
    if (b > 0 && b < nbins - 1) { const den = y[b - 1] - 2 * y[b] + y[b + 1]; if (den < -1e-9) fr = lim(0.5 * (y[b - 1] - y[b + 1]) / den, -0.5, 0.5); }
    bpmK[k] = 2 ** (lbpm(b) + (fr * oit) / (nbins - 1));
    let med = 0; for (let i = 0; i < nbins; i++) med += y[i]; med /= nbins;
    conf[k] = emis[k].ativo ? lim((y[b] - med) / Math.max(1e-9, emis[k].mx - med), 0, 1) : 0;
  }
  // onsets relevantes e fermatas
  const lim95 = percentil(o, 0.95);
  const onsets = [];
  for (let q = 3; q < nq - 3; q++) {
    const v = o[q];
    if (v > 0.2 * lim95 && v >= o[q - 1] && v > o[q + 1] && v >= o[q - 2] && v >= o[q + 2] && (!onsets.length || q - onsets[onsets.length - 1] > 0.12 * fps)) onsets.push(q);
  }
  const periodoEm = (s) => 60 / bpmK[lim(Math.round(s / PASSO_TEMPO_S), 0, nt - 1)];
  const fermatas = [];
  for (let i = 0; i + 1 < onsets.length; i++) {
    const a = onsets[i] / fps; const c = onsets[i + 1] / fps;
    if (c - a > P.limiarFermataS && c - a > 1.6 * periodoEm(a)) fermatas.push([a, c]);
  }
  const dentro = (s) => fermatas.some(([a, c]) => s >= a && s <= c);
  const pontos = [];
  for (let k = 0; k < nt; k++) { const tempoS = k * PASSO_TEMPO_S; pontos.push({ tempoS, bpm: bpmK[k], confianca: conf[k], emFermata: dentro(tempoS) }); }
  // batidas: programação dinâmica (acumula o onset e penaliza desvio do período da curva)
  const C = new Float64Array(nq); const pai = new Int32Array(nq).fill(-1);
  for (let q = 0; q < nq; q++) {
    const per = periodoEm(q / fps) * fps;
    let m = 0; let p = -1;
    for (let l = Math.round(per * 0.6); l <= Math.round(per * 1.7); l++) {
      const j = q - l; if (j < 0) break;
      const v = C[j] - 40 * Math.log(l / per) ** 2;
      if (v > m || p < 0) { m = Math.max(m, v); if (v >= m) p = j; }
    }
    C[q] = o[q] + (p >= 0 ? Math.max(0, C[p] - 40 * Math.log((q - p) / per) ** 2) : 0);
    pai[q] = p;
  }
  let fim = nq - 1; for (let q = Math.max(0, nq - Math.round(2.5 * fps)); q < nq; q++) if (C[q] > C[fim] || fim === nq - 1 && q === Math.max(0, nq - Math.round(2.5 * fps))) fim = q;
  const bq = [];
  for (let q = fim; q >= 0; q = pai[q]) { bq.push(q); if (pai[q] < 0) break; }
  bq.reverse();
  const batidasS = [];
  for (const q of bq) {
    const s = q / fps;
    if (o[q] < 0.05 * lim95 && !onsets.some((u) => Math.abs(u - q) <= 3)) continue;
    const f = fermatas.find(([a, c]) => s > a + 0.35 * periodoEm(a) && s < c - 0.35 * periodoEm(c));
    if (!f) batidasS.push(+s.toFixed(3));
  }
  const uteis = pontos.filter((p) => !p.emFermata && p.confianca > 0.05).map((p) => p.bpm);
  const base = uteis.length ? uteis : pontos.map((p) => p.bpm);
  const bpmMedio = base.reduce((s, v) => s + v, 0) / (base.length || 1);
  return { pontos, batidasS, bpmMedio, bpmMinDet: base.length ? Math.min(...base) : 0, bpmMaxDet: base.length ? Math.max(...base) : 0, fermatas };
}

// ---------- MIDI ----------
const vlq = (v) => { const b = [v & 0x7f]; while ((v >>= 7) > 0) b.unshift((v & 0x7f) | 0x80); return b; };

/** Standard MIDI File Format 0 com um evento FF 51 03 (tempo) por mudança relevante de BPM e FF 2F 00 no fim. */
export function gerarTempoMapMid(pontos, ppqn = 480) {
  const ppq = Number.isInteger(ppqn) && ppqn > 0 && ppqn < 32768 ? ppqn : 480;
  const lista = (Array.isArray(pontos) ? pontos : []).filter((p) => p && Number.isFinite(p.bpm) && Number.isFinite(p.tempoS)).sort((a, b) => a.tempoS - b.tempoS);
  const corpo = [];
  let tick = 0; let ultimoTick = 0; let efetivo = 0; let tAnt = lista.length ? lista[0].tempoS : 0;
  const emitir = (bpm) => { const us = Math.round(6e7 / lim(bpm, 20, 300)); corpo.push(...vlq(tick - ultimoTick), 0xff, 0x51, 0x03, (us >> 16) & 255, (us >> 8) & 255, us & 255); ultimoTick = tick; efetivo = 60e6 / us; };
  if (!lista.length) emitir(120);
  for (const p of lista) {
    if (efetivo) tick += Math.round((p.tempoS - tAnt) * (efetivo / 60) * ppq);
    tAnt = p.tempoS;
    if (!efetivo || Math.abs(p.bpm - efetivo) >= 0.5) emitir(p.bpm);
  }
  corpo.push(...vlq(0), 0xff, 0x2f, 0x00);
  const n = corpo.length;
  return Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (ppq >> 8) & 255, ppq & 255, 0x4d, 0x54, 0x72, 0x6b, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...corpo]);
}

const CC_MIN = 20; const CC_MAX = 300;
/** BPM (20..300) em dois CCs de 7 bits: CC 16 (MSB) e CC 48 (LSB). */
export function codificarBpmFlCc(bpm) {
  const v = Math.round(((lim(Number(bpm) || CC_MIN, CC_MIN, CC_MAX) - CC_MIN) / (CC_MAX - CC_MIN)) * 16383);
  return { msb: v >> 7, lsb: v & 127 };
}
export function decodificarBpmFlCc(msb, lsb) {
  return CC_MIN + ((lim(msb | 0, 0, 127) * 128 + lim(lsb | 0, 0, 127)) / 16383) * (CC_MAX - CC_MIN);
}

// ---------- bundle .vst3 ----------
const MAX_MANIFESTO = 400000;
const txt = (v, max = 120) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, max) : '');

/**
 * Lê o texto de um moduleinfo.json de bundle .vst3. Devolve { ok:true, nome, versao, fabricante, categorias, classes, ehInstrumento, ehEfeito,
 * temAudioModule, avisos } ou { ok:false, erro: 'vazio'|'grande'|'json'|'formato' }. `avisos` são códigos para a tela traduzir.
 */
export function inspecionarManifestoVst3(textoJson) {
  if (typeof textoJson !== 'string' || !textoJson.trim()) return { ok: false, erro: 'vazio' };
  if (textoJson.length > MAX_MANIFESTO) return { ok: false, erro: 'grande' };
  let j;
  try { j = JSON.parse(textoJson.replace(/^\uFEFF/, '')); } catch { return { ok: false, erro: 'json' }; }
  if (!j || typeof j !== 'object' || Array.isArray(j) || (!Array.isArray(j.Classes) && typeof j.Name !== 'string')) return { ok: false, erro: 'formato' };
  const fab = j['Factory Info'] && typeof j['Factory Info'] === 'object' ? j['Factory Info'] : {};
  const classes = (Array.isArray(j.Classes) ? j.Classes.slice(0, 64) : []).filter((c) => c && typeof c === 'object').map((c) => ({
    nome: txt(c.Name), categoria: txt(c.Category), versao: txt(c.Version, 40), fabricante: txt(c.Vendor),
    subcategorias: (Array.isArray(c['Sub Categories']) ? c['Sub Categories'] : []).map((s) => txt(s, 40)).filter(Boolean).slice(0, 16)
  }));
  const categorias = [...new Set(classes.flatMap((c) => c.subcategorias))];
  const audio = classes.filter((c) => c.categoria === 'Audio Module Class');
  const ehInstrumento = categorias.includes('Instrument');
  const ehEfeito = categorias.includes('Fx');
  const avisos = [];
  if (!classes.length) avisos.push('semClasses');
  else if (!audio.length) avisos.push('semAudioModule');
  if (audio.length && !ehInstrumento && !ehEfeito) avisos.push('semCategoria');
  if (audio.length && !ehInstrumento) avisos.push('semInstrumento');
  const fl = Array.isArray(j.Compatibility) ? j.Compatibility.length : 0;
  return {
    ok: true, nome: txt(j.Name) || audio[0]?.nome || classes[0]?.nome || '', versao: txt(j.Version, 40) || audio[0]?.versao || '',
    fabricante: txt(fab.Vendor) || audio[0]?.fabricante || '', classes, categorias, ehInstrumento, ehEfeito, temAudioModule: audio.length > 0, compativeis: fl, avisos
  };
}

// ---------- sample sintético ----------
/** Tempo (BPM) do sample: 120 fixo, ritardando linear até 72 (-40%), fermata, acelerando até 116. */
export function batidasDoSampleRubato() {
  const bpmAt = (t) => (t < 4 ? 120 : t < 16 ? 120 - 48 * ((t - 4) / 12) : t < 18 ? 72 : 72 + 44 * Math.min(1, (t - 18 - FERMATA_S) / 14));
  const batidas = []; let t = 0.3; let fermata = null;
  while (t < 36 + FERMATA_S) {
    batidas.push(t);
    let passo = 60 / bpmAt(t > 18 + FERMATA_S ? t : Math.min(t, 18));
    if (!fermata && t + passo > 18) { passo += FERMATA_S; fermata = [t, t + passo]; }
    t += passo;
  }
  return { batidas, fermata };
}
const FERMATA_S = 1.8;

/** Piano/pulso sintético com rubato extremo, para testar com um clique. Float32Array mono. */
export function gerarSampleRubatoSintetico(taxa = 22050) {
  const { batidas } = batidasDoSampleRubato();
  const dur = batidas[batidas.length - 1] + 1.5;
  const y = new Float32Array(Math.round(dur * taxa));
  let rng = 12345;
  batidas.forEach((tb, i) => {
    const i0 = Math.round(tb * taxa);
    const notas = i % 4 === 0 ? [130.8, 261.6, 329.6, 392] : [261.6, 329.6, 392];
    const nn = Math.min(y.length - i0, Math.round(0.45 * taxa));
    for (let k = 0; k < nn; k++) {
      const ts = k / taxa; const env = Math.min(1, ts / 0.003) * Math.exp(-ts / 0.14);
      let s = 0;
      for (const f of notas) for (let h = 1; h <= 3; h++) s += Math.sin(2 * Math.PI * f * h * ts) / h;
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      const ruido = ts < 0.012 ? ((rng / 4294967296) - 0.5) * 3 : 0;
      y[i0 + k] += 0.12 * env * s + 0.2 * ruido * Math.exp(-ts / 0.004);
    }
  });
  return y;
}
