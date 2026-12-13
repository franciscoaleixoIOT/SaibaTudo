// Gerador de posições (digitações) para qualquer afinação e qualquer acorde, ordenadas por conforto. Núcleo puro e determinístico.
//
// MODELO DE CONFORTO (custo: quanto menor, mais confortável). Tudo aqui é regra escrita e testada; nenhum número vem de modelo de IA.
//
// Regras duras (a posição nem entra na lista):
//   1. Toda corda que soa é nota do acorde (o baixo pedido em C/E conta).
//   2. Estão presentes as notas exigidas: terça (ou a nota do sus), sétima/sexta, quinta alterada, a extensão escrita na cifra e a tônica.
//      A quinta justa é opcional quando o acorde tem 4 notas ou mais; a nona que veio só por causa do 11/13 é opcional. Se há menos
//      ordens do que notas exigidas, saem primeiro as de menor importância (a tônica antes da terça e da sétima) e o resultado avisa.
//   3. No máximo 4 dedos. Com 4 notas presas ou mais, o indicador faz pestana na casa mais baixa quando nenhuma corda solta fica
//      debaixo dele (o dedo vem do lado agudo: da primeira corda da pestana até a última ordem não pode haver corda solta). Notas vizinhas
//      na mesma casa só dividem um dedo (meia pestana) quando é a única forma de caber em 4 dedos.
//   4. Abertura: a casa k fica a d(k) = L·(1 − 2^(−k/12)) da pestana (L = escala do instrumento). A distância entre a casa mais baixa e a
//      mais alta presas não passa de `aberturaMm` (padrão 115 mm) nem de 5 casas de diferença. Como as casas encolhem, cabem mais casas
//      longe da pestana e em instrumentos de escala curta.
//   5. No máximo 1 corda abafada entre cordas que soam (nenhuma em instrumentos de até 4 ordens); pelo menos 3 ordens soando (2 em
//      acordes de duas notas e em instrumentos graves, com corda abaixo de C2). Acorde de duas notas (C5) soa em no máximo 3 ordens.
//   6. Cifra com baixo (C/E): a nota mais grave que soa é o baixo pedido. Se não existir posição assim, a busca é refeita sem a exigência
//      e o resultado avisa (`baixoRelaxado`).
//
// Custo (soma):
//   dedos            +1 por dedo; +0,25 quando usa os 4
//   pestana          +0,5 e mais +0,25 por ordem coberta (+0,5 na 1ª casa quando cobre 4 ordens ou mais: ali a corda é mais dura);
//                    ×1,5 em cordas duplas; meia pestana +1,5
//   abertura         até 60% do limite: de 0 a +0,3 (mão solta); daí até `confortoMm` (85 mm): mais até +1; de `confortoMm` ao limite:
//                    mais até +6 (linear em cada trecho)
//   aperto           +1,5 por dedo a mais na mesma casa quando a casa tem menos de 16 mm (braço curto, região aguda)
//   espalhados       +0,5 por ordem além de 2 entre dois dedos vizinhos (1 e 2, 2 e 3…) que caem na mesma casa
//   cordas abafadas  +3 no meio; +1 do lado grave; +2,5 do lado agudo (perde-se a ponta do acorde). Em instrumentos de até 4 ordens,
//                    +2,5 dos dois lados (cada corda faz falta); em instrumentos graves (corda abaixo de C2) e em acordes de duas notas, +0,3
//   cordas soltas    −0,5 por corda solta (até −2), só em posições até a 4ª casa (longe da pestana a mistura é incomum)
//   baixo            sem baixo na cifra: tônica 0; quinta +5; terça +7; outra +9 (base 2,5 / 3,5 / 4,5 × 2: uma inversão só passa na frente de
//                    uma posição com a tônica no baixo quando é bem mais confortável). A base é multiplicada por 0,35 em afinação reentrante ou
//                    quando a corda mais grave é C3 ou mais aguda (ukulele, cavaquinho, bandolim: a inversão pesa pouco)
//   notas opcionais  +0,5 por nota opcional ausente (quinta justa, nona implícita)
//   região do braço  +0,35 por casa acima da 1ª até a 12ª; +1 por casa acima da 12ª
// Depois: sai a posição que é outra já aceita (mais confortável) com o mesmo baixo e mais cordas abafadas; na primeira leva (12) entram no máximo 5 por região de
// 4 casas, para a lista cobrir o braço. Empates: casa mais baixa primeiro, depois ordem das casas.
//
// Fora do modelo (dito na tela Sobre): cruzamento de dedos, distância entre cordas, tamanho real da mão, técnica (dedilhado × batida).
import { ehReentrante, graveDaOrdem } from './afinacao.js';
import { comGrafiaDe, mod12 } from './notas.js';

