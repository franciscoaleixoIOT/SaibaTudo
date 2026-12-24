// A IA gratuita dorme depois de 48 h sem uso e leva uns 2 minutos para voltar. Com ela dormindo, o pedido fica preso até o prazo e falha.
// Aqui o pedido ganha: aviso já nos primeiros segundos, espera consultando só o /api/health?ia=1 do app (nada da pessoa vai junto) e UMA
// repetição do mesmo pedido, já consentido, quando ela liga. Resposta reprovada, sem cota ou desligada nunca é repetida.
// Cópia igual em apps/quimica/web/src/quimica/js/ e no AchaVagaAI; padrão em docs/PADRAO_ASSISTENTE.md.
export const TEMPOS = Object.freeze({ avisoMs: 8000, cadaMs: 8000, ateMs: 180_000, visitaMs: 10_000 });
const MAX_VISITAS_SEM_RESPOSTA = 3;

/**
 * @param {{ pedir: () => Promise<any>, falha: (r: any) => 'tempo'|'rede'|null, saude: string, fetchFn: typeof fetch, aoEsperar?: () => void,
 *   continuar?: () => boolean, agendar?: (fn: () => void, ms: number) => (() => void), now?: () => number, tempos?: typeof TEMPOS }} o
 *   `pedir` não lança; `falha` diz se o resultado é uma falha passageira; `aoEsperar` roda no máximo uma vez, quando a IA está ligando;
 *   `continuar` falso (a pessoa saiu da tela) encerra a espera. A rede vem de quem chama: este módulo não abre conexão por conta própria.
 */
export async function pedirComEspera({
  pedir, falha, saude, fetchFn, aoEsperar = () => {}, continuar = () => true,
  agendar = (fn, ms) => { const id = setTimeout(fn, ms); return () => clearTimeout(id); }, now = () => Date.now(), tempos = TEMPOS,
}) {
  let dormia = false;
  let terminou = false;
  const avisar = () => { if (!dormia) { dormia = true; aoEsperar(); } };
  const estado = async () => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), tempos.visitaMs);
    try {
      const r = await fetchFn(saude, { headers: { Accept: 'application/json' }, cache: 'no-store', credentials: 'omit', signal: ctl.signal });
      return r.ok ? (await r.json())?.ia ?? 'sem-campo' : 'sem-resposta';
    } catch { return 'sem-resposta'; } finally { clearTimeout(timer); }
  };
  // demorou: em vez de deixar a pessoa sem saber, olha uma vez se a IA está ligando
  const cancelarAviso = agendar(async () => { if (continuar() && await estado() === 'ligando' && !terminou && continuar()) avisar(); }, tempos.avisoMs);

  const primeira = await pedir();
  terminou = true;
  cancelarAviso();
  const motivo = falha(primeira);
  if (!motivo) return primeira;
  const fim = now() + tempos.ateMs;
  let semResposta = 0;
  while (continuar()) {
    const ia = await estado();
    if (ia === 'pronta') return continuar() && (dormia || motivo === 'tempo') ? pedir() : primeira;
    if (ia === 'ligando') { semResposta = 0; avisar(); }
    else if (ia !== 'sem-resposta' || ++semResposta >= MAX_VISITAS_SEM_RESPOSTA) return primeira; // desligada, site antigo ou sem rede
    if (now() + tempos.cadaMs > fim) return primeira;
    await new Promise((ok) => agendar(ok, tempos.cadaMs));
  }
  return primeira;
}
