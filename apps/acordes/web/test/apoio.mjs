// Apoio aos testes: caminhos e atalhos do núcleo.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
export const RAIZ = resolve(aqui, '../..');
export const WEB = resolve(aqui, '..');
export const SRC = resolve(aqui, '../src/acordes');
export const fixture = (nome) => JSON.parse(readFileSync(resolve(aqui, 'fixtures', nome), 'utf8'));
export const lerFonte = (rel) => readFileSync(resolve(SRC, ...rel.split('/')), 'utf8');
