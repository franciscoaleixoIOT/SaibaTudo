// Diagrama de acorde em SVG, para qualquer número de cordas. Duas etapas: `descreverDiagrama` (pura, sem DOM: lista de formas com
// coordenadas e classes, testada no Node) e `svgDoDiagrama` (cria os elementos). As cores vêm das classes (css/app.css): a CSP do site
// não permite estilo embutido. `textoAlternativo` monta a descrição lida por leitores de tela.
import { graveDaOrdem } from './nucleo/afinacao.js';
import { comGrafiaDe, mod12, notaDeMidi } from './nucleo/notas.js';
import { digitar } from './nucleo/posicoes.js';

const ALTURA_CASA = 30;
const TOPO = 34;
const ESQUERDA = 34;
const DIREITA = 16;

/**
 * Monta uma posição desenhável a partir das casas (para o banco do usuário e para "que acorde é este?"), no formato do gerador.
 * `acorde` (opcional) dá o grau de cada nota; sem ele, as notas saem só com o nome.
 */
export function posicaoDeCasas(afinacao, casas, { capo = 0, acorde = null } = {}) {
  const dig = digitar(casas) ?? { dedos: casas.map(() => 0), pestanas: [], nDedos: 0 };
  const presas = casas.filter((f) => f > 0);
  const topo = presas.length ? Math.max(...presas) : 0;
  const m = presas.length ? Math.min(...presas) : 0;
  const tomDoPc = new Map((acorde?.tons ?? []).map((tom) => [tom.pc, tom]));
  let baixoMidi = Infinity;
  const notas = casas.map((f, i) => {
    if (f < 0) return null;
    baixoMidi = Math.min(baixoMidi, graveDaOrdem(afinacao.ordens[i]) + capo + f);
    return afinacao.ordens[i].notas.map((nota) => {
      const midi = nota.midi + capo + f;
      const tom = tomDoPc.get(mod12(midi));
      return { midi, pc: mod12(midi), rotulo: tom?.rotulo ?? null, papel: tom?.papel ?? null, nota: tom ? comGrafiaDe(midi, tom.nota) : notaDeMidi(midi) };
    });
  });
  return { casas: casas.slice(), dedos: dig.dedos, pestanas: dig.pestanas, nDedos: dig.nDedos, inicio: topo <= 5 ? 1 : m, fim: topo, notas, baixoPc: Number.isFinite(baixoMidi) ? mod12(baixoMidi) : null };
}

/** Notas (MIDI) que soam, da ordem mais grave do braço para a mais aguda: a ordem do rasgueado. */
export const midisDaPosicao = (posicao) => posicao.notas.flatMap((lista) => (lista ? lista.map((x) => x.midi) : []));

/**
 * Descrição do desenho. `rotulos`: 'notas' | 'graus' | 'nada' (linha embaixo das cordas); `nomeNota(nota)` devolve o nome no idioma;
 * `rotuloCasa(n)` o texto da casa inicial quando o desenho não começa na pestana ("5ª"); `canhoto` espelha as cordas.
 * @returns {{ largura: number, altura: number, formas: { tag: string, classe: string, attrs: Record<string, number|string>, texto?: string }[] }}
 */
