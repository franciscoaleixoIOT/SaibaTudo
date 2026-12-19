// Leitor de música (letra com cifra) colada por quem usa o app. Núcleo puro: recebe texto, devolve linhas classificadas e a lista dos
// acordes; não busca nada em lugar algum (o app não raspa nem copia site de cifras: a pessoa cola o que ela mesma copiou).
//
// Dois formatos de entrada:
//   1. acordes na linha de cima e letra embaixo (o texto que os sites de cifras exportam), com as colunas preservadas;
//   2. ChordPro: acordes entre colchetes no meio da letra ("[C]Minha [G]letra"), convertido para o formato 1.
//
// Tipos de linha: 'vazia', 'secao' ([Intro], [Refrão], {c: …}), 'tab' (tablatura, mantida como está), 'acordes' e 'letra'.
// Uma linha de acordes tem `partes`: { tipo: 'texto' | 'rotulo' | 'acorde', texto, indice? }; `indice` aponta para `acordes` (os acordes
// únicos da música, na ordem em que aparecem). As cifras são lidas por interpretarCifra (cifra.js), com duas restrições: a nota começa
// em maiúscula e a sílaba (Dó, Sol7) só vale quando a letra não serve.
//
// Como uma linha é dada por linha de acordes (o cuidado é com palavras que também são cifra: A, E, Am, Em, Do, Sol, La, Si, Sim…):
//   - cada pedaço separado por espaço é acorde forte (C, G7, F#m7(b5), D/F#, Lam), acorde fraco (os que também são palavra), acorde
//     de escrita recusada (C7+, C2: parece cifra, mas o leitor não aceita), neutro (|, x2, (2x), N.C.) ou palavra;
//   - com palavra na linha, só é linha de acordes se houver pelo menos dois acordes fortes e não mais palavras do que eles;
//   - sem palavra: basta um acorde forte ou recusado; só com fracos em letra (A, E, Am, Em, Ab), vale; só com fracos em sílaba
//     (Sol, La, Sim), vale se houver dois espaços entre eles ou se a música usa sílabas em outra linha (Lam, Sol7).
import { interpretarCifra, nomeDoAcorde, transporAcorde } from './cifra.js';
import { mod12, normalizarSinais } from './notas.js';

/** Tamanho máximo do texto analisado (o resto é cortado e `truncado` vem true). */
export const LIMITE_TEXTO = 60000;

