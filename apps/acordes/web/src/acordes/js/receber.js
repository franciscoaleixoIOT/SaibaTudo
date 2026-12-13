// Outras portas de entrada da tela Música, além de colar: o texto que chega pelo "Compartilhar" do celular (Web Share Target, guardado
// pelo service worker) e o que chega no fragmento do endereço (#cifra=…), posto ali pelo favorito do navegador.
//
// Em nenhum dos dois caminhos o texto vai a um servidor: o POST do compartilhamento é atendido pelo service worker, que guarda o texto
// na Cache API deste aparelho; o fragmento de um endereço (o que vem depois do #) não é enviado pelo navegador. O app não baixa página
// alguma: se chegar só um endereço, a tela pede o texto. Tudo o que chega é tratado como texto não confiável (entra na página só como
// texto, pelo mesmo caminho do que é colado).
//
// As três constantes do compartilhamento são repetidas em sw.js (o service worker não é módulo): o teste confere que são iguais.
import { LIMITE_TEXTO } from './nucleo/musica.js';

export const ROTA_COMPARTILHAR = '/acordes/compartilhar';
export const CACHE_RECEBIDO = 'acordes-recebido';
export const CHAVE_RECEBIDO = '/acordes/recebido';
/** O fragmento que a tela Música lê: #cifra=<texto codificado com encodeURIComponent>. */
export const MARCA_FRAGMENTO = 'cifra=';
const MAX_NOME = 120;

/** Texto recebido de fora: quebras de linha normalizadas, sem caracteres de controle, até o limite da tela. */
export function limparRecebido(v) {
  if (typeof v !== 'string') return '';
  return v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, LIMITE_TEXTO);
}

/**
 * Lê o fragmento do endereço. Devolve null se não é o da cifra, ou { texto } (vazio quando veio estragado ou sem nada).
 * @param {string} hash  location.hash ("#cifra=…")
 */
export function lerFragmento(hash) {
  const s = String(hash ?? '');
  const corpo = s.startsWith('#') ? s.slice(1) : s;
  if (!corpo.startsWith(MARCA_FRAGMENTO)) return null;
  try { return { texto: limparRecebido(decodeURIComponent(corpo.slice(MARCA_FRAGMENTO.length))) }; } catch { return { texto: '' }; }
}

/**
 * O que fazer com o que foi compartilhado ({ titulo, texto, url }, como o service worker guardou). Devolve { texto, nome, soUrl }:
 * `soUrl` quando chegou só o endereço de uma página (o app não a baixa: a tela pede o texto).
 */
export function escolherCompartilhado(dados) {
  const o = dados && typeof dados === 'object' ? dados : {};
  const texto = limparRecebido(o.texto);
  const soEndereco = /^https?:\/\/\S+$/i.test(texto.trim());
  if (!texto.trim() || soEndereco) return { texto: '', nome: '', soUrl: soEndereco || Boolean(limparRecebido(o.url).trim()) };
  return { texto, nome: limparRecebido(o.titulo).replace(/\s+/g, ' ').trim().slice(0, MAX_NOME), soUrl: false };
}

/** Pega (e apaga) o que o service worker guardou do último compartilhamento. Devolve os dados ou null. */
export async function pegarCompartilhado(armazem = globalThis.caches) {
  if (!armazem) return null;
  try {
    const cache = await armazem.open(CACHE_RECEBIDO);
    const resposta = await cache.match(CHAVE_RECEBIDO);
    if (!resposta) return null;
    const dados = await resposta.json();
    await cache.delete(CHAVE_RECEBIDO);
    return dados && typeof dados === 'object' ? dados : null;
  } catch { return null; }
}

/**
 * Código do favorito ("bookmarklet"). Roda na página em que a pessoa clicar nele: pega o texto selecionado ou, sem seleção, o texto do
 * maior <pre> da página (genérico: não conhece site algum), e abre a tela Música em outra aba com o texto no fragmento do endereço.
 * Não faz requisição nenhuma. O "#" vai escrito como \x23 para o endereço do favorito não ser cortado nele.
 * @param {{destino?: string, limite?: number}} [o] destino: endereço da tela Música
 */
export function codigoDoFavorito({ destino = 'https://saibatudo.net/acordes/musica', limite = LIMITE_TEXTO } = {}) {
  const alvo = String(destino).replace(/[^A-Za-z0-9:/.\-_[\]]/g, '');
  const teto = Math.max(1, Math.min(LIMITE_TEXTO, Math.floor(Number(limite)) || LIMITE_TEXTO));
  return `javascript:(function(){var s=String(window.getSelection?window.getSelection():'');if(!s.trim()){var p=document.getElementsByTagName('pre'),m='',i,x;for(i=0;i<p.length;i++){x=p[i].innerText||p[i].textContent||'';if(x.length>m.length)m=x}s=m}window.open('${alvo}\\x23${MARCA_FRAGMENTO}'+encodeURIComponent(s.slice(0,${teto})),'_blank')})();`;
}

/** Endereço da tela Música para o favorito: o do site, ou o local quando o app está sendo servido na própria máquina. */
export function destinoDoFavorito(loc = globalThis.location) {
  const local = loc && ['localhost', '127.0.0.1', '[::1]'].includes(loc.hostname);
  return `${local ? loc.origin : 'https://saibatudo.net'}/acordes/musica`;
}
