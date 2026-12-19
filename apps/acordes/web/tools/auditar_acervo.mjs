// Auditoria harmônica e de tocabilidade do acervo de domínio público do SaibaTudo Acordes.
// Verifica para cada obra em web/src/acordes/js/acervo/dados.js:
//   - análise de cifra válida (`analisarMusica`)
//   - detecção de tonalidade e graus romanos (`analisarHarmonia`)
//   - sugestão determinística de capotraste (`sugerirCapotraste`)
//   - existência de pelo menos 1 posição tocável no violão padrão para todo acorde (`gerarPosicoes`)
// Uso: node web/tools/auditar_acervo.mjs [--json]
import { ACERVO } from '../src/acordes/js/acervo/dados.js';
import { interpretarAfinacao } from '../src/acordes/js/nucleo/afinacao.js';
import { analisarHarmonia, sugerirCapotraste } from '../src/acordes/js/nucleo/harmonia.js';
import { analisarMusica } from '../src/acordes/js/nucleo/musica.js';
import { gerarPosicoes } from '../src/acordes/js/nucleo/posicoes.js';

const violao = interpretarAfinacao('E2 A2 D3 G3 B3 E4');
const obras = Array.isArray(ACERVO) ? ACERVO : [];
const emJson = process.argv.includes('--json');

const relatorio = [];
const falhas = [];

for (const obra of obras) {
  const analise = analisarMusica(obra.texto);
  const cifrasUnicas = analise.acordes.map((a) => a.cifra);
  const harmonia = analisarHarmonia(analise.acordes);
  const capo = sugerirCapotraste(analise.acordes, violao);
  const semPosicao = [];
  for (const item of analise.acordes) {
    const pos = gerarPosicoes(violao, item.acorde, { max: 3 });
    if (!pos.posicoes.length) semPosicao.push(item.cifra);
  }
  const diatonicos = harmonia.acordes.filter((c) => !c.fora).length;
  const totalAc = harmonia.acordes.length || cifrasUnicas.length;
  const pctDiatonico = totalAc ? Math.round((diatonicos / totalAc) * 100) : 0;

  if (!cifrasUnicas.length) falhas.push(`${obra.id}: sem acordes reconhecidos`);
  if (!harmonia.tom) falhas.push(`${obra.id}: não foi possível estimar tonalidade`);
  if (semPosicao.length) falhas.push(`${obra.id}: acordes sem posição no violão: ${semPosicao.join(', ')}`);

  relatorio.push({
    id: obra.id,
    titulo: obra.titulo,
    acordes: cifrasUnicas.length,
    tom: harmonia.tom?.nome ?? null,
    pctDiatonico,
    capoSugerido: capo.melhor?.capo ?? 0,
    semPosicao,
  });
}

if (emJson) {
  console.log(JSON.stringify({ totalObras: obras.length, falhas, obras: relatorio }, null, 2));
} else {
  console.log(`Auditoria harmônica do acervo (${obras.length} obras):`);
  for (const r of relatorio) {
    const capoTxt = r.capoSugerido > 0 ? ` | capo sugerido: casa ${r.capoSugerido}` : '';
    console.log(`  - ${r.id}: ${r.acordes} acordes | tom ${r.tom ?? '?'} (${r.pctDiatonico}% diatônicos)${capoTxt}`);
  }
  if (falhas.length) {
    console.error(`\nFALHAS (${falhas.length}):`);
    for (const f of falhas) console.error(`  ✖ ${f}`);
  } else {
    console.log(`✔ Todas as ${obras.length} obras possuem tonalidade detectada e 100% dos acordes tocáveis no violão padrão.`);
  }
}

process.exit(falhas.length ? 1 : 0);