export const PADROES = Object.freeze({ casas: 15, capo: 0, max: 12, aberturaMm: 115, confortoMm: 85, maxDiferencaCasas: 5, maxDedos: 4, porRegiao: 5, limiteNos: 400000, guardar: 60 });

/** Distância (mm) da pestana à casa k numa escala de L mm. */
export const distanciaDaCasa = (k, L) => L * (1 - 2 ** (-k / 12));

/** Dedos e pestanas de uma posição, ou null se não cabe em `maxDedos`. `casas`: -1 abafada, 0 solta, n casa. */
export function digitar(casas, maxDedos = 4) {
  const n = casas.length;
  const presas = [];
  let m = Infinity;
  for (let i = 0; i < n; i++) if (casas[i] > 0) { presas.push(i); if (casas[i] < m) m = casas[i]; }
  const dedos = new Array(n).fill(0);
  if (!presas.length) return { dedos, nDedos: 0, pestanas: [], pestana: false, meias: 0 };
  const naCasa = presas.filter((i) => casas[i] === m);
  const a = naCasa[0];
  const b = naCasa[naCasa.length - 1];
  const soltaAcima = (i) => { for (let j = i + 1; j < n; j++) if (casas[j] === 0) return true; return false; };
  let pestanaValida = naCasa.length >= 2 && !soltaAcima(a);
  if (pestanaValida) for (let j = a + 1; j < b; j++) if (casas[j] === -1) pestanaValida = false;
  let grupos;
  if (pestanaValida && presas.length >= 4) grupos = [{ casa: m, cordas: naCasa, pestana: true }, ...presas.filter((i) => casas[i] !== m).map((i) => ({ casa: casas[i], cordas: [i] }))];
  else grupos = presas.map((i) => ({ casa: casas[i], cordas: [i] }));
  grupos.sort((x, y) => x.casa - y.casa || x.cordas[0] - y.cordas[0]);
  let meias = 0;
  while (grupos.length > maxDedos) {
    // meia pestana: dois grupos vizinhos (cordas adjacentes) na mesma casa, sem corda solta acima deles
    let juntou = false;
    for (let g = 0; g + 1 < grupos.length && !juntou; g++) {
      const x = grupos[g];
      const y = grupos[g + 1];
      if (x.pestana || y.pestana || x.casa !== y.casa || y.cordas[0] !== x.cordas[x.cordas.length - 1] + 1 || soltaAcima(x.cordas[0])) continue;
      if (!x.meia) meias++;
      grupos.splice(g, 2, { casa: x.casa, cordas: [...x.cordas, ...y.cordas], meia: true });
      juntou = true;
    }
    if (!juntou) return null;
  }
  const pestanas = [];
  let anterior = 0;
  grupos.forEach((g, k) => {
    const dedo = Math.max(anterior + 1, Math.min(1 + (g.casa - m), maxDedos - (grupos.length - 1 - k)));
    anterior = dedo;
    for (const i of g.cordas) dedos[i] = dedo;
    if (g.cordas.length > 1) pestanas.push({ casa: g.casa, de: g.cordas[0], ate: g.cordas[g.cordas.length - 1], dedo, meia: g.meia === true });
  });
  return { dedos, nDedos: grupos.length, pestanas, pestana: grupos.some((g) => g.pestana), meias };
}

