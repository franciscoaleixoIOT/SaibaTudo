// Banco de acordes de quem usa o app: salvar, nomear, ordenar, apagar, exportar e importar. Núcleo puro: recebe e devolve dados;
// quem grava no aparelho (localStorage) é js/banco-local.js. Nada daqui sai do aparelho.
//
// Formato (versão 1): { formato: 'saibatudo-acordes-banco', versao: 1, itens: [item…] }
// item: { id, nome, cifra, afinacao (texto canônico com oitavas, ex. "E2 A2 D3 G3 B3 E4"), afinacaoId (predefinição | null), escalaMm,
//         capo, casas: [-1 | 0 | n…], criadoEm (ISO 8601) }. A ordem da lista é a ordem de exibição dentro de cada afinação.
export const FORMATO = 'saibatudo-acordes-banco';
export const VERSAO = 1;
export const MAX_ITENS = 500;
const MAX_NOME = 60;

export const bancoVazio = () => ({ formato: FORMATO, versao: VERSAO, itens: [] });

const texto = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');

/** Valida um item (de importação ou de armazenamento). Devolve o item limpo ou null. */
export function sanearItem(x) {
  if (!x || typeof x !== 'object') return null;
  const casas = Array.isArray(x.casas) ? x.casas.map(Number) : null;
  if (!casas || casas.length < 1 || casas.length > 18 || casas.some((f) => !Number.isInteger(f) || f < -1 || f > 36)) return null;
  const afinacao = texto(x.afinacao, 120);
  const cifra = texto(x.cifra, 40);
  if (!afinacao || !/^[A-G][#b]{0,2}\d(?:[A-G][#b]{0,2}\d)*(?: [A-G][#b]{0,2}\d(?:[A-G][#b]{0,2}\d)*)*$/.test(afinacao) || afinacao.split(' ').length !== casas.length) return null;
  const capo = Number.isInteger(x.capo) && x.capo >= 0 && x.capo <= 24 ? x.capo : 0;
  const escalaMm = Number.isFinite(x.escalaMm) && x.escalaMm >= 200 && x.escalaMm <= 1200 ? Math.round(x.escalaMm) : 650;
  const criadoEm = typeof x.criadoEm === 'string' && !Number.isNaN(Date.parse(x.criadoEm)) ? new Date(x.criadoEm).toISOString() : null;
  const id = typeof x.id === 'string' && /^[A-Za-z0-9_-]{4,40}$/.test(x.id) ? x.id : null;
  return { id, nome: texto(x.nome, MAX_NOME) || cifra, cifra, afinacao, afinacaoId: texto(x.afinacaoId, 40) || null, escalaMm, capo, casas, criadoEm };
}

/** Valida um banco inteiro (formato desconhecido ou corrompido vira banco vazio). */
export function sanearBanco(b) {
  if (!b || typeof b !== 'object' || b.formato !== FORMATO || !Array.isArray(b.itens)) return bancoVazio();
  const vistos = new Set();
  const itens = [];
  for (const bruto of b.itens.slice(0, MAX_ITENS)) {
    const item = sanearItem(bruto);
    if (!item || !item.id || vistos.has(item.id)) continue;
    vistos.add(item.id);
    itens.push(item);
  }
  return { formato: FORMATO, versao: VERSAO, itens };
}

/** Duas entradas são a mesma digitação quando têm a mesma afinação, o mesmo capotraste e as mesmas casas. */
export const mesmaDigitacao = (a, b) => a.afinacao === b.afinacao && a.capo === b.capo && a.casas.length === b.casas.length && a.casas.every((f, i) => f === b.casas[i]);

/**
 * Acrescenta um item (no fim da sua afinação). `gerarId` e `agora` vêm de fora (o núcleo não usa relógio nem acaso).
 * Devolve { banco, item, repetido }: `repetido` = já havia a mesma digitação (devolve a existente, sem duplicar).
 */
export function adicionar(banco, dados, { gerarId, agora }) {
  const item = sanearItem({ ...dados, id: gerarId(), criadoEm: agora });
  if (!item) throw new Error('banco:item');
  const existente = banco.itens.find((x) => mesmaDigitacao(x, item));
  if (existente) return { banco, item: existente, repetido: true };
  if (banco.itens.length >= MAX_ITENS) throw new Error('banco:cheio');
  return { banco: { ...banco, itens: [...banco.itens, item] }, item, repetido: false };
}

export function renomear(banco, id, nome) {
  const novo = texto(nome, MAX_NOME);
  return { ...banco, itens: banco.itens.map((x) => (x.id === id ? { ...x, nome: novo || x.cifra } : x)) };
}

export const apagar = (banco, id) => ({ ...banco, itens: banco.itens.filter((x) => x.id !== id) });

/** Move um item uma posição para cima (-1) ou para baixo (+1) dentro da sua afinação. */
export function mover(banco, id, sentido) {
  const itens = banco.itens.slice();
  const i = itens.findIndex((x) => x.id === id);
  if (i < 0) return banco;
  let j = i + Math.sign(sentido);
  while (j >= 0 && j < itens.length && itens[j].afinacao !== itens[i].afinacao) j += Math.sign(sentido);
  if (j < 0 || j >= itens.length) return banco;
  [itens[i], itens[j]] = [itens[j], itens[i]];
  return { ...banco, itens };
}

/** Itens agrupados por afinação, na ordem em que cada afinação aparece: [{ afinacao, afinacaoId, itens }]. */
export function porAfinacao(banco) {
  const grupos = new Map();
  for (const x of banco.itens) {
    if (!grupos.has(x.afinacao)) grupos.set(x.afinacao, { afinacao: x.afinacao, afinacaoId: x.afinacaoId, itens: [] });
    grupos.get(x.afinacao).itens.push(x);
  }
  return [...grupos.values()];
}

/** Texto JSON para exportar (com a data da exportação, informada por quem chama). */
export const exportar = (banco, agora) => JSON.stringify({ formato: FORMATO, versao: VERSAO, exportadoEm: agora, itens: banco.itens }, null, 2);

/**
 * Importa um JSON exportado: junta ao banco atual sem duplicar digitações. Lança Error('banco:json' | 'banco:formato').
 * Devolve { banco, novos, repetidos, invalidos }.
 */
export function importar(banco, json, { gerarId, agora }) {
  let dados;
  try { dados = JSON.parse(json); } catch { throw new Error('banco:json'); }
  if (!dados || typeof dados !== 'object' || dados.formato !== FORMATO || !Array.isArray(dados.itens)) throw new Error('banco:formato');
  const itens = banco.itens.slice();
  const ids = new Set(itens.map((x) => x.id));
  let novos = 0; let repetidos = 0; let invalidos = 0;
  for (const bruto of dados.itens) {
    const item = sanearItem(bruto);
    if (!item) { invalidos++; continue; }
    if (itens.some((x) => mesmaDigitacao(x, item))) { repetidos++; continue; }
    if (itens.length >= MAX_ITENS) { invalidos++; continue; }
    if (!item.id || ids.has(item.id)) item.id = gerarId();
    if (!item.criadoEm) item.criadoEm = agora;
    ids.add(item.id);
    itens.push(item);
    novos++;
  }
  return { banco: { ...banco, itens }, novos, repetidos, invalidos };
}
