// Interpretador de cifras (escrita brasileira e internacional) e o caminho de volta (nome a partir da estrutura). Núcleo puro.
//
// Aceita: tríades; 5; 6; 6/9; 7; sétima maior (maj7, M7, 7M, Δ); menor (m, min, -); diminuto (dim, °) e dim7 (°7); meio-diminuto
// (ø, m7b5, m7(b5), m7(5-)); aumentado (aug, +, #5, 5+); sus2, sus4, sus (= sus4) e o "4" brasileiro; 9, 11 e 13 (com a sétima, como na
// escrita internacional); add9/add11; números entre parênteses ou depois de barra, que só ACRESCENTAM a nota (C(9) = Cadd9; C7(9) e
// C7/9 = C9; C6/9); alterações b5 #5 b9 #9 #11 b13 (também 5- 5+ 9- 9+ 11+ 13- e -5 +5 -9 +9); omit3/no3/omit5/no5; baixo (C/E).
// A tônica pode ser letra (C, F#, Bb; H = si natural) ou sílaba (Dó, Sol, Sib, Fa#m). Com `alema: true`, B é si bemol.
//
// Decisões para não haver leitura dupla (o erro explica e sugere a escrita):
//   "C7+"  → recusada: no Brasil é sétima maior, fora é sétima com quinta aumentada. Escreva C7M ou C7(#5).
//   "C2"   → recusada: sus2 ou add9, conforme a escola. Escreva Csus2 ou Cadd9.
//   "Co"   → o "o" de teclado não vale como diminuto ("Do" é a sílaba dó). Escreva C° ou Cdim.
//   "C°" e "Cdim" são a TRÍADE diminuta; o acorde de sétima diminuta é C°7 ou Cdim7.
//   "C9" segue a escrita internacional (tem a sétima). Sem sétima: Cadd9 ou C(9).
// Pilhas: 9 = 1 3 5 ♭7 9; 11 = 1 3 5 ♭7 9 11; 13 = 1 3 5 ♭7 9 13 (sem a 11). A 9 que veio só por causa do 11 ou do 13 é "implícita".
import { criarNota, leiturasDeNota, mod12, nomeNota, normalizarSinais, notaDePc, notaDoGrau } from './notas.js';

export class ErroCifra extends Error {
  /** @param {'vazia'|'tonica'|'sufixo'|'ambigua'|'naoSuportado'|'baixo'} codigo */
  constructor(codigo, dados = {}) { super(`cifra:${codigo}`); this.name = 'ErroCifra'; this.codigo = codigo; this.dados = dados; }
}

const EXT = { 9: { st: 2, grau: 9 }, b9: { st: 1, grau: 9 }, '#9': { st: 3, grau: 9 }, 11: { st: 5, grau: 11 }, '#11': { st: 6, grau: 11 }, 13: { st: 9, grau: 13 }, b13: { st: 8, grau: 13 } };
const ORDEM_EXT = ['b9', '9', '#9', '11', '#11', 'b13', '13'];

const estruturaVazia = () => ({ terca: 4, quintas: new Set([7]), setima: null, sexta: false, sus: new Set(), ext: new Map(), potencia: false, omit3: false, omit5: false });

function alterar(e, grau, sinal, falhar) {
  const sobe = sinal === '#' || sinal === '+';
  if (grau === 5) { e.quintas.delete(7); e.quintas.add(sobe ? 8 : 6); return; }
  if (grau === 9) { e.ext.delete('9'); e.ext.set(sobe ? '#9' : 'b9', { implicita: false }); return; }
  if ((grau === 11 || grau === 4) && sobe) { e.ext.delete('11'); e.ext.set('#11', { implicita: false }); return; }
  if ((grau === 13 || grau === 6) && !sobe) { e.ext.delete('13'); e.ext.set('b13', { implicita: false }); return; }
  falhar('sufixo');
}