/** O que a busca precisa saber da afinação e do acorde (máscaras por ordem e casa, notas exigidas, limites). */
function preparar(afinacao, acorde, o) {
  const n = afinacao.ordens.length;
  const F = Math.max(0, o.casas - o.capo);
  const tons = acorde.tons;
  const bitDoPc = new Map(tons.map((t, i) => [t.pc, 1 << i]));
  const graves = afinacao.ordens.map((ordem) => graveDaOrdem(ordem) + o.capo);
  // mascara[c][f]: bits das notas do acorde que a ordem c dá na casa f; -1 se alguma corda da ordem sai do acorde
  const mascara = afinacao.ordens.map((ordem) => {
    const linha = new Int32Array(F + 1);
    for (let f = 0; f <= F; f++) {
      let bits = 0;
      for (const nota of ordem.notas) { const b = bitDoPc.get(mod12(nota.midi + o.capo + f)); if (b === undefined) { bits = -1; break; } bits |= b; }
      linha[f] = ordem.soSolta && f > 0 ? -1 : bits;
    }
    return linha;
  });
  const doAcorde = tons.filter((t) => t.papel !== 'baixo');
  const baixoFora = tons.find((t) => t.papel === 'baixo') ?? null;
  const exigidos = doAcorde.filter((t) => !t.opcional).sort((x, y) => x.prioridade - y.prioridade);
  // quantas notas diferentes as ordens dão no máximo (uma ordem em oitava ou uníssono dá uma; uma ordem com notas diferentes dá mais)
  const notasPorOrdem = afinacao.ordens.map((ordem) => new Set(ordem.notas.map((nota) => nota.pc)).size);
  const cabemDepois = new Int32Array(n + 1);
  for (let i = n - 1; i >= 0; i--) cabemDepois[i] = cabemDepois[i + 1] + notasPorOrdem[i];
  // o baixo de fora do acorde ocupa uma ordem só enquanto é exigido
  const capacidade = Math.max(1, cabemDepois[0] - (baixoFora && o.exigirBaixo ? 1 : 0));
  const omitidos = exigidos.splice(capacidade);
  let exigidosBits = 0;
  for (const t of exigidos) exigidosBits |= bitDoPc.get(t.pc);
  if (baixoFora && o.exigirBaixo) exigidosBits |= bitDoPc.get(baixoFora.pc);
  const graveDoInstrumento = Math.min(...afinacao.ordens.map(graveDaOrdem));
  const bicorde = doAcorde.length <= 2;
  const minSoando = Math.min(n, bicorde || graveDoInstrumento < 36 ? 2 : 3);
  return {
    n, F, tons, bitDoPc, graves, mascara, exigidos, omitidos, exigidosBits, minSoando, baixoFora, cabemDepois,
    // acorde de duas notas (C5): tônica, quinta e oitava; mais cordas do que isso não é o que se pede
    maxSoando: bicorde ? 3 : n,
    maxMudasNoMeio: n <= 4 ? 0 : 1,
    // abafar custa pouco no baixo (acordes de 2 ou 3 cordas são a regra), muito em instrumentos de até 4 ordens (cada corda faz falta)
    custoMudaGrave: graveDoInstrumento < 36 || bicorde ? 0.3 : n <= 4 ? 2.5 : 1,
    custoMudaAguda: graveDoInstrumento < 36 || bicorde ? 0.3 : 2.5,
    pesoBaixo: ehReentrante(afinacao) || graveDoInstrumento >= 48 ? 0.35 : 2,
    duplas: afinacao.ordens.some((ordem) => ordem.notas.length > 1),
    L: afinacao.escalaMm
  };
}

const contarBits = (x) => { let c = 0; for (let v = x; v; v &= v - 1) c++; return c; };

