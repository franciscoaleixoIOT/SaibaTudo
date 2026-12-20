#!/usr/bin/env node
// Mede o gerador de posições, a busca de afinações e o otimizador de progressões em instrumentos de 4 a 12 cordas (e ordens duplas).
//   node tools/medir_gerador.mjs            tabela com mediana e pior caso, em milissegundos
//   node tools/medir_gerador.mjs --json     o mesmo, em JSON
//   node tools/medir_gerador.mjs --gate     falha (exit 1) se houver regressão acima dos tetos folgados de CI
import { performance } from 'node:perf_hooks';
import { interpretarAfinacao } from '../src/acordes/js/nucleo/afinacao.js';
import { interpretarCifra } from '../src/acordes/js/nucleo/cifra.js';
import { gerarPosicoes } from '../src/acordes/js/nucleo/posicoes.js';
import { lerProgressao, otimizarProgressao } from '../src/acordes/js/nucleo/progressao.js';
import { afinacoesParaAcorde } from '../src/acordes/js/nucleo/tensao.js';

const INSTRUMENTOS = [
  ['ukulele (4)', 'G4 C4 E4 A4'], ['cavaquinho (4)', 'D4 G4 B4 D5'], ['bandolim (4 ordens duplas)', 'G3G3 D4D4 A4A4 E5E5'], ['baixo (5)', 'B0 E1 A1 D2 G2'],
  ['banjo (5)', 'G4 D3 G3 B3 D4'], ['violão (6)', 'E2 A2 D3 G3 B3 E4'], ['violão 7 cordas', 'B1 E2 A2 D3 G3 B3 E4'], ['8 cordas', 'F#1 B1 E2 A2 D3 G3 B3 E4'],
  ['viola caipira (5 ordens duplas)', 'A3A2 D4D3 F#3F#3 A3A3 D4D4'], ['10 cordas', 'C2 G2 D3 A3 E4 B1 F#2 C#3 G#3 D#4'], ['violão 12 (6 ordens duplas)', 'E3E2 A3A2 D4D3 G4G3 B3B3 E4E4'],
  ['12 cordas simples', 'C2 D2 E2 F2 G2 A2 B2 C3 D3 E3 F3 G3']
];
const CIFRAS = ['C', 'Am', 'G7', 'F#m7b5', 'Bbmaj7', 'Dsus4', 'E7#9', 'C/E', 'Cm11', 'G13', 'Adim7', 'D6/9'];
const ABERTAS = ['Cm', 'D', 'G', 'Dsus4', 'Em7', 'C6'];
const mediana = (v) => { const o = v.slice().sort((a, b) => a - b); return o[Math.floor(o.length / 2)]; };
const medir = (fn) => { const t = performance.now(); const r = fn(); return [performance.now() - t, r]; };

const linhas = [];
for (const [nome, texto] of INSTRUMENTOS) {
  const af = interpretarAfinacao(texto);
  gerarPosicoes(af, interpretarCifra('C')); // aquece
  const tempos = []; let truncadas = 0; let pior = ['', 0]; let nos = 0;
  for (const c of CIFRAS) {
    const acorde = interpretarCifra(c);
    const [ms, r] = medir(() => gerarPosicoes(af, acorde));
    tempos.push(ms); nos = Math.max(nos, r.nos ?? 0); if (r.truncada) truncadas++; if (ms > pior[1]) pior = [c, ms];
  }
  const tAf = ABERTAS.map((c) => medir(() => afinacoesParaAcorde(af, interpretarCifra(c)))[0]);
  linhas.push({ instrumento: nome, ordens: af.ordens.length, medianaMs: +mediana(tempos).toFixed(1), piorMs: +pior[1].toFixed(1), piorCifra: pior[0], truncadas, nosMax: nos,
    afinacoesMedianaMs: +mediana(tAf).toFixed(1), afinacoesPiorMs: +Math.max(...tAf).toFixed(1) });
}

// Benchmark do otimizador global de progressões no violão (6)
const violao = interpretarAfinacao('E2 A2 D3 G3 B3 E4');
const prog = lerProgressao('C - G - Am - F - Dm7 - G7');
const [progMs] = medir(() => otimizarProgressao(violao, prog.itens));
const progResumo = { progressao: 'C - G - Am - F - Dm7 - G7', ms: +progMs.toFixed(1) };

if (process.argv.includes('--json')) console.log(JSON.stringify({ instrumentos: linhas, progressao: progResumo }, null, 1));
else {
  console.log(`Gerador de posições: ${CIFRAS.length} cifras por instrumento; afinações: ${ABERTAS.length} acordes. Node ${process.version}.`);
  console.log('instrumento'.padEnd(34) + 'mediana'.padStart(9) + 'pior'.padStart(9) + '  cifra'.padEnd(10) + 'trunc.'.padStart(7) + 'nós máx.'.padStart(10) + 'afin. med.'.padStart(12) + 'afin. pior'.padStart(12));
  for (const l of linhas) console.log(l.instrumento.padEnd(34) + `${l.medianaMs} ms`.padStart(9) + `${l.piorMs} ms`.padStart(9) + `  ${l.piorCifra}`.padEnd(10) + String(l.truncadas).padStart(7) + String(l.nosMax).padStart(10) + `${l.afinacoesMedianaMs} ms`.padStart(12) + `${l.afinacoesPiorMs} ms`.padStart(12));
  console.log(`Otimizador de progressão (${progResumo.progressao}, violão): ${progResumo.ms} ms`);
}

if (process.argv.includes('--gate')) {
  const falhas = [];
  for (const l of linhas) {
    const limiteMed = l.ordens <= 5 ? 30 : l.ordens === 6 ? 70 : l.ordens <= 8 ? 160 : 400;
    const limitePior = l.ordens <= 5 ? 100 : l.ordens === 6 ? 220 : l.ordens <= 8 ? 600 : 1500;
    if (l.medianaMs > limiteMed) falhas.push(`${l.instrumento}: mediana ${l.medianaMs}ms > ${limiteMed}ms`);
    if (l.piorMs > limitePior) falhas.push(`${l.instrumento}: pior ${l.piorMs}ms (${l.piorCifra}) > ${limitePior}ms`);
    if (l.ordens <= 6 && l.truncadas > 0) falhas.push(`${l.instrumento}: ${l.truncadas} busca(s) truncada(s) (esperado 0)`);
    if (l.afinacoesPiorMs > 120) falhas.push(`${l.instrumento}: afinações pior ${l.afinacoesPiorMs}ms > 120ms`);
  }
  if (progResumo.ms > 450) falhas.push(`progressão (6 acordes no violão): ${progResumo.ms}ms > 450ms`);
  if (falhas.length) {
    console.error('✖ Gate de benchmark reprovado:\n  - ' + falhas.join('\n  - '));
    process.exit(1);
  }
  console.log('✔ Gate de benchmark aprovado');
}
