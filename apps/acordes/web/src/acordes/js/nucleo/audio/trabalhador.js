// Web Worker (módulo) do reconhecimento de acordes: a conta sai da thread da tela.
//   const w = new Worker(new URL('./nucleo/audio/trabalhador.js', import.meta.url), { type: 'module' });
//   w.postMessage({ tipo: 'analisar', id, amostras, taxa, opcoes }, [amostras.buffer]);   // amostras: Float32Array mono
//   w.postMessage({ tipo: 'cancelar' });                                                   // ou w.terminate()
// Respostas: { tipo: 'progresso', id, etapa, progresso } · { tipo: 'resultado', id, resultado } · { tipo: 'erro', id, codigo }
// (`codigo`: os de ErroAudio — amostras, taxa, curto, longo, cancelado — ou 'interno'). Um pedido novo cancela o anterior.
import { ErroAudio, reconhecerAcordesAsync } from './reconhecer.js';

let controle = null;

/** Trata uma mensagem; `responder` é o postMessage do worker (separado para poder ser testado fora dele). */
export async function tratarMensagem(m, responder) {
  if (!m || typeof m !== 'object') return;
  if (m.tipo === 'cancelar') { controle?.abort(); return; }
  if (m.tipo !== 'analisar') return;
  controle?.abort();
  const meu = new AbortController();
  controle = meu;
  const { id = null } = m;
  try {
    const resultado = await reconhecerAcordesAsync(m.amostras, m.taxa, {
      ...(m.opcoes && typeof m.opcoes === 'object' ? m.opcoes : {}), sinal: meu.signal,
      aoProgresso: (p) => responder({ tipo: 'progresso', id, etapa: p.etapa, progresso: p.progresso })
    });
    responder({ tipo: 'resultado', id, resultado });
  } catch (erro) {
    responder({ tipo: 'erro', id, codigo: erro instanceof ErroAudio ? erro.codigo : 'interno' });
  } finally {
    if (controle === meu) controle = null;
  }
}

const escopo = typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof window === 'undefined' ? self : null;
if (escopo) escopo.onmessage = (ev) => { tratarMensagem(ev.data, (resposta) => escopo.postMessage(resposta)); };