const FRACOS_LETRA = new Set(['A', 'E', 'Am', 'Em', 'Ab']);
const FRACOS_ALEMA = new Set(['As', 'Es']);
const PALAVRAS_SILABA = new Set(['do', 're', 'mi', 'fa', 'sol', 'la', 'si', 'dom', 'mim', 'sim']);
const RX_NEUTRO = /^(?:[|:‖%\-–—.\/\\*~()]+|\(?(?:x\d{1,2}|\d{1,2}x)\)?|\(?bis\)?|N\.?C\.?)$/i;
const RX_PARECE_CIFRA = /^[A-H][#b]{0,2}(?:maj|min|dim|aug|sus|add|alt|omit|no|m|M|\d|[#b+\-°øΔ(),]|\/[A-H][#b]?|\/(?=\d))*$/;
const RX_COLCHETE = /\[([^\[\]]*)\]/g;
const DIRETIVAS_COM_TEXTO = new Set(['c', 'comment', 'ci', 'comment_italic', 'cb', 'comment_box', 't', 'title', 'st', 'subtitle']);

const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const limpar = (s) => normalizarSinais(s).replace(/º/g, '°').replace(/∆/g, 'Δ');

/**
 * Lê um pedaço como cifra. Devolve { classe: 'forte' | 'fraco' | 'recusado', silaba, acorde, erro } ou null (não é cifra).
 * 'recusado': tem cara de cifra (só letras de nota, números e palavras de cifra), mas o leitor não aceita (C7+, C2, Calt).
 */
export function lerAcordeDeMusica(texto, { alema = false } = {}) {
  const s = limpar(texto);
  if (!/^\p{Lu}/u.test(s) || s.length > 24) return null;
  let erro = null;
  try {
    const acorde = interpretarCifra(s, { alema, silabas: false, minusculas: false });
    return { classe: FRACOS_LETRA.has(s) || (alema && FRACOS_ALEMA.has(s)) ? 'fraco' : 'forte', silaba: false, acorde, erro: null };
  } catch (e) { erro = e; }
  try {
    const acorde = interpretarCifra(s, { alema, minusculas: false });
    return { classe: PALAVRAS_SILABA.has(semAcento(s).toLowerCase()) ? 'fraco' : 'forte', silaba: true, acorde, erro: null };
  } catch { /* nem em sílabas */ }
  return RX_PARECE_CIFRA.test(s) ? { classe: 'recusado', silaba: false, acorde: null, erro } : null;
}

/** O mesmo, tolerando parênteses e barras em volta ("(C", "G)", "|Am", "F,"). Devolve também `ini` e `fim` dentro do pedaço. */
function lerPedaco(tok, alema) {
  const prefixo = /^[(|]+/.exec(tok)?.[0].length ?? 0;
  let recusado = null;
  for (const ini of prefixo ? [0, prefixo] : [0]) {
    for (let corte = 0; corte <= 3; corte++) {
      const fim = tok.length - corte;
      if (fim <= ini) break;
      if (corte && !/[)|,;.:]/.test(tok[fim])) break;
      const lido = lerAcordeDeMusica(tok.slice(ini, fim), { alema });
      if (lido && lido.classe !== 'recusado') return { ...lido, ini, fim };
      if (lido && !recusado) recusado = { ...lido, ini, fim };
    }
  }
  return recusado;
}

const texto = (s) => ({ tipo: 'texto', texto: s });
const acordeLido = (s, lido) => ({ tipo: 'acorde', texto: s, lido });
/** Junta textos vizinhos e tira os vazios. */
function juntar(partes) {
  const saida = [];
  for (const p of partes) {
    if (p.tipo === 'texto' && !p.texto) continue;
    const ultimo = saida[saida.length - 1];
    if (p.tipo === 'texto' && ultimo?.tipo === 'texto') ultimo.texto += p.texto; else saida.push({ ...p });
  }
  return saida;
}

/** Partes de uma linha de acordes ("acordes em cima"), ou null se a linha é letra. `ctx.viuSilaba` anota o uso de sílabas. */
function lerLinhaDeAcordes(linha, ctx) {
  const partes = [];
  const n = { fortes: 0, fracosLetra: 0, fracosSilaba: 0, recusados: 0, palavras: 0 };
  let pos = 0;
  let fimDoAnterior = -1;
  let espacada = false;
  let silabaForte = false;
  let primeiro = true;
  for (const m of linha.matchAll(/\S+/g)) {
    const tok = m[0];
    partes.push(texto(linha.slice(pos, m.index)));
    pos = m.index + tok.length;
    const rotulo = primeiro && /^[^\s:]{2,20}:$/.test(tok);
    primeiro = false;
    if (rotulo || RX_NEUTRO.test(tok)) { partes.push(texto(tok)); continue; }
    const lido = lerPedaco(tok, ctx.alema);
    if (!lido) { n.palavras++; partes.push(texto(tok)); continue; }
    if (lido.classe === 'forte') { n.fortes++; if (lido.silaba) silabaForte = true; } else if (lido.classe === 'recusado') n.recusados++;
    else if (lido.silaba) n.fracosSilaba++; else n.fracosLetra++;
    if (fimDoAnterior >= 0 && m.index - fimDoAnterior >= 2) espacada = true;
    fimDoAnterior = pos;
    partes.push(texto(tok.slice(0, lido.ini)), acordeLido(tok.slice(lido.ini, lido.fim), lido), texto(tok.slice(lido.fim)));
  }
  partes.push(texto(linha.slice(pos)));
  const total = n.fortes + n.recusados + n.fracosLetra + n.fracosSilaba;
  if (!total) return null;
  if (n.palavras) {
    if (n.fortes < 2 || n.palavras > n.fortes) return null;
  } else if (!n.fortes && !n.recusados && n.fracosSilaba && !espacada && !ctx.silabico) return null;
  if (silabaForte) ctx.viuSilaba = true;
  return juntar(partes);
}

/** Tablatura: "e|---0---2-|", "B|-1h3-----|", "|-----|" ou "E---3---0---". */
function ehTablatura(linha) {
  const s = linha.trim();
  if ((s.match(/-/g) ?? []).length < 4 || !s.includes('--')) return false;
  if (!(s.includes('|') || /^[A-Ha-h][#b]?-/.test(s) || s.startsWith('-'))) return false;
  const corpo = s.replace(/\s/g, '');
  return (corpo.match(/[-|0-9]/g) ?? []).length / corpo.length >= 0.6;
}

/**
 * Linha ChordPro ("[C]Minha [G]letra") → linha de acordes + linha de letra, com cada acorde na coluna da sílaba em que ele entra.
 * Quando dois acordes ficariam encostados, a letra ganha espaços. Devolve null se algum colchete não é cifra.
 */
function lerChordPro(linha, ctx) {
  const achados = [...linha.matchAll(RX_COLCHETE)];
  if (!achados.length) return null;
  const lidos = achados.map((m) => lerAcordeDeMusica(m[1].trim(), { alema: ctx.alema }));
  if (lidos.some((l) => !l)) return null;
  const partes = [];
  let letra = '';
  let cifra = '';
  let pos = 0;
  achados.forEach((m, k) => {
    letra += linha.slice(pos, m.index);
    pos = m.index + m[0].length;
    const coluna = Math.max(letra.length, cifra ? cifra.length + 1 : 0);
    letra = letra.padEnd(coluna);
    partes.push(texto(' '.repeat(coluna - cifra.length)), acordeLido(m[1].trim(), lidos[k]));
    cifra = cifra.padEnd(coluna) + m[1].trim();
  });
  letra = (letra + linha.slice(pos)).trimEnd();
  if (letra.trim() || achados.length > 1) ctx.viuChordPro = true;
  if (lidos.some((l) => l.silaba && l.classe === 'forte')) ctx.viuSilaba = true;
  const saida = [{ tipo: 'acordes', texto: cifra, partes: juntar(partes) }];
  if (letra.trim()) saida.push({ tipo: 'letra', texto: letra });
  return saida;
}

function lerCorpo(linha, ctx) {
  const partes = lerLinhaDeAcordes(linha, ctx);
  if (partes) return [{ tipo: 'acordes', texto: linha, partes }];
  return lerChordPro(linha, ctx) ?? [{ tipo: 'letra', texto: linha }];
}

function lerLinha(linha, ctx) {
  if (!linha.trim()) return [{ tipo: 'vazia', texto: '' }];
  const diretiva = /^\s*\{([^{}:]*)(?::([^{}]*))?\}\s*$/.exec(linha);
  if (diretiva) {
    const valor = (diretiva[2] ?? '').trim();
    return valor && DIRETIVAS_COM_TEXTO.has(diretiva[1].trim().toLowerCase()) ? [{ tipo: 'secao', texto: valor }] : [];
  }
  if (ehTablatura(linha)) return [{ tipo: 'tab', texto: linha }];
  // colchete no começo: rótulo de seção ([Intro], [Refrão]) ou acorde ChordPro ([C]). Sozinho na linha, "[A]" é a parte A, a não ser
  // que a música esteja em ChordPro.
  const m = /^(\s*\[([^\[\]]{1,40})\]\s*)(.*)$/.exec(linha);
  if (m) {
    const dentro = m[2].trim();
    const lido = lerAcordeDeMusica(dentro, { alema: ctx.alema });
    const sozinho = !m[3].trim();
    if (!lido || (sozinho && !ctx.chordpro && (lido.classe !== 'forte' || dentro.length === 1))) {
      if (sozinho) return [{ tipo: 'secao', texto: linha.trim() }];
      const corpo = lerCorpo(m[3], ctx);
      if (corpo[0].tipo !== 'acordes') return [{ tipo: 'letra', texto: linha }];
      corpo[0] = { tipo: 'acordes', texto: m[1] + corpo[0].texto, partes: [{ tipo: 'rotulo', texto: m[1] }, ...corpo[0].partes] };
      if (corpo[1]) corpo[1] = { ...corpo[1], texto: ' '.repeat(m[1].length) + corpo[1].texto };
      return corpo;
    }
  }
  return lerCorpo(linha, ctx);
}

const expandirTabs = (linha) => {
  if (!linha.includes('\t')) return linha;
  let saida = '';
  for (const c of linha) saida += c === '\t' ? ' '.repeat(8 - (saida.length % 8)) : c;
  return saida;
};

/**
 * Analisa o texto colado. Devolve { linhas, acordes, truncado }:
 *   linhas:  [{ tipo, texto, partes? }]
 *   acordes: [{ chave, escrito, acorde | null, erro | null, vezes }] — únicos, na ordem em que aparecem; `acorde` null = cifra recusada
 *            (o `erro` é o ErroCifra do leitor, para a tela explicar).
 * @param {string} bruto
 * @param {{alema?: boolean}} [opcoes] alema: B = si bemol, H = si natural (a notação em uso)
 */
export function analisarMusica(bruto, { alema = false } = {}) {
  const inteiro = String(bruto ?? '');
  const truncado = inteiro.length > LIMITE_TEXTO;
  const brutas = inteiro.slice(0, LIMITE_TEXTO).replace(/\r\n?/g, '\n').replace(/[   ]/g, ' ').split('\n').map((l) => expandirTabs(l).trimEnd());
  // Duas pistas valem para a música inteira (sílabas como cifra; ChordPro): se aparecem, a leitura é refeita com elas.
  const ctx = { alema, silabico: false, chordpro: false, viuSilaba: false, viuChordPro: false };
  let linhas = [];
  for (let volta = 0; volta < 3; volta++) {
    linhas = brutas.flatMap((l) => lerLinha(l, ctx));
    if (ctx.silabico === ctx.viuSilaba && ctx.chordpro === ctx.viuChordPro) break;
    ctx.silabico = ctx.viuSilaba;
    ctx.chordpro = ctx.viuChordPro;
  }
  while (linhas.length && linhas[0].tipo === 'vazia') linhas.shift();
  while (linhas.length && linhas[linhas.length - 1].tipo === 'vazia') linhas.pop();
  const acordes = [];
  const indices = new Map();
  for (const linha of linhas) {
    if (linha.tipo !== 'acordes') continue;
    linha.partes = linha.partes.map((p) => {
      if (p.tipo !== 'acorde') return p;
      const { acorde, erro } = p.lido;
      const chave = acorde ? `a:${nomeDoAcorde(acorde, { ascii: true })}` : `x:${p.texto}`;
      if (!indices.has(chave)) { indices.set(chave, acordes.length); acordes.push({ chave, escrito: p.texto, acorde, erro, vezes: 0 }); }
      const indice = indices.get(chave);
      acordes[indice].vezes++;
      return { tipo: 'acorde', texto: p.texto, indice };
    });
  }
  return { linhas, acordes, truncado };
}

/** Segundos → "m:ss" (1:05), no segundo mais próximo. */
export function formatarTempo(segundos) {
  const s = Math.max(0, Math.round(Number(segundos) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Monta, no mesmo formato de analisarMusica, uma música feita só de acordes no tempo (o resultado do reconhecimento por áudio): cada
 * trecho { inicio, fim, acorde } vira "m:ss Acorde", `porLinha` por linha, em colunas de `largura` caracteres. As cifras vêm em letras
 * (escrita internacional). As partes de acorde levam `inicio` e `fim` (s) e o resultado leva `gerada: true` (não veio de texto colado).
 */
export function analiseDeTrechos(trechos, { porLinha = 4, largura = 10 } = {}) {
  const acordes = [];
  const indices = new Map();
  const linhas = [];
  let partes = [];
  const fechar = () => {
    if (!partes.length) return;
    partes.pop(); // o espaço depois do último acorde da linha
    linhas.push({ tipo: 'acordes', texto: partes.map((p) => p.texto).join(''), partes });
    partes = [];
  };
  const n = Math.max(1, Math.floor(porLinha) || 1);
  let naLinha = 0;
  for (const trecho of Array.isArray(trechos) ? trechos : []) {
    const escrito = String(trecho?.acorde ?? '').slice(0, 24);
    if (!escrito) continue;
    let acorde = null;
    let erro = null;
    try { acorde = interpretarCifra(escrito, { silabas: false, minusculas: false }); } catch (e) { erro = e; }
    const chave = acorde ? `a:${nomeDoAcorde(acorde, { ascii: true })}` : `x:${escrito}`;
    if (!indices.has(chave)) { indices.set(chave, acordes.length); acordes.push({ chave, escrito, acorde, erro, vezes: 0 }); }
    const indice = indices.get(chave);
    acordes[indice].vezes++;
    const inicio = Number(trecho.inicio) || 0;
    const fim = Number(trecho.fim) || 0;
    const parteAcorde = { tipo: 'acorde', texto: escrito, indice, inicio, fim };
    if (trecho.confianca != null) parteAcorde.confianca = trecho.confianca;
    if (trecho.alternativa != null) parteAcorde.alternativa = trecho.alternativa;
    if (Array.isArray(trecho.origem)) parteAcorde.origem = trecho.origem;
    partes.push({ tipo: 'rotulo', texto: `${formatarTempo(trecho.inicio)} `, inicio }, parteAcorde,
      { tipo: 'texto', texto: ' '.repeat(Math.max(2, largura - escrito.length)) });
    if (++naLinha === n) { fechar(); naLinha = 0; }
  }
  fechar();
  return { linhas, acordes, truncado: false, gerada: true };
}

/** Semitons de transposição num intervalo útil: inteiro de −11 a +11 (uma oitava volta ao tom original). */
export const normalizarTom = (n) => (Number.isInteger(n) ? (n % 12) || 0 : 0);

const TONS_COM_SUSTENIDOS = [7, 2, 9, 4, 11, 6]; // sol, ré, lá, mi, si, fá♯ (e os relativos menores)
const TONS_COM_BEMOIS = [5, 10, 3, 8, 1]; // fá, si♭, mi♭, lá♭, ré♭

/**
 * Grafia dos acordes transpostos: o primeiro acorde da música é tomado como o tom; tons com sustenidos na armadura escrevem tudo com
 * sustenidos (em mi: G#m, C#m), tons com bemóis com bemóis (em fá: Bb, Gm), dó maior e lá menor na grafia usual do app (C#, Eb, F#, Ab, Bb).
 */
export function grafiaDaTransposicao(analise, semitons) {
  const primeiro = analise.acordes.find((a) => a.acorde)?.acorde;
  if (!primeiro) return 'usual';
  const e = primeiro.estrutura;
  const menor = e.terca === 3 && e.sus.size === 0 && !e.potencia && !e.omit3;
  const maior = mod12(primeiro.tonica.pc + semitons + (menor ? 3 : 0));
  return TONS_COM_SUSTENIDOS.includes(maior) ? 'sustenidos' : TONS_COM_BEMOIS.includes(maior) ? 'bemois' : 'usual';
}

/**
 * Os acordes da música `semitons` acima ou abaixo, na mesma ordem de `analise.acordes` (null onde a cifra foi recusada).
 * Com 0, são os próprios acordes, na grafia em que foram escritos.
 */
export function transporMusica(analise, semitons) {
  const tom = normalizarTom(semitons);
  const grafia = grafiaDaTransposicao(analise, tom);
  return { tom, grafia, acordes: analise.acordes.map((a) => (a.acorde ? transporAcorde(a.acorde, tom, grafia) : null)) };
}

/**
 * Reescreve uma linha de acordes com outros nomes (`nomeDe(parte)` → texto), mantendo cada acorde na sua coluna: o nome mais comprido
 * come os espaços que vêm depois (fica pelo menos um antes do que vem a seguir) e o mais curto devolve os que sobram.
 */
export function reescreverPartes(partes, nomeDe) {
  let divida = 0; // colunas que a linha está adiantada (> 0) ou atrasada (< 0) em relação à original
  return partes.map((p, k) => {
    if (p.tipo === 'acorde') {
      const novo = String(nomeDe(p));
      divida += novo.length - p.texto.length;
      return { ...p, texto: novo };
    }
    if (p.tipo !== 'texto' || !divida) return p;
    if (divida < 0) { const s = ' '.repeat(-divida) + p.texto; divida = 0; return { ...p, texto: s }; }
    const espacos = /^ */.exec(p.texto)[0].length;
    const tirar = Math.max(0, Math.min(divida, espacos - (k === partes.length - 1 && espacos === p.texto.length ? 0 : 1)));
    divida -= tirar;
    return { ...p, texto: p.texto.slice(tirar) };
  });
}

/** O texto da música (uma linha por linha lida), com os acordes escritos por `nomeDe(parte)`. Sem `nomeDe`, como foram colados. */
export function textoDaMusica(analise, nomeDe = null) {
  return analise.linhas.map((l) => (l.tipo === 'acordes' ? (nomeDe ? reescreverPartes(l.partes, nomeDe) : l.partes).map((p) => p.texto).join('') : l.texto)).join('\n');
}
