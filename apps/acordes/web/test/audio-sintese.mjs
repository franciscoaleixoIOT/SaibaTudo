// Apoio aos testes de áudio: síntese de notas com harmônicos e decaimento, ruído e batidas, tudo gerado aqui (nenhum arquivo de som).
// Não é um teste (o nome não termina em .test.mjs).

/** Gerador pseudoaleatório com semente (mulberry32): os testes dão sempre o mesmo som. */
export function criarRng(semente = 1) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TIMBRES = Object.freeze({
  // queda: amplitude do harmônico h = 1/h^queda; decaimento: constante de tempo (s) do 1º harmônico; inarmonia: B de corda rígida
  corda: Object.freeze({ queda: 1, decaimento: 1.4, harmonicos: 8, inarmonia: 0.0002 }),
  brilhante: Object.freeze({ queda: 0.6, decaimento: 0.9, harmonicos: 8, inarmonia: 0.0004 }),
  suave: Object.freeze({ queda: 1.8, decaimento: 2.5, harmonicos: 5, inarmonia: 0 }),
  orgao: Object.freeze({ queda: 1.2, decaimento: 0, harmonicos: 6, inarmonia: 0 }) // decaimento 0 = som sustentado
});

/**
 * @param {object} p
 * @param {number} [p.taxa] Hz
 * @param {number} p.duracao s
 * @param {{inicio: number, dur: number, notas: number[], amp?: number, arpejo?: number}[]} p.eventos notas em MIDI; arpejo = atraso
 *   entre uma nota e a seguinte (s)
 * @param {number} [p.la4] lá de referência (440·2^(cents/1200) para desafinar)
 * @param {number} [p.ruido] amplitude do ruído branco de fundo
 * @param {{t: number, amp?: number}[]} [p.batidas] estalos de ruído com decaimento de ~40 ms
 * @returns {Float32Array}
 */
export function sintetizar({ taxa = 22050, duracao, eventos, la4 = 440, timbre = TIMBRES.corda, ruido = 0, batidas = [], semente = 1 }) {
  const n = Math.round(duracao * taxa);
  const y = new Float32Array(n);
  const rng = criarRng(semente);
  const ataque = Math.round(0.008 * taxa);
  const solta = Math.round(0.04 * taxa);
  for (const ev of eventos) {
    ev.notas.forEach((midi, i) => {
      const f0 = la4 * 2 ** ((midi - 69) / 12);
      const ini = Math.round((ev.inicio + (ev.arpejo ?? 0) * i) * taxa);
      const fim = Math.min(n, Math.round((ev.inicio + ev.dur) * taxa));
      const total = fim - ini;
      if (total <= 0) return;
      const amp = (ev.amp ?? 1) * 0.12;
      for (let h = 1; h <= timbre.harmonicos; h++) {
        const f = h * f0 * Math.sqrt(1 + timbre.inarmonia * h * h);
        if (f > 0.45 * taxa) break;
        const w = (2 * Math.PI * f) / taxa;
        const fase = 2 * Math.PI * rng();
        const k = 2 * Math.cos(w);
        let s1 = Math.sin(fase - w);
        let s2 = Math.sin(fase - 2 * w);
        const a = amp / h ** timbre.queda;
        const g = timbre.decaimento > 0 ? Math.exp(-1 / ((timbre.decaimento / (1 + 0.3 * (h - 1))) * taxa)) : 1;
        let env = a;
        for (let j = 0; j < total; j++) {
          const s = k * s1 - s2;
          s2 = s1; s1 = s;
          let e = env;
          if (j < ataque) e *= j / ataque;
          if (total - j < solta) e *= (total - j) / solta;
          y[ini + j] += e * s;
          env *= g;
        }
      }
    });
  }
  for (const b of batidas) {
    const ini = Math.round(b.t * taxa);
    const g = Math.exp(-1 / (0.04 * taxa));
    let env = b.amp ?? 0.3;
    for (let j = ini; j < n && env > 1e-4; j++) { y[j] += env * (2 * rng() - 1); env *= g; }
  }
  if (ruido > 0) for (let j = 0; j < n; j++) y[j] += ruido * (2 * rng() - 1);
  return y;
}

/**
 * Notas MIDI de um acorde. 'violao': baixo entre E2 e D#3 com a tônica, quinta, oitava e o resto acima; 'fechado': todas as notas
 * dentro de uma oitava a partir de C4 (o grave vira a nota que cair mais baixo, ou seja, inversões sem baixo); 'piano': tônica em
 * C2–B2 e o acorde fechado perto de C4.
 */
export function vozes(tonica, intervalos, forma = 'violao') {
  if (forma === 'fechado') return intervalos.map((st) => 60 + ((tonica + st) % 12)).sort((a, b) => a - b);
  if (forma === 'piano') return [36 + tonica, ...intervalos.map((st) => 57 + ((tonica + st + 3) % 12))].sort((a, b) => a - b);
  const b = 40 + ((tonica - 4 + 12) % 12);
  const [, terca, quinta, setima] = intervalos;
  return setima == null ? [b, b + quinta, b + 12, b + 12 + terca, b + 12 + quinta, b + 24] : [b, b + quinta, b + setima, b + 12 + terca, b + 12 + quinta];
}

const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
export const INTERVALOS = Object.freeze({ '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dim: [0, 3, 6], sus4: [0, 5, 7] });

/** "F#m7" → { tonica: 6, tipo: 'm7', intervalos } (só os tipos dos testes). */
export function lerCifraSimples(cifra) {
  const m = /^([A-G][#b]?)(.*)$/.exec(cifra);
  return { tonica: PC[m[1]], tipo: m[2], intervalos: INTERVALOS[m[2]] };
}

/** Eventos de uma progressão: cada cifra dura `dur` segundos, a partir de `inicio`. */
export function progressao(cifras, { dur = 2, inicio = 0, forma = 'violao', arpejo = 0, pausa = 0 } = {}) {
  return cifras.map((c, i) => {
    const { tonica, intervalos } = lerCifraSimples(c);
    return { inicio: inicio + i * (dur + pausa), dur, notas: vozes(tonica, intervalos, forma), arpejo };
  });
}

/** Do que saiu do reconhecimento, só os nomes na ordem. */
export const nomes = (resultado) => resultado.acordes.map((a) => a.acorde);
