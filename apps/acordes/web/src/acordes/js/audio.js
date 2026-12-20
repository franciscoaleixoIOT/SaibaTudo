// Som do acorde (opcional) com Web Audio, sem arquivos de áudio: cada nota é uma onda triangular mais um harmônico, com ataque rápido e
// queda exponencial (lembra corda dedilhada). As notas entram em sequência, da grave para a aguda, como num rasgueado lento.
// O contexto de áudio só é criado no primeiro toque de quem usa (os navegadores exigem um gesto).
import { frequenciaDeMidi } from './nucleo/notas.js';

let ctx = null;
let saida = null;

export const temAudio = () => typeof (globalThis.AudioContext ?? globalThis.webkitAudioContext) === 'function';

/** Planeja o rasgueado: [{ midi, frequencia, inicio (s), duracao (s), ganho }]. Pura, para teste. */
export function planejarRasgueado(midis, { intervalo = 0.055, duracao = 1.8, la4 = 440 } = {}) {
  const validos = midis.filter((m) => Number.isFinite(m) && m >= 12 && m <= 108);
  const ganho = Math.min(0.28, 0.9 / Math.max(1, validos.length));
  return validos.map((midi, i) => ({ midi, frequencia: frequenciaDeMidi(midi, la4), inicio: i * intervalo, duracao, ganho }));
}

/** Toca as notas (MIDI). Devolve false se o navegador não tem Web Audio. */
export async function tocar(midis, opcoes) {
  if (!temAudio()) return false;
  if (!ctx) {
    ctx = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
    saida = ctx.createGain();
    saida.gain.value = 0.9;
    saida.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { return false; } }
  const agora = ctx.currentTime + 0.02;
  for (const nota of planejarRasgueado(midis, opcoes)) {
    const t0 = agora + nota.inicio;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(nota.ganho, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + nota.duracao);
    g.connect(saida);
    for (const [tipo, multiplo, nivel] of [['triangle', 1, 1], ['sine', 2, 0.25]]) {
      const osc = ctx.createOscillator();
      const parcial = ctx.createGain();
      osc.type = tipo;
      osc.frequency.value = nota.frequencia * multiplo;
      parcial.gain.value = nivel;
      osc.connect(parcial).connect(g);
      osc.start(t0);
      osc.stop(t0 + nota.duracao + 0.05);
    }
  }
  return true;
}
