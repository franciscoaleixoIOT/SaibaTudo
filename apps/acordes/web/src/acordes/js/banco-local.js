// O banco de acordes de quem usa, guardado só neste navegador (localStorage, chave sta:banco). As regras (formato, limites, importar e
// exportar) estão em nucleo/banco.js; aqui fica só a leitura e a gravação.
import { FORMATO, adicionar, apagar, bancoVazio, exportar, importar, mover, renomear, sanearBanco } from './nucleo/banco.js';

const CHAVE = 'sta:banco';
let memoria = null;

const gerarId = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `a${Date.now().toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`;
};
const ctx = () => ({ gerarId, agora: new Date().toISOString() });

export function lerBanco() {
  try { memoria = sanearBanco(JSON.parse(localStorage.getItem(CHAVE) ?? 'null')); } catch { memoria = memoria ?? bancoVazio(); }
  return memoria;
}

function gravar(banco) {
  memoria = banco;
  try { localStorage.setItem(CHAVE, JSON.stringify(banco)); return true; } catch { return false; }
}

/** Pede ao navegador que não apague os dados do site sozinho (melhor esforço; não mostra nada a quem usa na maioria dos navegadores). */
function pedirPersistencia() {
  try { globalThis.navigator?.storage?.persist?.().catch(() => {}); } catch { /* sem a API */ }
}

/** Salva uma digitação. Devolve { item, repetido, gravou }. */
export function salvarNoBanco(dados) {
  const r = adicionar(lerBanco(), dados, ctx());
  const gravou = r.repetido ? true : gravar(r.banco);
  if (!r.repetido) pedirPersistencia();
  return { item: r.item, repetido: r.repetido, gravou };
}
export const renomearNoBanco = (id, nome) => gravar(renomear(lerBanco(), id, nome));
export const apagarDoBanco = (id) => gravar(apagar(lerBanco(), id));
export const moverNoBanco = (id, sentido) => gravar(mover(lerBanco(), id, sentido));
export const exportarBanco = () => exportar(lerBanco(), new Date().toISOString());
/** Importa um arquivo exportado. Lança Error('banco:json' | 'banco:formato' | 'banco:cheio'). Devolve { novos, repetidos, invalidos }. */
export function importarParaOBanco(json) {
  const r = importar(lerBanco(), json, ctx());
  gravar(r.banco);
  return { novos: r.novos, repetidos: r.repetidos, invalidos: r.invalidos };
}
export function apagarBanco() {
  memoria = bancoVazio();
  try { localStorage.removeItem(CHAVE); } catch { /* ignorado */ }
}
export { FORMATO };
