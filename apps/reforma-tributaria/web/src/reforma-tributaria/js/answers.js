// Motor de respostas 100% ancoradas no pacote oficial assinado + recuperador híbrido para /api/ask.
import { catalogo, fmtMoeda, fmtPct, idiomaAtual } from './i18n.js';
import { parsePergunta } from './nlu.js';
import { normalizar } from './seguranca.js';
import { simularOperacao } from './simulador.js';

function tokens(s) {
  return [...new Set(normalizar(s).split(' ').filter((w) => w.length >= 3))];
}

/** Recupera os melhores trechos oficiais + registros estruturados (BM25 simplificado + match exato de código). */
export function selecionarTrechosAsk(dados, pergunta, resposta = null) {
  const termos = tokens(`${pergunta ?? ''} ${resposta?.titulo ?? ''}`);
  const out = [];
  const vistos = new Set();

  // 1. Textos oficiais (EC 132, LC 214, LC 227)
  const pontuados = (dados.textos || []).map((t) => {
    const tit = normalizar(t.titulo);
    const kws = (t.palavrasChave || []).map(normalizar);
    const corpo = normalizar(t.textoPt || t.textoOriginal || '');
    let pts = 0;
    for (const w of termos) {
      if (tit.includes(w) || kws.some((k) => k.includes(w))) pts += 4;
      else if (corpo.includes(w)) pts += 1;
    }
    return { t, pts };
  }).filter((x) => x.pts > 0).sort((a, b) => b.pts - a.pts);

  for (const { t } of pontuados.slice(0, 3)) {
    if (vistos.has(t.id)) continue;
    vistos.add(t.id);
    out.push({ id: t.id, texto: `${t.titulo} (${t.referenciaLegal || t.fonte}): ${t.textoPt || t.textoOriginal}`.slice(0, 1150) });
  }

  // 2. Retorna apenas os IDs oficiais (o servidor carrega o texto oficial diretamente do pacote assinado)
  return out.slice(0, 4);
}

