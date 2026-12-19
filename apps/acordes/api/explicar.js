// POST /acordes/api/explicar — Professor de Harmonia IA opt-in.
// Recebe somente estrutura musical determinística (nunca letra nem áudio). Desligado por padrão (ACORDES_IA_ENABLED=1).
import { criarHandlerExplicar } from './_lib/explicar-handler.js';

export const handle = criarHandlerExplicar();
export default handle;
export const config = { maxDuration: 60 };