/** Custo de uma posição válida (ver o cabeçalho). Devolve { custo, partes } ou null quando o baixo exigido não é o mais grave. */
function avaliar(casas, dig, p, acorde, o) {
  const { n, L } = p;
  let m = Infinity; let topo = 0; let baixoMidi = Infinity; let primeira = -1; let ultima = -1; let soltas = 0; let bits = 0;
  for (let i = 0; i < n; i++) {
    const f = casas[i];
    if (f < 0) continue;
    if (primeira < 0) primeira = i;
    ultima = i;
    if (f === 0) soltas++; else { if (f < m) m = f; if (f > topo) topo = f; }
    if (p.graves[i] + f < baixoMidi) baixoMidi = p.graves[i] + f;
    bits |= p.mascara[i][f];
  }
  const baixoPc = mod12(baixoMidi);
  const partes = {};
  if (acorde.baixo) {
    if (baixoPc !== acorde.baixo.pc) { if (o.exigirBaixo) return null; partes.baixo = 6; }
  } else {
    const tom = p.tons.find((t) => t.pc === baixoPc);
    const base = tom.papel === 'tonica' ? 0 : tom.papel === 'quinta' ? 2.5 : tom.papel === 'terca' ? 3.5 : 4.5;
    if (base) partes.baixo = base * p.pesoBaixo;
  }
  partes.dedos = dig.nDedos + (dig.nDedos >= 4 ? 0.25 : 0);
  const fator = p.duplas ? 1.5 : 1;
  const larguraPestana = dig.pestanas.find((x) => !x.meia);
  if (dig.pestana) { const ordens = larguraPestana.ate - larguraPestana.de + 1; partes.pestana = (0.5 + 0.25 * ordens + (o.capo + m === 1 && ordens >= 4 ? 0.5 : 0)) * fator; }
  if (dig.meias) partes.pestana = (partes.pestana ?? 0) + 1.5 * dig.meias * fator;
  let mm = 0;
  if (topo > 0) {
    mm = distanciaDaCasa(o.capo + topo, L) - distanciaDaCasa(o.capo + m, L);
    const solto = 0.6 * o.aberturaMm;
    const abertura = 0.3 * Math.min(1, mm / solto) + (mm > solto ? Math.min(1, (mm - solto) / (o.confortoMm - solto)) : 0)
      + (mm > o.confortoMm ? (6 * (mm - o.confortoMm)) / (o.aberturaMm - o.confortoMm) : 0);
    if (abertura > 0) partes.abertura = abertura;
    // aperto: dedos separados na mesma casa estreita
    const porCasa = new Map();
    const vistos = new Set();
    for (let i = 0; i < n; i++) if (casas[i] > 0 && !vistos.has(`${casas[i]}:${dig.dedos[i]}`)) { vistos.add(`${casas[i]}:${dig.dedos[i]}`); porCasa.set(casas[i], (porCasa.get(casas[i]) ?? 0) + 1); }
    let aperto = 0;
    for (const [f, q] of porCasa) if (q > 1 && distanciaDaCasa(o.capo + f, L) - distanciaDaCasa(o.capo + f - 1, L) < 16) aperto += 1.5 * (q - 1);
    if (aperto) partes.aperto = aperto;
    // dedos espalhados: dois dedos diferentes na mesma casa com mais de 2 ordens entre eles (a mão torce)
    let espalhados = 0;
    for (let i = 0; i < n; i++) {
      if (casas[i] <= 0) continue;
      for (let j = i + 1; j < n; j++) if (casas[j] === casas[i] && dig.dedos[j] === dig.dedos[i] + 1) { if (j - i > 2) espalhados += 0.5 * (j - i - 2); break; }
    }
    if (espalhados) partes.espalhados = espalhados;
    const abs = o.capo + m;
    const regiao = 0.35 * Math.max(0, Math.min(abs, 12) - 1) + Math.max(0, o.capo + topo - 12);
    if (regiao) partes.regiao = regiao;
  }
  let noMeio = 0;
  for (let i = primeira + 1; i < ultima; i++) if (casas[i] < 0) noMeio++;
  const mudas = 3 * noMeio + p.custoMudaGrave * primeira + p.custoMudaAguda * (n - 1 - ultima);
  if (mudas) partes.abafadas = mudas;
  if (soltas && (topo === 0 || o.capo + m <= 4)) partes.soltas = -0.5 * Math.min(4, soltas);
  let faltas = 0;
  const faltam = [];
  for (const t of p.tons) {
    if (t.papel === 'baixo' || !t.opcional || (bits & p.bitDoPc.get(t.pc))) continue;
    faltas += 0.5;
    faltam.push(t.rotulo);
  }
  if (faltas) partes.notas = faltas;
  let custo = 0;
  for (const v of Object.values(partes)) custo += v;
  return { custo, partes, baixoMidi, baixoPc, mm, m: topo > 0 ? m : 0, topo, faltam };
}