/** Lê o que vem depois da tônica (sem o baixo). Devolve a estrutura ou lança ErroCifra. */
function lerSufixo(r, raiz) {
  const e = estruturaVazia();
  let i = 0;
  let paren = false;
  let itens = 0;
  let aposBarra = false;
  let majPendente = false;
  let lidos = 0;
  const falhar = (codigo, extra = {}) => { throw new ErroCifra(codigo, { trecho: r.slice(i), resto: r.length - i, ...extra }); };
  const olha = (rx) => rx.exec(r.slice(i));
  const setimaPadrao = () => { if (e.setima == null) e.setima = 10; };
  const por = (chave, implicita = false) => { if (!e.ext.has(chave) && !(chave === '9' && (e.ext.has('b9') || e.ext.has('#9')))) e.ext.set(chave, { implicita }); else if (!implicita && e.ext.has(chave)) e.ext.get(chave).implicita = false; };
  while (i < r.length) {
    const c = r[i];
    if (c === ' ') { i++; continue; }
    if (c === ',') { if (!paren || !itens) falhar('sufixo'); i++; continue; }
    if (c === '(') { if (paren || aposBarra) falhar('sufixo'); paren = true; itens = 0; i++; continue; }
    if (c === ')') { if (!paren || !itens) falhar('sufixo'); paren = false; i++; continue; }
    if (c === '/') { if (paren || aposBarra) falhar('sufixo'); aposBarra = true; i++; continue; }
    const acrescenta = paren || aposBarra;
    let m;
    let numero = false;
    if ((m = olha(/^(maj|Maj|MAJ|ma(?=\d)|M(?![a-z])|Δ)/))) {
      if (aposBarra) falhar('sufixo');
      i += m[0].length;
      if (/^\d/.test(r.slice(i))) majPendente = true; else if (m[0] === 'Δ') e.setima = 11;
    } else if ((m = olha(/^(min|mi(?=\d)|m(?!aj|a\d))/))) {
      if (acrescenta) falhar('sufixo');
      e.terca = 3; i += m[0].length;
    } else if ((m = olha(/^(dim|°)/))) {
      if (acrescenta) falhar('sufixo');
      e.terca = 3; e.quintas = new Set([6]); i += m[0].length;
      if (r[i] === '7') { e.setima = 9; i++; }
    } else if ((m = olha(/^[øØ]/))) {
      if (acrescenta) falhar('sufixo');
      e.terca = 3; e.quintas = new Set([6]); e.setima = 10; i++;
      if (r[i] === '7') i++;
    } else if ((m = olha(/^aug/))) {
      e.quintas = new Set([8]); i += 3;
    } else if ((m = olha(/^sus(2|4)?/))) {
      e.sus.add(m[1] === '2' ? 2 : 4); i += m[0].length;
    } else if ((m = olha(/^add/))) {
      const n = /^add([#b]?)(13|11|9|6|4|2)(?!\d)/.exec(r.slice(i));
      if (!n) falhar('sufixo');
      const grau = { 2: 9, 4: 11, 6: 13 }[n[2]] ?? Number(n[2]);
      if (n[1]) alterar(e, grau, n[1], falhar); else if (n[2] === '6') e.sexta = true; else por(String(grau));
      i += n[0].length;
    } else if (acrescenta && olha(/^bb7(?!\d)/)) {
      e.setima = 9; i += 3; numero = true; // sétima diminuta fora do acorde diminuto: só entre parênteses
    } else if ((m = olha(/^(omit|no)/))) {
      const n = /^(omit|no)(3|5)(?!\d)/.exec(r.slice(i));
      if (!n) falhar('sufixo');
      if (n[2] === '3') e.omit3 = true; else e.omit5 = true;
      i += n[0].length;
    } else if (olha(/^alt/)) {
      falhar('naoSuportado');
    } else if ((m = olha(/^([#b+-])(13|11|9|6|5|4)(?!\d)/)) && !(lidos === 0 && !acrescenta && /[+-]/.test(m[1]) && m[2] !== '5')) {
      // logo depois da tônica, "-9" e "+9" são menor/aumentado com nona (C-9 = Cm9); só "-5" e "+5" são alteração
      alterar(e, Number(m[2]), m[1], falhar); i += m[0].length; numero = true;
    } else if (c === '+') {
      if (acrescenta) falhar('sufixo');
      e.quintas = new Set([8]); i++;
    } else if (c === '-') {
      if (lidos || acrescenta) falhar('sufixo');
      e.terca = 3; i++;
    } else if ((m = olha(/^(13|11|9|7|69|6|5|4|2)(?!\d)/))) {
      numero = true;
      const n = m[1];
      i += n.length;
      const pos = /^[+-](?!\d)/.exec(r.slice(i))?.[0] ?? null;
      const comM = !pos && r[i] === 'M' && !/^M[a-z]/.test(r.slice(i));
      if (pos) {
        if (n === '7' && pos === '+') { i -= 1; falhar('ambigua', { sugestoes: [`${raiz}7M`, `${raiz}7(#5)`] }); }
        if (n === '5' || (acrescenta && ['9', '11', '13'].includes(n))) { alterar(e, Number(n), pos, falhar); i++; } else falhar('sufixo');
      } else if (majPendente || comM) {
        if (comM) i++;
        if (n === '6' && !comM) e.sexta = true;
        else if (['7', '9', '11', '13'].includes(n)) {
          e.setima = 11;
          if (n !== '7') { por('9', n !== '9'); if (n !== '9') por(n); }
        } else falhar('sufixo');
      } else if (acrescenta) {
        if (n === '7') setimaPadrao();
        else if (n === '6') e.sexta = true;
        else if (n === '4') e.sus.add(4);
        else if (n === '2') por('9');
        else if (['9', '11', '13'].includes(n)) por(n);
        else falhar('sufixo');
      } else if (n === '5') {
        if (lidos) falhar('sufixo');
        e.potencia = true;
      } else if (n === '6') e.sexta = true;
      else if (n === '69') { e.sexta = true; por('9'); } else if (n === '7') setimaPadrao();
      else if (n === '4') e.sus.add(4);
      else if (n === '2') { i -= 1; falhar('ambigua', { sugestoes: [`${raiz}sus2`, `${raiz}add9`] }); } else {
        if (!e.sexta) setimaPadrao();
        por('9', n !== '9');
        if (n !== '9') por(n);
      }
      majPendente = false;
    } else falhar('sufixo');
    if (aposBarra && !numero) falhar('sufixo');
    if (numero) aposBarra = false;
    if (paren) itens++;
    lidos++;
  }
  if (paren || aposBarra) falhar('sufixo');
  return e;
}

const ROTULO_SETIMA = { 9: 'bb7', 10: 'b7', 11: '7' };

/** Tons do acorde a partir da estrutura: [{ rotulo, grau, st, pc, nota, papel, opcional, prioridade }], sem classes de altura repetidas. */
function montarTons(e, tonica) {
  const lista = [{ rotulo: '1', grau: 1, st: 0, papel: 'tonica' }];
  const temTerca = !e.potencia && !e.omit3 && e.sus.size === 0;
  if (e.sus.has(2)) lista.push({ rotulo: '2', grau: 2, st: 2, papel: 'sus' });
  if (e.sus.has(4)) lista.push({ rotulo: '4', grau: 4, st: 5, papel: 'sus' });
  if (temTerca) lista.push({ rotulo: e.terca === 3 ? 'b3' : '3', grau: 3, st: e.terca, papel: 'terca' });
  if (!e.omit5) for (const q of [6, 7, 8]) if (e.quintas.has(q)) lista.push({ rotulo: { 6: 'b5', 7: '5', 8: '#5' }[q], grau: 5, st: q, papel: q === 7 ? 'quinta' : 'quintaAlterada' });
  if (e.sexta) lista.push({ rotulo: '6', grau: 6, st: 9, papel: 'sexta' });
  if (e.setima != null) lista.push({ rotulo: ROTULO_SETIMA[e.setima], grau: 7, st: e.setima, papel: 'setima' });
  for (const k of ORDEM_EXT) if (e.ext.has(k)) lista.push({ rotulo: k, grau: EXT[k].grau, st: EXT[k].st, papel: e.ext.get(k).implicita ? 'extensaoImplicita' : 'extensao' });
  const vistos = new Set();
  const tons = lista.filter((t) => (vistos.has(t.st) ? false : (vistos.add(t.st), true)));
  const n = tons.length;
  const onzeNatural = tons.some((t) => t.rotulo === '11');
  for (const t of tons) {
    t.pc = mod12(tonica.pc + t.st);
    t.nota = notaDoGrau(tonica, t.grau, t.st);
    // prioridade: menor = mais importante (quem sai primeiro quando faltam cordas é o de número maior)
    if (n <= 3) { t.prioridade = t.papel === 'tonica' ? 2 : 1; t.opcional = false; continue; }
    t.opcional = t.papel === 'quinta' || t.papel === 'extensaoImplicita' || (t.papel === 'terca' && t.st === 4 && onzeNatural);
    t.prioridade = { terca: 1, sus: 1, setima: 2, sexta: 2, quintaAlterada: 3, extensao: 4, tonica: 5, extensaoImplicita: 6, quinta: 7 }[t.papel];
    if (t.papel === 'terca' && t.opcional) t.prioridade = 6;
  }
  return tons;
}

/** Monta o acorde (tons, classes de altura, baixo) a partir de tônica + estrutura. */
function montarAcorde(entrada, tonica, e, baixo) {
  const tons = montarTons(e, tonica);
  let baixoFora = null;
  if (baixo && !tons.some((t) => t.pc === baixo.pc)) baixoFora = { rotulo: 'baixo', grau: 0, st: mod12(baixo.pc - tonica.pc), pc: baixo.pc, nota: baixo, papel: 'baixo', opcional: false, prioridade: 0 };
  const todos = baixoFora ? [...tons, baixoFora] : tons;
  return {
    entrada, tonica: criarNota(tonica.letra, tonica.acidente), baixo: baixo ? criarNota(baixo.letra, baixo.acidente) : null, estrutura: e, tons: todos,
    pcs: [...new Set(tons.map((t) => t.pc))].sort((a, b) => a - b)
  };
}

/**
 * Interpreta uma cifra. Lança ErroCifra com `codigo` e `dados` ({ trecho, sugestoes }) para a interface montar a mensagem.
 * @param {string} texto
 * @param {{alema?: boolean, silabas?: boolean, minusculas?: boolean}} [opcoes] alema: B = si bemol, H = si natural, sufixos -is/-es;
 *   silabas: false recusa Dó, Ré, Mi…; minusculas: false recusa letra minúscula como nota (a leitura de música usa os dois: musica.js)
 */
export function interpretarCifra(texto, { alema = false, silabas = true, minusculas = true } = {}) {
  const leitura = { alema, silabas, minusculas };
  const bruto = normalizarSinais(texto).replace(/[−–—]/g, '-').replace(/º/g, '°').replace(/∆/g, 'Δ').trim().replace(/\s+/g, ' ');
  if (!bruto) throw new ErroCifra('vazia');
  let corpo = bruto;
  let baixo = null;
  const k = bruto.lastIndexOf('/');
  if (k >= 0) {
    const resto = bruto.slice(k + 1).trim();
    const lido = leiturasDeNota(resto, 0, leitura).find((l) => l.fim === resto.length);
    if (lido) { baixo = criarNota(lido.letra, lido.acidente); corpo = bruto.slice(0, k).trim(); } else if (!/^\(?[#b+-]?\d/.test(resto)) throw new ErroCifra('baixo', { trecho: resto });
  }
  const leituras = leiturasDeNota(corpo, 0, leitura);
  if (!leituras.length) throw new ErroCifra('tonica', { trecho: corpo.slice(0, 3) });
  let melhorErro = null;
  for (const l of leituras) {
    const tonica = criarNota(l.letra, l.acidente);
    try {
      const e = lerSufixo(corpo.slice(l.fim), corpo.slice(0, l.fim));
      return montarAcorde(bruto, tonica, e, baixo);
    } catch (erro) {
      if (!(erro instanceof ErroCifra)) throw erro;
      if (!melhorErro || erro.dados.resto < melhorErro.dados.resto || (erro.codigo === 'ambigua' && melhorErro.codigo !== 'ambigua')) melhorErro = erro;
    }
  }
  throw melhorErro;
}

const SINAIS_BONITOS = (s, ascii) => (ascii ? s : s.replace(/#/g, '♯').replace(/bb(?=\d)/g, '♭♭').replace(/b(?=\d)/g, '♭'));

/**
 * Sufixo de uma estrutura. `escrita`: 'internacional' (maj7, m7b5, dim, add9) ou 'brasileira' (7M, m7(b5), °, (9)).
 * O que esta função escreve, interpretarCifra lê de volta com as mesmas notas (teste de ida e volta).
 */
export function sufixoDaEstrutura(e, escrita = 'internacional', ascii = false) {
  const br = escrita === 'brasileira';
  const tem = (k) => e.ext.has(k);
  const par = [];
  let s = '';
  if (e.potencia && e.sus.size === 0) {
    // acorde de quinta; o que foi acrescentado (C5add9) vai entre parênteses
    if (e.sexta) par.push(br ? '6' : 'add6');
    if (e.setima != null) par.push({ 9: 'bb7', 10: '7', 11: br ? '7M' : 'maj7' }[e.setima]);
    for (const k of ['9', '11', '13']) if (tem(k)) par.push(br ? k : `add${k}`);
    for (const k of ['b9', '#9', '#11', 'b13']) if (tem(k)) par.push(k);
    return SINAIS_BONITOS(`5${par.length ? `(${par.join(',')})` : ''}`, ascii);
  }
  const q = e.quintas;
  const soQuinta = (v) => q.size === 1 && q.has(v);
  const semTerca = e.sus.size > 0 || e.omit3;
  const naturais = ['9', '11', '13'].filter(tem);
  const tirar = (k) => { const j = naturais.indexOf(k); if (j >= 0) naturais.splice(j, 1); };
  let quintaEscrita = false;
  if (!semTerca && !e.omit5 && e.terca === 3 && q.has(6) && !q.has(7) && (e.setima === 9 || (e.setima == null && !e.sexta))) {
    s = (br ? '°' : 'dim') + (e.setima === 9 ? '7' : '');
    quintaEscrita = true;
    if (q.has(8)) par.push('#5');
    par.push(...naturais.splice(0).map((k) => (br ? k : `add${k}`)));
  } else {
    if (e.terca === 3 && !semTerca) s = 'm';
    if (e.setima === 10 || e.setima === 11) {
      const maior = e.setima === 11;
      let topo = 7;
      if (tem('9') && tem('13')) topo = 13; else if (tem('9') && tem('11')) topo = 11; else if (tem('9')) topo = 9;
      if (br) {
        const dentro = topo === 13 ? ['9', '13'] : topo === 11 ? ['9', '11'] : topo === 9 ? ['9'] : [];
        dentro.forEach(tirar);
        if (maior && s === 'm') { s = 'm'; par.push('7M', ...dentro); } else { s += maior ? '7M' : '7'; par.push(...dentro); }
      } else {
        if (topo >= 9) tirar('9');
        if (topo >= 11) tirar(String(topo));
        if (maior && s === 'm') par.push(`maj${topo}`); else s += maior ? `maj${topo}` : String(topo);
      }
      if (e.sexta) par.push('6');
    } else if (e.setima === 9) {
      par.push('bb7');
    } else if (e.sexta) {
      s += tem('9') ? '6/9' : '6';
      tirar('9');
    }
    if (e.setima == null || e.setima === 9) {
      // sem sétima, as naturais são notas acrescentadas
      if (br) par.push(...naturais.splice(0));
      else if (naturais.length === 1 && !e.sexta && par.length === 0) s += `add${naturais.pop()}`;
      else par.push(...naturais.splice(0).map((k) => `add${k}`));
    } else par.push(...naturais.splice(0));
  }
  if (e.sus.has(2)) s += 'sus2';
  if (e.sus.has(4)) s += 'sus4';
  if (!quintaEscrita && !e.omit5) {
    const triadeAumentada = !br && !semTerca && e.terca === 4 && soQuinta(8) && s === '' && par.length === 0 && e.ext.size === 0;
    if (triadeAumentada) s = 'aug';
    else { if (q.has(6)) par.push('b5'); if (q.has(8)) par.push('#5'); }
  }
  for (const k of ['b9', '#9', '#11', 'b13']) if (tem(k)) par.push(k);
  if (e.omit3 && e.sus.size === 0) par.push('no3');
  if (e.omit5) par.push('no5');
  if (!br && s === 'm7' && par.length === 1 && par[0] === 'b5') return SINAIS_BONITOS('m7b5', ascii);
  return SINAIS_BONITOS(s + (par.length ? `(${par.join(',')})` : ''), ascii);
}

/**
 * Nome do acorde para exibição. A tônica e o baixo saem em letras (ou na notação alemã): cifra é escrita assim em todos os idiomas do app.
 * @param {{escrita?: 'internacional'|'brasileira', alema?: boolean, ascii?: boolean}} [o]
 */
export function nomeDoAcorde(acorde, { escrita = 'internacional', alema = false, ascii = false } = {}) {
  const estilo = { tipo: alema ? 'alema' : 'letras', ascii };
  return nomeNota(acorde.tonica, estilo) + sufixoDaEstrutura(acorde.estrutura, escrita, ascii) + (acorde.baixo ? `/${nomeNota(acorde.baixo, estilo)}` : '');
}

/**
 * O mesmo acorde `semitons` acima (ou abaixo, se negativo): a estrutura não muda; a tônica e o baixo são reescritos na `grafia`
 * ('usual' | 'sustenidos' | 'bemois', de notas.js). Com 0 (ou múltiplo de 12) devolve o próprio acorde, com a grafia original.
 */
export function transporAcorde(acorde, semitons, grafia = 'usual') {
  if (mod12(semitons) === 0) return acorde;
  const mover = (n) => { const x = notaDePc(n.pc + semitons, grafia); return criarNota(x.letra, x.acidente); };
  const novo = montarAcorde('', mover(acorde.tonica), acorde.estrutura, acorde.baixo ? mover(acorde.baixo) : null);
  novo.entrada = nomeDoAcorde(novo, { ascii: true });
  return novo;
}

/** Rótulo de um grau para exibição: "b3" → "♭3". */
export const rotuloDoGrau = (rotulo) => rotulo.replace(/#/g, '♯').replace(/b/g, '♭');

/** Sufixos (escrita internacional, ASCII) que a identificação inversa conhece, dos mais simples para os mais raros. */
export const QUALIDADES = Object.freeze(['', 'm', '5', '7', 'm7', 'maj7', 'sus4', 'sus2', '6', 'm6', 'dim', 'aug', 'dim7', 'm7b5', 'add9', 'madd9', '9', 'm9', 'maj9',
  '7sus4', '6/9', 'm6/9', 'm(maj7)', '7(b5)', '7(#5)', '7(b9)', '7(#9)', '7(#11)', '7(b13)', '11', 'm11', '13', 'm13', 'maj13', 'maj7(#11)', 'maj7(#5)', '9sus4',
  'add11', '7(13)', 'm7(11)', 'maj7(13)', 'sus2sus4']);

/** Acorde a partir de uma tônica (nota) e de um sufixo conhecido. */
export function acordeDe(tonica, sufixo, baixo = null) {
  const e = lerSufixo(sufixo, '');
  return montarAcorde(nomeNota(tonica, { tipo: 'letras', ascii: true }) + sufixo, tonica, e, baixo);
}
