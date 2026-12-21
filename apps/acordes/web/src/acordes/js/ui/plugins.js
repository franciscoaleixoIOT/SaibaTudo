// Tela Plugins: testador do motor CauxRubato (o mesmo núcleo de nucleo/audio/rubato.js) e inspetor de moduleinfo.json de bundle .vst3.
// Tudo no aparelho: o áudio é lido na memória, analisado e tocado por um endereço blob:; nada é enviado nem guardado.
import { ErroDeAnalise, MAX_ARQUIVO_MB, decodificarArquivo } from '../audio-analise.js';
import { anunciar, h, icon, trocar } from '../dom.js';
import { t, tl } from '../i18n/index.js';
import { PADROES_RUBATO, analisarRubato, codificarBpmFlCc, gerarSampleRubatoSintetico, gerarTempoMapMid, inspecionarManifestoVst3 } from '../nucleo/audio/rubato.js';
import { avisoEl } from './componentes.js';

const NS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
const TAXA_DEMO = 22050;
const L = 600; const A = 220; const ME = 36; const MD = 10; const MT = 10; const MB = 26;

/** WAV PCM 16 bits mono de um Float32Array (para o <audio> tocar o sample de demonstração). */
function wavDe(x, taxa) {
  const n = x.length; const b = new DataView(new ArrayBuffer(44 + n * 2));
  const s = (o, txt) => { for (let i = 0; i < txt.length; i++) b.setUint8(o + i, txt.charCodeAt(i)); };
  s(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); s(8, 'WAVE'); s(12, 'fmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, taxa, true); b.setUint32(28, taxa * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return new Blob([b], { type: 'audio/wav' });
}

const cartao = (rot, valor, id) => h('div', { class: 'pl-cartao' }, h('dt', null, rot), h('dd', { id }, valor));
const fmt = (v) => (Number.isFinite(v) && v > 0 ? v.toFixed(1) : '—');

function viewTestador() {
  const E = { x: null, taxa: 0, res: null, url: null, player: null, ctx: null, prox: 0, timer: null, op: { ...PADROES_RUBATO }, vez: 0 };
  const campos = {};
  const campoNum = (chave, rot, min, max, passo) => {
    const inp = h('input', { id: `pl-${chave}`, class: 'campo', type: 'number', min, max, step: passo, value: PADROES_RUBATO[chave], inputmode: 'decimal' });
    inp.addEventListener('change', () => { const v = Number(inp.value); if (Number.isFinite(v)) { E.op[chave] = v; reanalisar(); } });
    campos[chave] = inp;
    return h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, rot), inp);
  };
  const campoFaixa = (chave, rot) => {
    const out = h('output', { class: 'pl-saida' }, String(PADROES_RUBATO[chave]));
    const inp = h('input', { id: `pl-${chave}`, class: 'pl-faixa', type: 'range', min: '0', max: '1', step: '0.05', value: PADROES_RUBATO[chave] });
    inp.addEventListener('input', () => { out.textContent = inp.value; });
    inp.addEventListener('change', () => { E.op[chave] = Number(inp.value); reanalisar(); });
    return h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, rot, ' ', out), inp);
  };
  const recado = h('div', { class: 'pl-recado', role: 'status', 'aria-live': 'polite' });
  const svgBox = h('div', { class: 'pl-grafico' });
  const resumo = h('dl', { class: 'pl-resumo' });
  const playerBox = h('div', { class: 'pl-player' });
  const baixar = h('button', { type: 'button', class: 'btn btn-contorno', disabled: true, onClick: baixarMid }, icon('download', 18), t('plugins.baixar'));
  const clique = h('input', { type: 'checkbox', id: 'pl-clique', checked: true });
  clique.addEventListener('change', () => { if (!clique.checked) pararCliques(); else reposicionar(); });
  let cursor = null; let geom = null; let ccEl = null; let bpmEl = null;

  function pararCliques() { E.prox = 0; }
  function curvaBpm(s) {
    const pts = E.res?.pontos; if (!pts?.length) return 0;
    return pts[Math.max(0, Math.min(pts.length - 1, Math.round(s / 0.25)))].bpm;
  }
  function reposicionar() {
    const b = E.res?.batidasS ?? []; const cur = E.player?.currentTime ?? 0;
    let i = 0; while (i < b.length && b[i] < cur - 0.02) i++;
    E.prox = i;
  }
  function estalo(quando, forte) {
    const c = E.ctx; const o = c.createOscillator(); const g = c.createGain();
    o.frequency.value = forte ? 1568 : 1175; g.gain.setValueAtTime(0.0001, quando); g.gain.exponentialRampToValueAtTime(0.5, quando + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, quando + 0.06);
    o.connect(g); g.connect(c.destination); o.start(quando); o.stop(quando + 0.08);
  }
  function passo() {
    const p = E.player; if (!p) return;
    const cur = p.currentTime;
    if (cursor && geom) { const x = geom.x(cur); cursor.setAttribute('x1', x); cursor.setAttribute('x2', x); }
    const bpm = curvaBpm(cur);
    if (bpmEl) bpmEl.textContent = fmt(bpm);
    if (ccEl && bpm > 0) { const { msb, lsb } = codificarBpmFlCc(bpm); ccEl.textContent = `${msb} / ${lsb}`; }
    if (p.paused || !clique.checked || !E.ctx || !E.res) return;
    const b = E.res.batidasS;
    while (E.prox < b.length && b[E.prox] < cur + 0.25) {
      if (b[E.prox] >= cur - 0.02) estalo(E.ctx.currentTime + Math.max(0, (b[E.prox] - cur) / (p.playbackRate || 1)), E.prox % 4 === 0);
      E.prox++;
    }
  }
  function ligarPlayer() {
    const p = E.player;
    p.addEventListener('play', () => {
      try { E.ctx ??= new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(); E.ctx.resume?.(); } catch { E.ctx = null; }
      reposicionar();
    });
    p.addEventListener('seeked', reposicionar);
    p.addEventListener('ratechange', reposicionar);
    p.addEventListener('timeupdate', passo);
    clearInterval(E.timer); E.timer = setInterval(passo, 40);
  }
  function soltar() {
    clearInterval(E.timer); E.timer = null;
    if (E.player) { E.player.pause(); E.player.removeAttribute('src'); E.player.load?.(); }
    if (E.url) { URL.revokeObjectURL(E.url); E.url = null; }
    try { E.ctx?.close?.(); } catch { /* já fechado */ }
    E.ctx = null; E.player = null;
  }
  function desenhar() {
    const r = E.res; const dur = E.x.length / E.taxa;
    const bs = r.pontos.map((p) => p.bpm);
    const lo = Math.max(0, Math.floor((Math.min(...bs) - 8) / 10) * 10); const hi = Math.ceil((Math.max(...bs) + 8) / 10) * 10;
    const x = (s) => ME + ((L - ME - MD) * s) / dur; const y = (v) => MT + ((A - MT - MB) * (hi - v)) / (hi - lo || 1);
    geom = { x };
    const svg = sv('svg', { viewBox: `0 0 ${L} ${A}`, class: 'pl-svg', role: 'img', 'aria-label': t('plugins.graficoAria', { min: Math.round(r.bpmMinDet), max: Math.round(r.bpmMaxDet) }) });
    for (let v = lo; v <= hi; v += (hi - lo > 80 ? 20 : 10)) { svg.append(sv('line', { x1: ME, x2: L - MD, y1: y(v), y2: y(v), class: 'pl-grade' })); const tx = sv('text', { x: ME - 4, y: y(v) + 4, class: 'pl-eixo', 'text-anchor': 'end' }); tx.textContent = v; svg.append(tx); }
    const passoT = dur > 120 ? 30 : dur > 40 ? 10 : 5;
    for (let s = 0; s <= dur; s += passoT) { const tx = sv('text', { x: x(s), y: A - 8, class: 'pl-eixo', 'text-anchor': 'middle' }); tx.textContent = `${Math.round(s)}s`; svg.append(tx); }
    for (const [a, c] of r.fermatas) svg.append(sv('rect', { x: x(a), y: MT, width: Math.max(2, x(c) - x(a)), height: A - MT - MB, class: 'pl-fermata' }));
    svg.append(sv('polyline', { class: 'pl-curva', fill: 'none', points: r.pontos.map((p) => `${x(p.tempoS).toFixed(1)},${y(p.bpm).toFixed(1)}`).join(' ') }));
    for (const b of r.batidasS) svg.append(sv('line', { x1: x(b), x2: x(b), y1: A - MB, y2: A - MB - 5, class: 'pl-batida' }));
    cursor = sv('line', { x1: x(0), x2: x(0), y1: MT, y2: A - MB, class: 'pl-cursor' });
    svg.append(cursor);
    trocar(svgBox, svg, h('p', { class: 'mini mudo' }, h('span', { class: 'pl-leg-fermata', 'aria-hidden': 'true' }), ' ', t('plugins.legendaFermata')));
    bpmEl = h('span', { id: 'pl-bpm-ao-vivo' }, '—'); ccEl = h('span', { id: 'pl-cc' }, '—');
    trocar(resumo, cartao(t('plugins.resumo.medio'), fmt(r.bpmMedio), 'pl-medio'), cartao(t('plugins.resumo.min'), fmt(r.bpmMinDet), 'pl-min'), cartao(t('plugins.resumo.max'), fmt(r.bpmMaxDet), 'pl-max'),
      cartao(t('plugins.resumo.batidas'), String(r.batidasS.length), 'pl-batidas'), cartao(t('plugins.resumo.fermatas'), String(r.fermatas.length), 'pl-fermatas'),
      h('div', { class: 'pl-cartao' }, h('dt', null, t('plugins.resumo.aoVivo')), h('dd', null, bpmEl, ' · CC16/CC48 ', ccEl)));
    baixar.disabled = false;
    anunciar(t('plugins.pronto', { medio: Math.round(r.bpmMedio), n: r.fermatas.length }));
  }
  function analisar() {
    const minha = ++E.vez;
    trocar(recado, t('plugins.analisando'));
    setTimeout(() => {
      if (minha !== E.vez) return;
      try { E.res = analisarRubato(E.x, E.taxa, E.op); } catch { trocar(recado, avisoEl(t('plugins.erroAnalise'), { erro: true })); return; }
      if (!E.res.pontos.length) { trocar(recado, avisoEl(t('plugins.semResultado'), { erro: true })); return; }
      trocar(recado); desenhar(); reposicionar();
    }, 20);
  }
  function reanalisar() { if (E.x) analisar(); }
  function carregar(x, taxa, blob, nome) {
    soltar();
    E.x = x; E.taxa = taxa; E.url = URL.createObjectURL(blob);
    E.player = h('audio', { class: 'pl-audio', controls: '', preload: 'metadata', src: E.url, 'aria-label': t('plugins.player', { nome }) });
    trocar(playerBox, h('p', { class: 'mini mudo' }, nome), E.player);
    ligarPlayer();
    analisar();
  }
  function demo() { const x = gerarSampleRubatoSintetico(TAXA_DEMO); carregar(x, TAXA_DEMO, wavDe(x, TAXA_DEMO), t('plugins.nomeDemo')); }
  async function arquivo(f) {
    trocar(recado, t('plugins.lendo'));
    try {
      const { amostras, taxa } = await decodificarArquivo(f);
      carregar(amostras, taxa, f, String(f.name ?? '').slice(0, 80));
    } catch (e) { trocar(recado, avisoEl(t(e instanceof ErroDeAnalise && e.codigo === 'grande' ? 'plugins.erroGrande' : 'plugins.erroAudio', { mb: MAX_ARQUIVO_MB }), { erro: true })); }
  }
  function baixarMid() {
    if (!E.res) return;
    const url = URL.createObjectURL(new Blob([gerarTempoMapMid(E.res.pontos, 480)], { type: 'audio/midi' }));
    const a = h('a', { href: url, download: 'caux-rubato-tempo-map.mid' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const entrada = h('input', { id: 'pl-arquivo', class: 'campo', type: 'file', accept: 'audio/*,.mp3,.wav,.m4a,.ogg', 'aria-describedby': 'pl-arquivo-ajuda' });
  entrada.addEventListener('change', () => { const f = entrada.files?.[0]; if (f) arquivo(f); entrada.value = ''; });
  const node = h('section', { class: 'secao' },
    h('h2', null, t('plugins.motor.titulo')), h('p', null, t('plugins.motor.texto')),
    h('div', { class: 'pl-acoes' }, h('button', { type: 'button', id: 'pl-demo', class: 'btn btn-primario', onClick: demo }, icon('play', 18), t('plugins.demo'))),
    h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('plugins.arquivo')), entrada, h('span', { class: 'ajuda-campo', id: 'pl-arquivo-ajuda' }, t('plugins.arquivoAjuda', { mb: MAX_ARQUIVO_MB }))),
    h('div', { class: 'pl-params' }, campoNum('bpmMin', t('plugins.param.bpmMin'), 20, 300, 1), campoNum('bpmMax', t('plugins.param.bpmMax'), 20, 300, 1),
      campoFaixa('sensibilidade', t('plugins.param.sensibilidade')), campoFaixa('travaOitava', t('plugins.param.travaOitava')), campoNum('limiarFermataS', t('plugins.param.limiarFermata'), 0.3, 10, 0.1)),
    recado, svgBox, playerBox,
    h('label', { class: 'chave' }, clique, h('span', null, h('strong', null, t('plugins.clique')), h('span', { class: 'ajuda-campo' }, t('plugins.cliqueAjuda')))),
    resumo, h('div', { class: 'pl-acoes' }, baixar), h('p', { class: 'mini mudo' }, t('plugins.baixarAjuda')));
  return { node, soltar };
}