function buscar(afinacao, acorde, o) {
  const p = preparar(afinacao, acorde, o);
  const { n, F, mascara } = p;
  const casas = new Array(n).fill(-1);
  let achados = [];
  let teto = Infinity;
  let nos = 0;
  let truncada = false;
  const guardar = () => {
    const dig = digitar(casas, o.maxDedos);
    if (!dig) return;
    const a = avaliar(casas, dig, p, acorde, o);
    if (!a || a.custo > teto) return;
    achados.push({ casas: casas.slice(), dedos: dig.dedos, pestanas: dig.pestanas, nDedos: dig.nDedos, ...a });
    if (achados.length > 3000) {
      achados.sort((x, y) => x.custo - y.custo);
      achados.length = 800;
      teto = achados[799].custo;
    }
  };
  // orçamento de nós por casa de partida: com muitas ordens a busca é cortada em cada região, nunca numa só (o resultado avisa: truncada)
  const porCasa = Math.max(20000, Math.floor(o.limiteNos / (F + 1)));
  for (let m = 0; m <= F; m++) {
    let topo = m;
    let nosDaCasa = 0;
    let parar = false;
    // depois[i]: notas que as ordens de i em diante ainda podem dar nesta janela
    const depois = new Int32Array(n + 1);
    for (let i = n - 1; i >= 0; i--) {
      let bits = mascara[i][0] > 0 ? mascara[i][0] : 0;
      if (m > 0) for (let f = m; f <= Math.min(F, m + o.maxDiferencaCasas); f++) if (mascara[i][f] > 0) bits |= mascara[i][f];
      depois[i] = depois[i + 1] | bits;
    }
    if ((p.exigidosBits & ~depois[0]) !== 0) continue;
    if (m > 0) while (topo < F && topo - m < o.maxDiferencaCasas && distanciaDaCasa(o.capo + topo + 1, p.L) - distanciaDaCasa(o.capo + m, p.L) <= o.aberturaMm) topo++;
    // i: ordem atual; bits: notas já cobertas; naCasa: notas na casa m; grupos: blocos de notas acima de m (vizinhas na mesma casa contam 1);
    // soando; mudasPendentes: abafadas desde a última que soa; noMeio: abafadas entre cordas que soam
    const descer = (i, bits, naCasa, grupos, soando, mudasPendentes, noMeio) => {
      if (parar) return;
      nos++;
      if (++nosDaCasa > porCasa) { parar = true; truncada = true; return; }
      if (i === n) {
        if ((m > 0 && naCasa === 0) || soando < p.minSoando || soando > p.maxSoando || (bits & p.exigidosBits) !== p.exigidosBits) return;
        guardar();
        return;
      }
      const restam = n - i;
      if (soando + restam < p.minSoando || soando > p.maxSoando) return;
      const faltam = p.exigidosBits & ~bits;
      if (faltam && ((faltam & ~depois[i]) !== 0 || contarBits(faltam) > p.cabemDepois[i])) return;
      const linha = mascara[i];
      // solta
      if (linha[0] >= 0) {
        const meio = soando > 0 ? noMeio + mudasPendentes : 0;
        if (meio <= p.maxMudasNoMeio) { casas[i] = 0; descer(i + 1, bits | linha[0], naCasa, grupos, soando + 1, 0, meio); }
      }
      if (m > 0) {
        for (let f = m; f <= topo; f++) {
          if (linha[f] < 0) continue;
          const meio = soando > 0 ? noMeio + mudasPendentes : 0;
          if (meio > p.maxMudasNoMeio) break;
          const novoGrupo = f > m && !(i > 0 && casas[i - 1] === f) ? 1 : 0;
          const na = naCasa + (f === m ? 1 : 0);
          if ((na > 0 ? 1 : 0) + grupos + novoGrupo > o.maxDedos) continue;
          casas[i] = f;
          descer(i + 1, bits | linha[f], na, grupos + novoGrupo, soando + 1, 0, meio);
        }
      }
      casas[i] = -1;
      descer(i + 1, bits, naCasa, grupos, soando, soando > 0 ? mudasPendentes + 1 : 0, noMeio);
    };
    descer(0, 0, 0, 0, 0, 0, 0);
  }
  return { p, achados, nos, truncada };
}

/** `c` é a posição `a` com mais cordas abafadas (e nada diferente). */
const mesmaComMaisAbafadas = (a, c) => { for (let i = 0; i < a.length; i++) if (a[i] !== c[i] && c[i] !== -1) return false; return true; };

/**
 * Posições de `acorde` em `afinacao`, da mais confortável para a menos.
 * @param {{ordens: object[], escalaMm: number}} afinacao  de afinacao.js
 * @param {object} acorde  de cifra.js (interpretarCifra)
 * @param {{casas?: number, capo?: number, max?: number, aberturaMm?: number, confortoMm?: number, limiteNos?: number}} [opcoes]
 *   casas: número de casas do instrumento; capo: casa do capotraste (as casas devolvidas contam a partir dele e o acorde é o que soa).
 * @returns {{posicoes: object[], total: number, exigidos: string[], omitidos: string[], baixoRelaxado: boolean, truncada: boolean, nos: number}}
 */
