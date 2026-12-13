// Sobre: como o app chega aos resultados (modelo de conforto, conta de tensão, notação), o que ele não faz, privacidade e licenças.
// Todo o texto vem do catálogo; os números mostrados saem das mesmas constantes que o núcleo usa (não há número copiado à mão).
import { BUILD } from '../build-info.js';
import { h, trocar } from '../dom.js';
import { fmtVariacao, t, tl } from '../i18n/index.js';
import { PADROES } from '../nucleo/posicoes.js';
import { LIMITES, variacaoPercentual } from '../nucleo/tensao.js';

const secao = (titulo, ...filhos) => h('section', { class: 'secao' }, h('h2', null, titulo), filhos);
const lista = (chave, params) => h('ul', { class: 'lista-pontos' }, tl(chave).map((item) => h('li', null, typeof item === 'function' ? item(params) : item)));

export function viewSobre() {
  const tabela = h('div', { class: 'tabela-rolagem' }, h('table', { class: 'tabela-dados' },
    h('caption', null, t('sobre.tensao.tabelaLegenda')),
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('sobre.tensao.colSemitons')), h('th', { scope: 'col' }, t('sobre.tensao.colVariacao')))),
    h('tbody', null, [2, 1, 0, -1, -2, -3, -4].map((n) => h('tr', null, h('th', { scope: 'row' }, n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0'), h('td', null, fmtVariacao(variacaoPercentual(n))))))));
  const numeros = { conforto: PADROES.confortoMm, abertura: PADROES.aberturaMm, dedos: PADROES.maxDedos, casas: PADROES.casas, descer: LIMITES.descerMax, subirTeto: LIMITES.subirTeto, descerTeto: LIMITES.descerTeto };
  const no = h('div', { class: 'tela-corpo' },
    h('h1', { class: 'titulo-pagina', id: 'titulo-pagina', tabindex: '-1' }, t('sobre.titulo')),
    h('p', { class: 'sub-pagina' }, t('sobre.intro')),
    secao(t('sobre.conforto.titulo'), h('p', null, t('sobre.conforto.texto', numeros)), lista('sobre.conforto.itens', numeros)),
    secao(t('sobre.tensao.titulo'), h('p', null, t('sobre.tensao.texto')), h('p', { class: 'formula' }, 'T = μ · (2 · L · f)²'), h('p', null, t('sobre.tensao.razao')), tabela,
      lista('sobre.tensao.itens', numeros), h('p', { class: 'aviso', role: 'note' }, t('afinacoes.avisoSeguranca'))),
    secao(t('sobre.notacao.titulo'), lista('sobre.notacao.itens')),
    secao(t('sobre.limites.titulo'), lista('sobre.limites.itens')),
    secao(t('sobre.privacidade.titulo'), h('p', null, t('sobre.privacidade.texto'))),
    secao(t('sobre.licencas.titulo'), lista('sobre.licencas.itens')),
    h('p', { class: 'mini mudo versao' }, t('sobre.versao', { build: BUILD })));
  return { titulo: t('sobre.titulo'), node: no };
}
