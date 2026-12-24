// A IA está pronta ou ainda ligando? O Space gratuito dorme depois de 48 h sem visita e leva uns 2 minutos para voltar; qualquer visita o
// acorda. A pergunta aqui é um GET leve, que não usa GPU nem cota e não leva nada da pessoa. Cópia em apps/reforma-tributaria/api/_lib/.
export const ESPERA_MS = 3500; // menor que o maxDuration da função (5 s): dormindo, o Hugging Face segura a conexão em vez de responder
const VALE_MS = { pronta: 60_000, ligando: 5_000 }; // evita uma visita ao Space por visitante

export function criarProntidao({ now = () => Date.now(), doFetch = (...a) => globalThis.fetch(...a), esperaMs = ESPERA_MS } = {}) {
  let ultima = null;
  let emCurso = null;
  async function visitar(url, token) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), esperaMs);
    try {
      const r = await doFetch(`${url.replace(/\/+$/, '')}/config`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: ctl.signal });
      return r.ok && /json/i.test(r.headers.get('content-type') ?? '') ? 'pronta' : 'ligando'; // dormindo, o Hugging Face devolve erro ou página HTML
    } catch { return 'ligando'; } finally { clearTimeout(timer); }
  }
  return async function prontidao(url, token) {
    if (!url || !token) return 'desligada';
    if (ultima && now() - ultima.em < VALE_MS[ultima.estado]) return ultima.estado;
    emCurso ??= visitar(url, token).then((estado) => { ultima = { estado, em: now() }; return estado; }).finally(() => { emCurso = null; });
    return emCurso;
  };
}