export function descreverDiagrama(posicao, afinacao, { rotulos = 'notas', nomeNota = (n) => String(n.pc), rotuloCasa = (n) => String(n), canhoto = false, capo = 0 } = {}) {
  const n = posicao.casas.length;
  const esp = n <= 6 ? 26 : n <= 8 ? 22 : n <= 12 ? 18 : 14;
  const linhas = Math.max(4, posicao.fim - posicao.inicio + 1);
  const x = (i) => ESQUERDA + (canhoto ? n - 1 - i : i) * esp;
  const yCasa = (casa) => TOPO + (casa - posicao.inicio + 0.5) * ALTURA_CASA;
  const base = TOPO + linhas * ALTURA_CASA;
  const raio = esp >= 22 ? 9 : esp >= 18 ? 7.5 : 6;
  const formas = [];
  const por = (tag, classe, attrs, texto) => formas.push(texto === undefined ? { tag, classe, attrs } : { tag, classe, attrs, texto });
  const x0 = Math.min(x(0), x(n - 1));
  const x1 = Math.max(x(0), x(n - 1));

  // trastes e pestana (ou capotraste)
  for (let k = 0; k <= linhas; k++) por('line', 'dg-traste', { x1: x0, y1: TOPO + k * ALTURA_CASA, x2: x1, y2: TOPO + k * ALTURA_CASA });
  if (posicao.inicio === 1) por('rect', capo > 0 ? 'dg-pestana dg-capo' : 'dg-pestana', { x: x0 - 1.5, y: TOPO - 5, width: x1 - x0 + 3, height: 6, rx: 1.5 });
  else por('text', 'dg-casa', { x: x0 - 10, y: TOPO + ALTURA_CASA / 2 + 4, 'text-anchor': 'end' }, rotuloCasa(posicao.inicio));
  // cordas (as de uma ordem dupla ou tripla saem lado a lado)
  afinacao.ordens.forEach((ordem, i) => {
    const k = ordem.notas.length;
    const desvios = k === 1 ? [0] : k === 2 ? [-2, 2] : [-3, 0, 3];
    for (const d of desvios) por('line', 'dg-corda', { x1: x(i) + d, y1: TOPO, x2: x(i) + d, y2: base });
  });
  // pestanas de dedo
  for (const p of posicao.pestanas) {
    const a = Math.min(x(p.de), x(p.ate));
    const b = Math.max(x(p.de), x(p.ate));
    por('rect', 'dg-barra', { x: a - raio, y: yCasa(p.casa) - raio, width: b - a + 2 * raio, height: 2 * raio, rx: raio });
    por('text', 'dg-num', { x: canhoto ? b : a, y: yCasa(p.casa) + 3.5, 'text-anchor': 'middle' }, String(p.dedo));
  }
  const naPestana = (i) => posicao.pestanas.some((p) => posicao.casas[i] === p.casa && i >= p.de && i <= p.ate && posicao.dedos[i] === p.dedo);
  // cordas soltas, abafadas e dedos
  posicao.casas.forEach((f, i) => {
    const tonica = f >= 0 && posicao.notas[i]?.some((nota) => nota.papel === 'tonica');
    if (f < 0) {
      const c = 4.5;
      por('path', 'dg-muda', { d: `M${x(i) - c} ${TOPO - 20 - c}L${x(i) + c} ${TOPO - 20 + c}M${x(i) + c} ${TOPO - 20 - c}L${x(i) - c} ${TOPO - 20 + c}` });
    } else if (f === 0) {
      por('circle', tonica ? 'dg-solta dg-tonica' : 'dg-solta', { cx: x(i), cy: TOPO - 20, r: 5 });
    } else if (!naPestana(i)) {
      por('circle', tonica ? 'dg-dedo dg-tonica' : 'dg-dedo', { cx: x(i), cy: yCasa(f), r: raio });
      if (posicao.dedos[i] > 0) por('text', tonica ? 'dg-num dg-num-tonica' : 'dg-num', { x: x(i), y: yCasa(f) + 3.5, 'text-anchor': 'middle' }, String(posicao.dedos[i]));
    }
  });
  // nomes das notas ou graus embaixo de cada corda (em duas alturas quando não cabem lado a lado)
  let altura = base + 10;
  if (rotulos !== 'nada') {
    const textos = posicao.casas.map((f, i) => {
      if (f < 0 || !posicao.notas[i]) return null;
      const vistos = [];
      for (const nota of posicao.notas[i]) { const s = rotulos === 'graus' ? (nota.rotulo ?? '?') : nomeNota(nota.nota); if (!vistos.includes(s)) vistos.push(s); }
      return { texto: vistos.join('+'), tonica: posicao.notas[i].some((nota) => nota.papel === 'tonica') };
    });
    const maior = Math.max(0, ...textos.map((r) => (r ? r.texto.length : 0)));
    const alternar = maior * 5.6 > esp - 2;
    textos.forEach((r, i) => {
      if (!r) return;
      const ordemVisual = canhoto ? n - 1 - i : i;
      por('text', r.tonica ? 'dg-rot dg-rot-tonica' : 'dg-rot', { x: x(i), y: base + 16 + (alternar && ordemVisual % 2 ? 12 : 0), 'text-anchor': 'middle' }, r.texto);
    });
    altura = base + 22 + (alternar ? 12 : 0);
  }
  return { largura: ESQUERDA + (n - 1) * esp + DIREITA, altura, formas };
}