function viewInspetor() {
  const saida = h('div', { class: 'pl-saida-insp', role: 'status', 'aria-live': 'polite' });
  const par = (rot, val) => h('div', { class: 'pl-cartao' }, h('dt', null, rot), h('dd', null, val || '—'));
  async function ler(f) {
    if (f.size > 400000) { trocar(saida, avisoEl(t('plugins.insp.erro.grande'), { erro: true })); return; }
    let txt = '';
    try { txt = await f.text(); } catch { /* cai em vazio */ }
    const r = inspecionarManifestoVst3(txt);
    if (!r.ok) { trocar(saida, avisoEl(t(`plugins.insp.erro.${r.erro}`), { erro: true })); return; }
    trocar(saida,
      h('dl', { class: 'pl-resumo' }, par(t('plugins.insp.nome'), r.nome), par(t('plugins.insp.versao'), r.versao), par(t('plugins.insp.fabricante'), r.fabricante), par(t('plugins.insp.subcategorias'), r.categorias.join(', '))),
      h('h3', null, t('plugins.insp.classes')),
      h('ul', { class: 'lista-pontos' }, r.classes.map((c) => h('li', null, `${c.nome} — ${c.categoria}${c.subcategorias.length ? ` (${c.subcategorias.join(', ')})` : ''}`))),
      h('h3', null, t('plugins.insp.diagnostico')),
      r.avisos.length ? r.avisos.map((a) => avisoEl(t(`plugins.insp.aviso.${a}`))) : avisoEl(t('plugins.insp.tudoOk')));
  }
  const entrada = h('input', { id: 'pl-manifesto', class: 'campo', type: 'file', accept: '.json,application/json' });
  entrada.addEventListener('change', () => { const f = entrada.files?.[0]; if (f) ler(f); entrada.value = ''; });
  return h('section', { class: 'secao' },
    h('h2', null, t('plugins.insp.titulo')), h('p', null, t('plugins.insp.texto')),
    h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('plugins.insp.arquivo')), entrada, h('span', { class: 'ajuda-campo' }, t('plugins.insp.arquivoAjuda'))),
    saida,
    h('h3', null, t('plugins.fl.titulo')), h('ol', { class: 'lista-pontos' }, tl('plugins.fl.passos').map((p) => h('li', null, p))),
    avisoEl(t('plugins.honesto')));
}

export function viewPlugins() {
  const teste = viewTestador();
  const node = h('div', { class: 'tela-corpo' },
    h('h1', { class: 'titulo-pagina', id: 'titulo-pagina', tabindex: '-1' }, t('plugins.titulo')),
    h('p', { class: 'sub-pagina' }, t('plugins.sub')), teste.node, viewInspetor());
  return { titulo: t('plugins.titulo'), node, aoSair: teste.soltar };
}
