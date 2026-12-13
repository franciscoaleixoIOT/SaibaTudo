// Afinações alternativas para um acorde, com a conta de tensão. Núcleo puro e determinístico.
//
// FÍSICA. Corda ideal: f = (1/2L)·√(T/μ), logo T = μ·(2·L·f)² (T em newtons, μ em kg/m, L em metros, f em hertz).
// Com a MESMA corda (μ) na MESMA escala (L), a tensão só depende da frequência: T'/T = (f'/f)². Subir n semitons multiplica a
// frequência por 2^(n/12), portanto a tensão por 2^(n/6): +1 semitom = +12,2 %; +2 = +26,0 %; −1 = −10,9 %; −2 = −20,6 %.
//
// REGRA DE SEGURANÇA. O encordoamento foi feito para a afinação de referência. Por padrão nenhuma corda sobe acima dela
// (`subirMax` = 0) e nenhuma desce mais que `descerMax` semitons (padrão 4: corda frouxa demais trasteja e perde afinação).
// Subir é opção explícita de quem usa, limitada a 2 semitons, e a interface avisa do risco.
//
// BUSCA. Cada ordem pode ir a qualquer nota do acorde dentro da faixa permitida (as cordas de uma ordem dupla andam juntas, para manter
// o intervalo entre elas). As combinações são ordenadas por:
//   custo = soma dos semitons alterados (valor absoluto)  + 3 por nota do acorde ausente  + 2 se o baixo não fica na ordem mais grave
// ("baixo" = a tônica, ou a nota depois da barra numa cifra como C/G; um baixo de fora do acorde só pode ir na ordem mais grave).
// Empate: menos semitons para cima, depois menor alteração máxima numa corda, depois a ordem das alterações.
// A busca percorre as combinações por soma de semitons crescente e para quando já tem as `max` melhores (o custo nunca é menor que a
// soma), então o resultado é exato sem enumerar tudo; se ainda assim passar do orçamento de nós, o resultado vem com `truncada`.
import { graveDaOrdem } from './afinacao.js';
import { comGrafiaDe, mod12 } from './notas.js';

export const LIMITES = Object.freeze({ subirMax: 0, descerMax: 4, subirTeto: 2, descerTeto: 7, max: 10 });

/** Razão entre a tensão nova e a de referência ao mudar `n` semitons (mesma corda, mesma escala). */
export const razaoDeTensao = (n) => 2 ** (n / 6);
/** Variação percentual de tensão ao mudar `n` semitons: +1 → +12,246…; −2 → −20,63… */
export const variacaoPercentual = (n) => (2 ** (n / 6) - 1) * 100;

/** Tensão (newtons) de uma corda: T = μ·(2·L·f)². μ em kg/m, escala em mm, frequência em Hz. */
export const tensaoNewtons = ({ muKgPorM, escalaMm, frequenciaHz }) => muKgPorM * (2 * (escalaMm / 1000) * frequenciaHz) ** 2;
/** Massa por metro (kg/m) de uma corda LISA (sem revestimento) de diâmetro d (mm) e densidade ρ (kg/m³): μ = ρ·π·d²/4. */
export const muDeCordaLisa = (diametroMm, densidadeKgPorM3) => densidadeKgPorM3 * Math.PI * ((diametroMm / 1000) ** 2) / 4;
export const NEWTONS_POR_KGF = 9.80665;

/**
 * Afinações em que as cordas soltas formam `acorde`, a partir de `referencia`, dentro dos limites de tensão.
 * @returns {{ candidatas: { ordens: { notas: object[], delta: number, razao: number, percentual: number, rotulo: string }[], total: number,
 *   paraCima: number, faltam: string[], tonicaNoBaixo: boolean, custo: number, mediaPercentual: number, igual: boolean }[], combinacoes: number, semSaida: number[], truncada: boolean }}
 *   `semSaida`: índices das ordens que não alcançam nenhuma nota do acorde dentro dos limites (aí não há candidatas).
 *   `tonicaNoBaixo`: a ordem mais grave dá o baixo do acorde (a tônica, ou a nota depois da barra).
 */