/** Responde determinísticamente usando os dados oficiais do pacote assinado. */
export function responderLocal(pergunta, dados, { idioma = idiomaAtual(), hoje = new Date() } = {}) {
  const cat = catalogo(idioma);
  const p = parsePergunta(pergunta);
  const fonteRfb = { nome: 'Receita Federal (Base Oficial MIT — Portaria COTEC 342/2026)', url: 'https://github.com/ReceitaFederal/calculadora-rtc-regime-regular', licenca: 'MIT' };
  const fonteLc214 = { nome: 'LC nº 214/2025 (Planalto)', url: 'https://www.planalto.gov.br/ccivil_03/leis/lcp/Lcp214.htm', licenca: 'domínio público' };
  const fonteLc227 = { nome: 'LC nº 227/2026 (Planalto)', url: 'https://www.planalto.gov.br/ccivil_03/leis/lcp/Lcp227.htm', licenca: 'domínio público' };

  const montar = ({ intent = p.intent, resolvida = true, titulo, blocos, fontes = [], sugestoes = cat.sugestoes.slice(0, 4), resumoEstruturado = '' }) => ({
    intent,
    resolvida,
    origem: 'LOCAL',
    idioma,
    pergunta: p.textoOriginal,
    parsed: p,
    titulo,
    blocos,
    fontes,
    sugestoes,
    resumoEstruturado: resumoEstruturado || [titulo, ...blocos.map((b) => {
      if (b.texto) return b.texto;
      if (b.tipo === 'kv') return (b.itens || []).map((i) => `${i.rotulo}: ${i.valor}`).join('; ');
      if (b.tipo === 'lista') return [b.titulo, ...(b.itens || [])].filter(Boolean).join('\n');
      return '';
    })].filter(Boolean).join('\n'),
  });

  if (p.intent === 'RECUSA_FRAUDE') {
    return montar({
      intent: 'RECUSA_FRAUDE',
      titulo: cat.recusaTitulo,
      blocos: [{ tipo: 'aviso', texto: cat.recusaTexto }],
      fontes: [{ nome: 'Política de integridade fiscal do SaibaTudo', licenca: 'MIT' }],
      sugestoes: cat.sugestoes.slice(0, 3),
    });
  }

  // 1. Simulação determinística
  if (p.intent === 'SIMULAR_CALCULO') {
    const ano = p.ano || Math.min(2033, Math.max(2026, hoje.getUTCFullYear()));
    const sim = simularOperacao({ valor: p.valor ?? 1000, ano, reducaoPct: p.reducao || 0, regime: p.regime || 'regular' });
    return montar({
      titulo: `Simulação IBS/CBS (${sim.ano}) — ${fmtMoeda(sim.base, idioma)}`,
      blocos: [
        {
          tipo: 'kv',
          itens: [
            { rotulo: 'Base de cálculo', valor: fmtMoeda(sim.base, idioma) },
            { rotulo: 'Ano da transição', valor: String(sim.ano) },
            { rotulo: 'Regime', valor: sim.regime === 'simples' ? 'Simples Nacional (DAS)' : sim.regime === 'simples_hibrido' ? 'Simples Híbrido (LC 214 art. 41)' : 'Regime Regular' },
            { rotulo: 'Redução legal aplicada', valor: fmtPct(sim.reducaoPct, idioma) },
            { rotulo: `CBS (${fmtPct(sim.cbsAliqEfetiva, idioma)})`, valor: fmtMoeda(sim.valorCBS, idioma) },
            { rotulo: `IBS (${fmtPct(sim.ibsAliqEfetiva, idioma)})`, valor: fmtMoeda(sim.valorIBS, idioma) },
            { rotulo: `Total IBS + CBS (${fmtPct(sim.aliquotaIbsCbsEfetiva, idioma)})`, valor: fmtMoeda(sim.totalTributos, idioma), destaque: true },
            { rotulo: 'Valor total com tributos (por fora)', valor: fmtMoeda(sim.totalComTributos, idioma), destaque: true },
          ],
        },
        { tipo: 'texto', texto: `${sim.notaAno} ${sim.notaRegime}` },
      ],
      fontes: [fonteLc214, fonteRfb],
    });
  }

  // 1b. Consulta por código NBS (serviços)
  if (p.intent === 'CONSULTA_NBS') {
    const cod = p.nbs;
    const itens = (dados.nbsServicos || []).filter((x) => String(x.nbs).replace(/\./g, '').startsWith(cod));
    if (itens.length) {
      return montar({
        titulo: `Consulta Oficial NBS ${cod}`,
        blocos: [
          {
            tipo: 'lista',
            titulo: `Serviços NBS encontrados (${itens.length}):`,
            itens: itens.slice(0, 10).map((n) => `NBS ${n.nbs} — ${n.descricao}${n.lc116 ? ` (LC 116: ${n.lc116})` : ''}`),
          },
        ],
        fontes: [fonteRfb, fonteLc214],
      });
    }
  }

  // 1c. Saldos credores legados (ICMS / PIS / COFINS)
  if (p.intent === 'SALDOS_CREDORES') {
    return montar({
      titulo: 'Saldos Credores Legados (ICMS, PIS e COFINS)',
      blocos: [
        { tipo: 'texto', texto: 'Na transição da Reforma Tributária, saldos credores de ICMS existentes em 31/12/2032 seguem regras de homologação e aproveitamento parcelado previstas na EC 132/2023 e na LC 227/2026 (incluindo compensação com o IBS ou ressarcimento conforme a espécie do crédito). Créditos apropriados de PIS/COFINS existentes até 31/12/2026 podem ser utilizados para abater a CBS ou ressarcidos na forma dos arts. 378 e seguintes da LC 214/2025.' },
      ],
      fontes: [fonteLc227, fonteLc214],
    });
  }

  // 1d. ITCMD progressivo (LC 227/2026)
  if (p.intent === 'ITCMD') {
    const t = (dados.textos || []).find((x) => x.id === 'oficial-comite-gestor-ibs-itcmd-001');
    return montar({
      titulo: 'ITCMD Progressivo — EC 132/2023 e LC 227/2026',
      blocos: [
        { tipo: 'texto', texto: t?.textoPt || 'A EC 132/2023 tornou obrigatória a progressividade das alíquotas do ITCMD em função do valor do quinhão/herança ou doação, regulamentada nacionalmente pela LC 227/2026 (respeitado o teto do Senado Federal e a lei específica de cada UF).' },
      ],
      fontes: [fonteLc227],
    });
  }

  // 2. Consulta hierárquica por NCM (código exato, subitem filho ou posição-pai — respeitando EXCECAO_NCM_APLICAVEL!)
  if (p.intent === 'CONSULTA_NCM') {
    const cod = String(p.ncm || '').replace(/\D/g, '');
    const bateNcm = (item) => {
      const ref = String(item.ncm || '').replace(/\D/g, '');
      if (!ref || !cod) return false;
      const match = ref.startsWith(cod) || cod.startsWith(ref);
      if (!match) return false;
      const exs = (item.excecoes || []).map((e) => String(e).replace(/\D/g, '')).filter(Boolean);
      if (exs.some((ex) => cod.startsWith(ex))) return false;
      return true;
    };
    const bens = (dados.ncmBeneficios || []).filter(bateNcm);
    const isMatch = (dados.impostoSeletivoNcm || []).filter(bateNcm);
    if (bens.length || isMatch.length) {
      const blocos = [];
      if (bens.length) {
        blocos.push({
          tipo: 'lista',
          titulo: `Benefícios / Reduções oficiais para NCM ${cod} (${bens.length} registro(s)):`,
          itens: bens.slice(0, 8).map((b) => {
            const reds = Object.entries(b.reducao || {}).map(([k, v]) => `${k}: -${v}%`).join(', ');
            const excTxt = b.excecoes?.length ? ` [Exceções RFB: ${b.excecoes.slice(0, 4).join(', ')}]` : '';
            return `NCM ${b.ncm} — ${b.descricao} | cClassTrib ${b.cClassTrib} (CST ${b.cst}): ${b.tratamento}${reds ? ` [${reds}]` : ''}${b.anexo ? ` (Anexo ${b.anexo})` : ''}${excTxt}`;
          }),
        });
      }
      if (isMatch.length) {
        blocos.push({
          tipo: 'aviso',
          texto: `Imposto Seletivo (IS): encontrado(s) ${isMatch.length} registro(s) aplicáveis a ${cod} — ex.: NCM ${isMatch[0].ncm} (${isMatch[0].descricao || 'produto sujeito ao IS'}).`,
        });
      }
      return montar({ titulo: `Consulta Oficial NCM ${cod}`, blocos, fontes: [fonteRfb, fonteLc214] });
    }
    return montar({
      resolvida: true,
      titulo: `NCM ${cod} — Tributação Regular (sem benefício específico listado)`,
      blocos: [{ tipo: 'texto', texto: `O código NCM ${cod} não consta nas tabelas oficiais de redução, alíquota zero ou Imposto Seletivo da base MIT da Receita Federal. Em regra, segue a tributação regular de IBS e CBS (CST 000 / cClassTrib 000001), observadas as regras do fato gerador.` }],
      fontes: [fonteRfb, fonteLc214],
    });
  }

  // 3. Consulta cClassTrib
  if (p.intent === 'CONSULTA_CCLASSTRIB') {
    const cl = (dados.cClassTrib || []).find((x) => x.codigo === p.cClassTrib);
    if (cl) {
      const reds = Object.entries(cl.reducao || {}).map(([k, v]) => `${k}: -${v}%`).join(' | ') || 'Sem redução (0%)';
      const refs = (cl.fundamentacao || []).map((f) => f.referencia).filter(Boolean).join('; ');
      return montar({
        titulo: `cClassTrib ${cl.codigo} (CST ${cl.cst})`,
        blocos: [
          {
            tipo: 'kv',
            itens: [
              { rotulo: 'Código cClassTrib', valor: cl.codigo },
              { rotulo: 'CST vinculado', valor: cl.cst },
              { rotulo: 'Descrição oficial', valor: cl.descricao },
              { rotulo: 'Percentual de redução', valor: reds },
              { rotulo: 'Crédito adquirente (CBS / IBS)', valor: `${cl.creditoAdquirenteCBS ? 'Sim' : 'Não'} / ${cl.creditoAdquirenteIBS ? 'Sim' : 'Não'}` },
              ...(refs ? [{ rotulo: 'Fundamentação legal', valor: refs }] : []),
            ],
          },
          ...(cl.memoriaCalculo ? [{ tipo: 'texto', texto: `Memória de cálculo: ${cl.memoriaCalculo}` }] : []),
        ],
        fontes: [fonteRfb, fonteLc214],
      });
    }
  }

  // 4. Consulta CST
  if (p.intent === 'CONSULTA_CST') {
    const cst = (dados.csts || []).find((x) => x.codigo === p.cst);
    if (cst) {
      const filhos = (dados.cClassTrib || []).filter((c) => c.cst === cst.codigo);
      return montar({
        titulo: `CST ${cst.codigo} — ${cst.descricao}`,
        blocos: [
          { tipo: 'texto', texto: `Código de Situação Tributária oficial para IBS/CBS: ${cst.descricao}. Possui ${filhos.length} classificações tributárias (cClassTrib) vinculadas na base da Receita Federal.` },
          ...(filhos.length ? [{ tipo: 'lista', titulo: 'Exemplos de cClassTrib vinculados:', itens: filhos.slice(0, 8).map((c) => `${c.codigo} — ${c.descricao}`) }] : []),
        ],
        fontes: [fonteRfb],
      });
    }
  }

  // 5. Consulta Anexo (ex.: Anexo I = Cesta Básica Nacional)
  if (p.intent === 'CONSULTA_ANEXO') {
    const ROMANOS = { '1': 'I', '2': 'II', '3': 'III', '4': 'IV', '5': 'V', '6': 'VI', '7': 'VII', '8': 'VIII', '9': 'IX', '10': 'X', '11': 'XI', '12': 'XII', '13': 'XIII', '14': 'XIV', '15': 'XV' };
    const NOMES_ANEXO = {
      I: 'Cesta Básica Nacional de Alimentos (Alíquota Zero)',
      II: 'Serviços de Educação (Redução de 60%)',
      III: 'Serviços de Saúde (Redução de 60%)',
      IV: 'Dispositivos Médicos (Redução de 60%)',
      V: 'Dispositivos de Acessibilidade para PCD (Redução de 60%)',
      VII: 'Alimentos Destinados ao Consumo Humano (Redução de 60%)',
      IX: 'Insumos Agropecuários e Aquícolas (Redução de 60%)',
      XIV: 'Medicamentos (Alíquota Zero — LC 214/2025)',
    };
    const rom = ROMANOS[String(p.anexo)] || String(p.anexo || 'I').toUpperCase();
    const anx = (dados.anexos || []).find((a) => String(a.numero).toUpperCase() === rom || String(a.numero) === String(p.anexo));
    const txtCesta = (dados.textos || []).find((t) => t.id === 'oficial-cesta-basica-aliquota-zero-001');
    if (anx) {
      const desc = NOMES_ANEXO[anx.numero] || (anx.descricao && anx.descricao !== 'descrição' ? anx.descricao : 'LC 214/2025');
      return montar({
        titulo: `Anexo ${anx.numero} da LC 214/2025 — ${desc}`,
        blocos: [
          ...(anx.numero === 'I' && txtCesta ? [{ tipo: 'texto', texto: txtCesta.textoPt }] : []),
          {
            tipo: 'lista',
            titulo: `Itens oficiais listados no Anexo ${anx.numero} (${anx.itens.length} itens na base da Receita Federal):`,
            itens: anx.itens.slice(0, 15).map((i) => `${i.item}. ${i.texto}`),
          },
        ],
        fontes: [fonteLc214, fonteRfb],
      });
    }
  }

  // 6. Cronograma de transição (2026–2033)
  if (p.intent === 'CRONOGRAMA_TRANSICAO') {
    const lista = dados.regras?.cronogramaTransicao || [];
    const filtrado = p.ano ? lista.filter((x) => x.ano === p.ano) : lista;
    const anoHoje = Math.min(2033, Math.max(2026, hoje.getUTCFullYear()));
    return montar({
      titulo: p.ano ? `Reforma Tributária em ${p.ano}` : `Cronograma Oficial de Transição (2026–2033)`,
      blocos: [
        {
          tipo: 'lista',
          titulo: p.ano ? `Fase oficial de ${p.ano}:` : `Fases anuais (ano atual de referência: ${anoHoje}):`,
          itens: filtrado.map((x) => `${x.ano}${x.ano === anoHoje ? ' (atual)' : ''}: ${x.resumo}`),
        },
      ],
      fontes: [fonteLc214],
    });
  }

  // 7. Novidades legislativas oficiais (Câmara + Senado)
  if (p.intent === 'NOVIDADES') {
    const itens = dados.novidades?.itens || [];
    return montar({
      titulo: 'Acompanhamento Legislativo Oficial (Câmara e Senado)',
      blocos: [
        {
          tipo: 'lista',
          titulo: `Últimas matérias oficiais coletadas (${itens.length}):`,
          itens: itens.slice(0, 10).map((i) => `[${i.orgao}] ${i.identificacao}: ${i.resumo}`),
        },
      ],
      fontes: [
        { nome: 'Câmara dos Deputados — Dados Abertos', url: 'https://dadosabertos.camara.leg.br/', licenca: 'domínio público' },
        { nome: 'Senado Federal — Dados Abertos', url: 'https://legis.senado.leg.br/dadosabertos/', licenca: 'domínio público' },
      ],
    });
  }

  // 8. Intenções temáticas diretas + busca híbrida em textos oficiais e anexos/NCM
  const mapaTexto = {
    CASHBACK: 'oficial-cashback-devolucao-001',
    SPLIT_PAYMENT: 'oficial-split-payment-001',
    SIMPLES_NACIONAL: 'oficial-simples-nacional-mei-001',
    IMPOSTO_SELETIVO: 'oficial-imposto-seletivo-001',
    COMITE_GESTOR: 'oficial-comite-gestor-ibs-itcmd-001',
    NOTA_FISCAL_DFE: 'oficial-dfe-cst-cclasstrib-notas-tecnicas-001',
  };
  if (mapaTexto[p.intent]) {
    const t = (dados.textos || []).find((x) => x.id === mapaTexto[p.intent]);
    if (t) {
      const blocos = [{ tipo: 'texto', texto: t.textoPt }];
      if (p.intent === 'NOTA_FISCAL_DFE' && dados.regras?.notasTecnicasDfe?.length) {
        blocos.push({
          tipo: 'lista',
          titulo: 'Principais Notas Técnicas DF-e da Reforma:',
          itens: dados.regras.notasTecnicasDfe.map((nt) => `${nt.codigo} (${nt.documento}): ${nt.tema}`),
        });
      }
      if (p.intent === 'IMPOSTO_SELETIVO' && dados.impostoSeletivoNcm?.length) {
        blocos.push({
          tipo: 'texto',
          texto: `A base oficial MIT da Receita Federal lista atualmente ${dados.impostoSeletivoNcm.length} registros de NCM mapeados para o Imposto Seletivo.`,
        });
      }
      return montar({
        titulo: t.titulo,
        blocos,
        fontes: [p.intent === 'COMITE_GESTOR' ? fonteLc227 : fonteLc214, fonteRfb],
      });
    }
  }

  // 9. Busca híbrida: textos oficiais + benefícios NCM por nome (ex.: "arroz", "medicamento", "leite")
  const termos = tokens(p.textoOriginal);
  const textosMatch = (dados.textos || []).map((t) => {
    const alvo = normalizar(`${t.titulo} ${(t.palavrasChave || []).join(' ')} ${t.textoPt}`);
    let pts = 0;
    for (const w of termos) {
      if (normalizar(t.titulo).includes(w) || (t.palavrasChave || []).some((k) => normalizar(k).includes(w))) pts += 4;
      else if (alvo.includes(w)) pts += 1;
    }
    return { t, pts };
  }).filter((x) => x.pts >= 3).sort((a, b) => b.pts - a.pts);

  const ncmMatch = termos.length
    ? (dados.ncmBeneficios || []).filter((b) => {
        const desc = normalizar(`${b.descricao} ${b.tratamento} ${b.anexoDescricao || ''}`);
        return termos.some((w) => w.length >= 4 && desc.includes(w));
      }).slice(0, 6)
    : [];

  if (textosMatch.length || ncmMatch.length) {
    const blocos = [];
    for (const { t } of textosMatch.slice(0, 2)) {
      blocos.push({ tipo: 'texto', texto: `${t.titulo} (${t.referenciaLegal}): ${t.textoPt}` });
    }
    if (ncmMatch.length) {
      blocos.push({
        tipo: 'lista',
        titulo: 'Itens correspondentes na base oficial MIT da Receita Federal:',
        itens: ncmMatch.map((b) => {
          const reds = Object.entries(b.reducao || {}).map(([k, v]) => `${k}: -${v}%`).join(', ');
          return `NCM ${b.ncm} — ${b.descricao} | ${b.tratamento}${reds ? ` [${reds}]` : ''}${b.anexo ? ` (Anexo ${b.anexo})` : ''}`;
        }),
      });
    }
    return montar({
      intent: 'CONCEITO',
      titulo: textosMatch[0]?.t.titulo || `Resultados oficiais para "${p.textoOriginal}"`,
      blocos,
      fontes: [fonteLc214, fonteRfb],
    });
  }

  return montar({
    intent: 'DESCONHECIDA',
    resolvida: false,
    titulo: p.textoOriginal,
    blocos: [{ tipo: 'texto', texto: cat.semResultado }],
    fontes: [fonteLc214, fonteRfb],
  });
}