const NS = 'http://www.w3.org/2000/svg';

/** Cria o <svg> (role="img" com a descrição em aria-label e <title>). */
export function svgDoDiagrama(descricao, alt, doc = document) {
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'diagrama');
  svg.setAttribute('viewBox', `0 0 ${descricao.largura} ${descricao.altura}`);
  svg.setAttribute('width', String(descricao.largura));
  svg.setAttribute('height', String(descricao.altura));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', alt);
  svg.setAttribute('focusable', 'false');
  const titulo = doc.createElementNS(NS, 'title');
  titulo.textContent = alt;
  svg.append(titulo);
  for (const f of descricao.formas) {
    const el = doc.createElementNS(NS, f.tag);
    el.setAttribute('class', f.classe);
    for (const [k, v] of Object.entries(f.attrs)) el.setAttribute(k, typeof v === 'number' ? String(Math.round(v * 100) / 100) : v);
    if (f.texto !== undefined) el.textContent = f.texto;
    svg.append(el);
  }
  return svg;
}

/**
 * Descrição em texto do diagrama, da corda mais grave do braço para a mais aguda (a corda 1 é a última da afinação, como nos instrumentos).
 * `t` é a função do catálogo; `nomeNota` devolve o nome da nota no idioma.
 */
/** A nota mais grave que soa na posição ({ midi, pc, nota, papel }), ou null se nenhuma corda soa. */
export function baixoDaPosicao(posicao) {
  let grave = null;
  for (const lista of posicao.notas) for (const x of lista ?? []) if (!grave || x.midi < grave.midi) grave = x;
  return grave;
}

/**
 * Inversão: a nota mais grave que soa quando ela não é o baixo do acorde (a tônica, ou a nota pedida depois da barra em C/E).
 * Devolve a nota (com a grafia do acorde) ou null quando o baixo é o esperado.
 */
export function inversaoDaPosicao(posicao, acorde) {
  if (!acorde) return null;
  const grave = baixoDaPosicao(posicao);
  if (!grave) return null;
  return grave.pc === (acorde.baixo ?? acorde.tonica).pc ? null : grave.nota;
}

export function textoAlternativo(posicao, { nome = '', t, nomeNota, capo = 0, baixo = null }) {
  const n = posicao.casas.length;
  const partes = [];
  if (baixo) partes.push(t('diagrama.alt.baixo', { nota: nomeNota(baixo) }));
  if (capo > 0) partes.push(t('diagrama.alt.capo', { n: capo }));
  for (const p of posicao.pestanas) partes.push(t('diagrama.alt.pestana', { dedo: p.dedo, casa: p.casa, de: n - p.de, ate: n - p.ate }));
  posicao.casas.forEach((f, i) => {
    const corda = n - i;
    const notas = posicao.notas[i] ? [...new Set(posicao.notas[i].map((x) => nomeNota(x.nota)))].join(' + ') : '';
    if (f < 0) partes.push(t('diagrama.alt.abafada', { corda }));
    else if (f === 0) partes.push(t('diagrama.alt.solta', { corda, nota: notas }));
    else if (posicao.dedos[i] > 0) partes.push(t('diagrama.alt.presa', { corda, casa: f, dedo: posicao.dedos[i], nota: notas }));
    else partes.push(t('diagrama.alt.presaSemDedo', { corda, casa: f, nota: notas }));
  });
  const corpo = partes.join(t('diagrama.alt.separador'));
  return nome ? t('diagrama.alt.titulo', { nome, corpo }) : corpo;
}
