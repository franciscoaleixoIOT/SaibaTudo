// Peças comuns dos scripts Node da bancada: leitura do stdin, importação de módulos VIVOS dos apps por caminho
// (nada do código dos apps é copiado para cá) e um `fetch` falso que só captura o que o proxy enviaria ao modelo.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function lerStdin() {
  const partes = [];
  for await (const parte of process.stdin) partes.push(parte);
  return Buffer.concat(partes).toString('utf8');
}

export function importarDoApp(appDir, rel) {
  return import(pathToFileURL(path.resolve(appDir, rel)).href);
}

/** Substitui globalThis.fetch por um capturador: nenhuma requisição sai da máquina. Devolve { ultimo(), limpar() }. */
export function instalarFetchCapturador() {
  let ultimo = null;
  globalThis.fetch = async (url, init = {}) => {
    let corpo = null;
    try { corpo = JSON.parse(init.body); } catch { corpo = init.body ?? null; }
    ultimo = { url: String(url), corpo };
    return new Response(JSON.stringify({ ok: false, error: 'bancada_professores' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  return { ultimo: () => ultimo, limpar: () => { ultimo = null; } };
}

export function escrever(obj) {
  process.stdout.write(JSON.stringify(obj));
}
