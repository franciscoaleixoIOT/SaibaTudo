// A última música aberta na tela Música (nome procurado, texto, transposição e, se veio do acervo do app, qual é), guardada só neste navegador (localStorage, chave
// sta:musica) para a pessoa não ter de colar de novo. Nada daqui é enviado: o app não tem servidor. "Limpar" na tela e "Apagar os
// dados deste aparelho" em Configurações apagam.
import { LIMITE_TEXTO, normalizarTom } from './nucleo/musica.js';

const CHAVE = 'sta:musica';
export const MAX_NOME = 120;
let memoria = null;

/** Valida o que foi lido (valores inválidos viram vazio). */
export function sanearMusica(b) {
  const o = b && typeof b === 'object' ? b : {};
  return {
    nome: typeof o.nome === 'string' ? o.nome.slice(0, MAX_NOME) : '',
    texto: typeof o.texto === 'string' ? o.texto.slice(0, LIMITE_TEXTO) : '',
    tom: normalizarTom(o.tom),
    acervo: typeof o.acervo === 'string' && /^[a-z0-9-]{1,60}$/.test(o.acervo) ? o.acervo : ''
  };
}

export function lerMusica() {
  try { memoria = sanearMusica(JSON.parse(localStorage.getItem(CHAVE) ?? 'null')); } catch { memoria = memoria ?? sanearMusica(null); }
  return memoria;
}

/** Grava (ou apaga, se não sobrou nome nem texto). Devolve false quando o navegador bloqueou o armazenamento. */
export function gravarMusica(musica) {
  memoria = sanearMusica(musica);
  try {
    if (!memoria.nome.trim() && !memoria.texto.trim()) localStorage.removeItem(CHAVE); else localStorage.setItem(CHAVE, JSON.stringify(memoria));
    return true;
  } catch { return false; }
}

export function apagarMusica() {
  memoria = sanearMusica(null);
  try { localStorage.removeItem(CHAVE); } catch { /* ignorado */ }
}
