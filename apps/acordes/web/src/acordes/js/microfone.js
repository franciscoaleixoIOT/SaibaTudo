// Captação de microfone no navegador para o afinador em tempo real.
// Tudo roda 100% no aparelho: nenhum áudio é gravado nem enviado pela rede.
// Ao sair da tela ou esconder a aba, o microfone e o bloqueio de tela são liberados imediatamente.
import { criarEstabilizador, detectarFrequencia } from './nucleo/audio/afinador.js';

export const temMicrofone = () => typeof navigator !== 'undefined'
  && typeof navigator.mediaDevices?.getUserMedia === 'function'
  && typeof (globalThis.AudioContext ?? globalThis.webkitAudioContext) === 'function';

function codigoDeErro(e) {
  const nome = e?.name ?? '';
  if (nome === 'NotAllowedError' || nome === 'SecurityError' || nome === 'PermissionDeniedError') return 'negado';
  if (nome === 'NotFoundError' || nome === 'DevicesNotFoundError') return 'semDispositivo';
  if (nome === 'NotReadableError' || nome === 'TrackStartError') return 'ocupado';
  return 'erro';
}

/**
 * Abre o microfone e dispara `aoLeitura({ hz, confianca, rms } | null)` em cada quadro de animação.
 * Em falha, chama `aoErro(codigo)` e rejeita com `{ codigo }`.
 * Devolve `{ parar() }` para encerrar captação, AudioContext e Wake Lock.
 */
export async function iniciarMicrofone({ aoLeitura, aoErro, aoParar, fMin = 28, fMax = 1400, esperaSilencioMs = 1100 } = {}) {
  if (!temMicrofone()) {
    aoErro?.('semSuporte');
    return null;
  }

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    });
  } catch (e) {
    aoErro?.(codigoDeErro(e));
    return null;
  }

  const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  let ctx;
  try {
    ctx = new Ctx();
    if (ctx.state === 'suspended') await ctx.resume();
  } catch (e) {
    for (const tr of stream.getTracks()) tr.stop();
    aoErro?.(codigoDeErro(e));
    return null;
  }

  const fonte = ctx.createMediaStreamSource(stream);
  const analisador = ctx.createAnalyser();
  analisador.fftSize = 4096;
  analisador.smoothingTimeConstant = 0;
  fonte.connect(analisador);

  const buffer = new Float32Array(analisador.fftSize);
  const estabilizador = criarEstabilizador({ tamanho: 5, alfa: 0.35 });
  let ativo = true;
  let rafId = 0;
  let ultimoSom = 0;
  let wakeLock = null;

  try {
    if (typeof navigator.wakeLock?.request === 'function') {
      wakeLock = await navigator.wakeLock.request('screen');
    }
  } catch { /* wake lock é opcional */ }

  const parar = () => {
    if (!ativo) return;
    ativo = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    document.removeEventListener('visibilitychange', aoVisibilidade);
    try { fonte.disconnect(); } catch { /* já desconectado */ }
    for (const tr of stream.getTracks()) {
      try { tr.stop(); } catch { /* já parado */ }
    }
    try { ctx.close?.(); } catch { /* já fechado */ }
    try { wakeLock?.release?.(); } catch { /* já liberado */ }
    wakeLock = null;
    estabilizador.limpar();
    aoParar?.();
  };

  const aoVisibilidade = () => {
    if (document.hidden) parar();
  };
  document.addEventListener('visibilitychange', aoVisibilidade);

  const ciclo = (agora) => {
    if (!ativo) return;
    analisador.getFloatTimeDomainData(buffer);
    const det = detectarFrequencia(buffer, ctx.sampleRate, { fMin, fMax });
    if (det) {
      ultimoSom = agora;
      const hz = estabilizador.atualizar(det.hz);
      aoLeitura?.({ hz, confianca: det.confianca, rms: det.rms });
    } else if (ultimoSom && agora - ultimoSom > esperaSilencioMs) {
      ultimoSom = 0;
      estabilizador.limpar();
      aoLeitura?.(null);
    }
    rafId = requestAnimationFrame(ciclo);
  };
  rafId = requestAnimationFrame(ciclo);

  return { parar };
}