export function afinacoesParaAcorde(referencia, acorde, opcoes = {}) {
  const o = { ...LIMITES, ...opcoes };
  const inteiro = (v, padrao) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : padrao);
  // os tetos são fixos (LIMITES): nenhuma opção de quem chama passa deles
  const subir = Math.max(0, Math.min(inteiro(o.subirMax, 0), LIMITES.subirTeto));
  const descer = Math.max(0, Math.min(inteiro(o.descerMax, LIMITES.descerMax), LIMITES.descerTeto));
  const maximoPedido = Math.max(1, Math.min(inteiro(o.max, LIMITES.max), 100));
  const tons = acorde.tons.filter((t) => t.papel !== 'baixo');
  const baixoFora = acorde.tons.find((t) => t.papel === 'baixo') ?? null;
  const tomDoPc = new Map(acorde.tons.map((t) => [t.pc, t]));
  const pcDoBaixo = acorde.baixo ? acorde.baixo.pc : acorde.tonica.pc;
  const n = referencia.ordens.length;
  // para cada ordem, os deslocamentos que levam TODAS as suas cordas a notas do acorde (ou, a ordem inteira, ao baixo de fora do acorde)
  const serve = (ordem, d) => ordem.notas.every((nota) => { const t = tomDoPc.get(mod12(nota.midi + d)); return t && t.papel !== 'baixo'; })
    || (baixoFora != null && ordem.notas.every((nota) => mod12(nota.midi + d) === baixoFora.pc));
  const opcoesPorOrdem = referencia.ordens.map((ordem) => {
    const lista = [];
    for (let d = -descer; d <= subir; d++) if (serve(ordem, d)) lista.push(d);
    return lista.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
  });
  const semSaida = opcoesPorOrdem.map((l, i) => (l.length ? -1 : i)).filter((i) => i >= 0);
  if (semSaida.length) return { candidatas: [], combinacoes: 0, semSaida, truncada: false };
  const exigidos = n >= tons.length ? tons : [...tons].sort((a, b) => a.prioridade - b.prioridade).slice(0, n);
  const maisGrave = referencia.ordens.map(graveDaOrdem);
  const achadas = [];
  let combinacoes = 0;
  const atual = new Array(n).fill(0);
  const LIMITE = 200000;
  let nos = 0;
  let truncada = false;
  // menor e maior alteração possível das ordens de i em diante (para só visitar combinações cuja soma pode dar o orçamento)
  const minResto = new Array(n + 1).fill(0);
  const maxResto = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    minResto[i] = minResto[i + 1] + Math.min(...opcoesPorOrdem[i].map(Math.abs));
    maxResto[i] = maxResto[i + 1] + Math.max(...opcoesPorOrdem[i].map(Math.abs));
  }
  let orcamento = 0;
  const descerOrdem = (i, usado) => {
    if (truncada) return;
    if (++nos > LIMITE) { truncada = true; return; }
    if (i === n) {
      if (usado !== orcamento) return;
      combinacoes++;
      const presentes = new Set();
      let total = 0; let paraCima = 0; let maximo = 0; let graveMidi = Infinity;
      for (let k = 0; k < n; k++) {
        total += Math.abs(atual[k]);
        if (atual[k] > 0) paraCima += atual[k];
        maximo = Math.max(maximo, Math.abs(atual[k]));
        for (const nota of referencia.ordens[k].notas) presentes.add(mod12(nota.midi + atual[k]));
        graveMidi = Math.min(graveMidi, maisGrave[k] + atual[k]);
      }
      // baixo de fora do acorde (C/D): só vale na ordem mais grave
      if (baixoFora) for (let k = 0; k < n; k++) if (mod12(maisGrave[k] + atual[k]) === baixoFora.pc && maisGrave[k] + atual[k] !== graveMidi) return;
      const faltam = exigidos.filter((t) => !presentes.has(t.pc)).map((t) => t.rotulo);
      const tonicaNoBaixo = mod12(graveMidi) === pcDoBaixo;
      achadas.push({ deltas: atual.slice(), total, paraCima, maximo, faltam, tonicaNoBaixo, custo: total + 3 * faltam.length + (tonicaNoBaixo ? 0 : 2) });
      return;
    }
    for (const d of opcoesPorOrdem[i]) {
      const u = usado + Math.abs(d);
      if (u + minResto[i + 1] > orcamento || u + maxResto[i + 1] < orcamento) continue;
      atual[i] = d;
      descerOrdem(i + 1, u);
    }
  };
  for (orcamento = minResto[0]; orcamento <= maxResto[0] && !truncada; orcamento++) {
    descerOrdem(0, 0);
    // toda combinação ainda não visitada tem soma (logo custo) maior que o orçamento atual
    if (achadas.filter((a) => a.custo <= orcamento).length >= maximoPedido) break;
  }
  achadas.sort((a, b) => a.custo - b.custo || a.paraCima - b.paraCima || a.maximo - b.maximo || (a.deltas.join(',') < b.deltas.join(',') ? -1 : 1));
  const candidatas = achadas.slice(0, maximoPedido).map((c) => ({
    ordens: referencia.ordens.map((ordem, k) => ({
      notas: ordem.notas.map((nota) => comGrafiaDe(nota.midi + c.deltas[k], tomDoPc.get(mod12(nota.midi + c.deltas[k])).nota)),
      ...(ordem.soSolta ? { soSolta: true } : {}),
      delta: c.deltas[k], razao: razaoDeTensao(c.deltas[k]), percentual: variacaoPercentual(c.deltas[k]),
      rotulo: tomDoPc.get(mod12(ordem.notas[0].midi + c.deltas[k])).rotulo
    })),
    total: c.total, paraCima: c.paraCima, maximo: c.maximo, faltam: c.faltam, tonicaNoBaixo: c.tonicaNoBaixo, custo: c.custo,
    // média simples das variações por corda: aproxima a variação da tensão total só quando as cordas têm tensões parecidas
    mediaPercentual: referencia.ordens.reduce((s, ordem, k) => s + variacaoPercentual(c.deltas[k]) * ordem.notas.length, 0) / referencia.ordens.reduce((s, ordem) => s + ordem.notas.length, 0),
    igual: c.total === 0
  }));
  return { candidatas, combinacoes, semSaida: [], truncada };
}
