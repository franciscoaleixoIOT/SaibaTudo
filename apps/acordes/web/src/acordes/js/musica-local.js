// A última música aberta na tela Música (nome procurado, texto, transposição, obra do acervo e, se veio de um áudio, apenas os
// acordes estimados — nunca o arquivo de áudio), guardada só neste navegador (localStorage, chave sta:musica) para sobreviver ao
// recarregamento e à troca de idioma. Nada daqui é enviado: o app não tem servidor. "Limpar" e Configurações apagam tudo.
import { LIMITE_TEXTO, normalizarTom } from './nucleo/musica.js';

const CHAVE = 'sta:musica';
export const MAX_NOME = 120;
export const MAX_TRECHOS_AUDIO = 2000;
let memoria = null;

function sanearAlternativa(alt) {
  if (!alt || typeof alt !== 'object') return null;
  const tonica = Number(alt.tonica);
  if (!Number.isInteger(tonica) || tonica < 0 || tonica > 11) return null;
  const tipo = typeof alt.tipo === 'string' && alt.tipo.length <= 20 ? alt.tipo : '';
  const nome = typeof alt.nome === 'string' ? alt.nome.slice(0, 24) : '';
  const c = Number(alt.confianca);
  const confianca = Number.isFinite(c) && c >= 0 && c <= 1 ? Math.round(c * 100) / 100 : 0;
  return { tonica, tipo, nome, confianca };
}

function sanearResultadoAudio(r) {
  if (!r || typeof r !== 'object' || !Array.isArray(r.acordes) || !r.acordes.length) return null;
  const acordes = [];
  for (const a of r.acordes.slice(0, MAX_TRECHOS_AUDIO)) {
    if (!a || typeof a !== 'object') continue;
    const inicio = Number(a.inicio);
    const fim = Number(a.fim);
    const tonica = Number(a.tonica);
    if (!Number.isFinite(inicio) || !Number.isFinite(fim) || !Number.isInteger(tonica) || tonica < 0 || tonica > 11) continue;
    const tipo = typeof a.tipo === 'string' && a.tipo.length <= 20 ? a.tipo : '';
    const baixo = Number.isInteger(a.baixo) && a.baixo >= 0 && a.baixo <= 11 ? a.baixo : null;
    const item = { inicio: Math.max(0, inicio), fim: Math.max(0, fim), tonica, tipo, baixo };
    const conf = Number(a.confianca);
    if (a.confianca != null && Number.isFinite(conf) && conf >= 0 && conf <= 1) item.confianca = Math.round(conf * 100) / 100;
    const alt = sanearAlternativa(a.alternativa);
    if (alt) item.alternativa = alt;
    acordes.push(item);
  }
  if (!acordes.length) return null;
  const tom = r.tom && typeof r.tom === 'object' && Number.isInteger(r.tom.tonica) && r.tom.tonica >= 0 && r.tom.tonica <= 11 && (r.tom.modo === 'maior' || r.tom.modo === 'menor')
    ? { tonica: r.tom.tonica, modo: r.tom.modo, nome: typeof r.tom.nome === 'string' ? r.tom.nome.slice(0, 12) : '' }
    : null;
  const hz = Number(r.afinacao?.hz);
  const cents = Number(r.afinacao?.cents);
  const afinacao = { hz: Number.isFinite(hz) && hz >= 300 && hz <= 600 ? hz : 440, cents: Number.isFinite(cents) && Math.abs(cents) <= 100 ? cents : 0 };
  return { tom, afinacao, acordes };
}

function sanearAudio(a) {
  if (!a || typeof a !== 'object') return null;
  const resultado = sanearResultadoAudio(a.resultado);
  if (!resultado) return null;
  return {
    nome: typeof a.nome === 'string' ? a.nome.slice(0, MAX_NOME) : '',
    tom: normalizarTom(a.tom),
    inversoes: a.inversoes === true,
    resultado
  };
}

/** Valida o que foi lido (valores inválidos viram vazio). */
export function sanearMusica(b) {
  const o = b && typeof b === 'object' ? b : {};
  return {
    nome: typeof o.nome === 'string' ? o.nome.slice(0, MAX_NOME) : '',
    texto: typeof o.texto === 'string' ? o.texto.slice(0, LIMITE_TEXTO) : '',
    tom: normalizarTom(o.tom),
    acervo: typeof o.acervo === 'string' && /^[a-z0-9-]{1,60}$/.test(o.acervo) ? o.acervo : '',
    audio: sanearAudio(o.audio)
  };
}

export function lerMusica() {
  try { memoria = sanearMusica(JSON.parse(localStorage.getItem(CHAVE) ?? 'null')); } catch { memoria = memoria ?? sanearMusica(null); }
  return memoria;
}

/** Grava (ou apaga, se não sobrou nome, texto nem resultado de áudio). Devolve false quando o navegador bloqueou o armazenamento. */
export function gravarMusica(musica) {
  memoria = sanearMusica(musica);
  try {
    if (!memoria.nome.trim() && !memoria.texto.trim() && !memoria.audio) localStorage.removeItem(CHAVE);
    else localStorage.setItem(CHAVE, JSON.stringify(memoria));
    return true;
  } catch { return false; }
}

export function apagarMusica() {
  memoria = sanearMusica(null);
  try { localStorage.removeItem(CHAVE); } catch { /* ignorado */ }
}