export function gerarPosicoes(afinacao, acorde, opcoes = {}) {
  const o = { ...PADROES, ...opcoes, exigirBaixo: acorde.baixo != null };
  o.capo = Math.max(0, Math.min(o.capo, o.casas));
  let r = buscar(afinacao, acorde, o);
  let baixoRelaxado = false;
  if (!r.achados.length && o.exigirBaixo) {
    r = buscar(afinacao, acorde, { ...o, exigirBaixo: false });
    baixoRelaxado = r.achados.length > 0;
  }
  const { p } = r;
  const chave = (x) => x.casas.join(',');
  const ordenados = r.achados.sort((x, y) => x.custo - y.custo || x.m - y.m || (chave(x) < chave(y) ? -1 : 1)).slice(0, 600);
  const aceitos = [];
  for (const c of ordenados) if (!aceitos.some((a) => a.baixoPc === c.baixoPc && mesmaComMaisAbafadas(a.casas, c.casas))) aceitos.push(c);
  // primeira leva com no máximo `porRegiao` por região de 4 casas; o restante vem depois, na ordem de custo
  const leva = [];
  const depois = [];
  const porRegiao = new Map();
  for (const c of aceitos) {
    const regiao = c.m === 0 ? 0 : Math.floor((c.m - 1) / 4);
    const q = porRegiao.get(regiao) ?? 0;
    if (leva.length < o.max && q < o.porRegiao) { leva.push(c); porRegiao.set(regiao, q + 1); } else depois.push(c);
  }
  const tomDoPc = new Map(p.tons.map((t) => [t.pc, t]));
  const posicoes = [...leva, ...depois].slice(0, o.guardar).map((c) => ({
    casas: c.casas, dedos: c.dedos, pestanas: c.pestanas, nDedos: c.nDedos,
    custo: Math.round(c.custo * 1000) / 1000, partes: c.partes, aberturaMm: Math.round(c.mm * 10) / 10,
    baixoPc: c.baixoPc, faltam: c.faltam,
    // desenho: da 1ª casa quando tudo cabe em 5 casas; senão, a partir da casa mais baixa presa
    inicio: c.topo <= 5 ? 1 : c.m, fim: c.topo,
    notas: c.casas.map((f, i) => {
      if (f < 0) return null;
      return afinacao.ordens[i].notas.map((nota) => {
        const midi = nota.midi + o.capo + f;
        const tom = tomDoPc.get(mod12(midi));
        return { midi, pc: tom.pc, rotulo: tom.rotulo, papel: tom.papel, nota: comGrafiaDe(midi, tom.nota) };
      });
    })
  }));
  return {
    posicoes, total: aceitos.length, exigidos: p.exigidos.map((t) => t.rotulo), omitidos: p.omitidos.map((t) => t.rotulo),
    baixoRelaxado, truncada: r.truncada, nos: r.nos
  };
}

/** Casas de uma posição como texto: "x32010"; com casa de dois dígitos, separadas por hífen ("x-10-12-12-11-10"). */
export function textoDasCasas(casas) {
  const t = casas.map((f) => (f < 0 ? 'x' : String(f)));
  return casas.some((f) => f > 9) ? t.join('-') : t.join('');
}

/** Lê "x32010", "x 3 2 0 1 0" ou "x-10-12-12-11-10". Devolve o vetor de casas ou null. */
export function lerCasas(texto, nOrdens = null) {
  const s = String(texto ?? '').trim().toLowerCase();
  if (!s) return null;
  // sem separador, cada caractere é uma casa; a exceção é o instrumento de uma ordem só ("10" é a 10ª casa)
  const partes = /[\s,\-–.|]/.test(s) ? s.split(/[\s,\-–.|]+/).filter(Boolean) : nOrdens === 1 ? [s] : [...s];
  const casas = partes.map((x) => (x === 'x' || x === '×' ? -1 : /^\d{1,2}$/.test(x) ? Number(x) : NaN));
  if (casas.some(Number.isNaN) || (nOrdens != null && casas.length !== nOrdens)) return null;
  return casas;
}
