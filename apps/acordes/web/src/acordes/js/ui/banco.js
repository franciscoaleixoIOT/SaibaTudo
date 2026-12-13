// Tela Meu banco: os acordes salvos por quem usa, por afinação. Renomear, reordenar, apagar, exportar e importar (arquivo JSON).
// Tudo fica só neste navegador (banco-local.js); exportar gera um arquivo no próprio aparelho, nada é enviado.
import { apagarDoBanco, exportarBanco, importarParaOBanco, lerBanco, moverNoBanco, renomearNoBanco } from '../banco-local.js';
import { posicaoDeCasas } from '../diagrama.js';
import { h, icon, trocar } from '../dom.js';
import { t } from '../i18n/index.js';
import { interpretarAfinacao, predefinicao } from '../nucleo/afinacao.js';
import { porAfinacao } from '../nucleo/banco.js';
import { interpretarCifra } from '../nucleo/cifra.js';
import { atualizar } from '../prefs.js';
import { afinacaoPorExtenso, anunciar, avisoEl, cartaoDiagrama, contexto, roteador, toast } from './componentes.js';

const afinacaoDoItem = (item) => {
  const pre = item.afinacaoId ? predefinicao(item.afinacaoId) : null;
  const af = interpretarAfinacao(item.afinacao);
  return { ...af, ordens: pre && pre.ordens.length === af.ordens.length ? af.ordens.map((o, i) => (pre.ordens[i].soSolta ? { ...o, soSolta: true } : o)) : af.ordens, escalaMm: item.escalaMm };
};

export function viewBanco() {
  const corpo = h('div', { class: 'banco-corpo' });
  const status = h('p', { class: 'pequeno mudo', role: 'status', 'aria-live': 'polite' });

  function exportarArquivo() {
    const blob = new Blob([exportarBanco()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: `saibatudo-acordes-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast(t('banco.exportado'));
  }
  const arquivo = h('input', { type: 'file', accept: 'application/json,.json', class: 'sr-only', id: 'banco-arquivo', tabindex: '-1', 'aria-hidden': 'true' });
  arquivo.addEventListener('change', async () => {
    const f = arquivo.files?.[0];
    arquivo.value = '';
    if (!f) return;
    try {
      if (f.size > 2 * 1024 * 1024) throw new Error('banco:json');
      const r = importarParaOBanco(await f.text());
      status.textContent = t('banco.importado', r);
      toast(t('banco.importado', r));
      desenhar();
    } catch (e) {
      const codigo = e instanceof Error && /^banco:(json|formato|cheio)$/.test(e.message) ? e.message.slice(6) : 'json';
      status.textContent = t(`banco.erroImportar.${codigo}`);
      toast(t(`banco.erroImportar.${codigo}`));
    }
  });

  function cartaoItem(item, k, total) {
    let afinacao;
    try { afinacao = afinacaoDoItem(item); } catch { return null; }
    let acorde = null;
    try { acorde = item.cifra ? interpretarCifra(item.cifra) : null; } catch { acorde = null; }
    const posicao = posicaoDeCasas(afinacao, item.casas, { capo: item.capo, acorde });
    const campoNome = h('input', { class: 'campo', type: 'text', value: item.nome, maxlength: '60', 'aria-label': t('banco.nomeDe', { nome: item.nome }) });
    const gravarNome = () => { if (campoNome.value.trim() !== item.nome) { renomearNoBanco(item.id, campoNome.value); toast(t('banco.renomeado')); desenhar(); } };
    campoNome.addEventListener('change', gravarNome);
    campoNome.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); campoNome.blur(); } });
    const mover = (sentido, rotulo, ic, desligado) => h('button', { type: 'button', class: 'btn-icone', 'aria-label': rotulo, title: rotulo, disabled: desligado,
      onClick: () => { moverNoBanco(item.id, sentido); desenhar(); anunciar(t('banco.movido', { nome: item.nome })); } }, icon(ic, 20));
    const apagarBtn = h('button', { type: 'button', class: 'btn btn-texto peq perigo', onClick: () => {
      if (apagarBtn.dataset.confirma !== '1') { apagarBtn.dataset.confirma = '1'; trocar(apagarBtn, icon('trash', 16), t('banco.confirmarApagar')); return; }
      apagarDoBanco(item.id);
      toast(t('banco.apagado', { nome: item.nome }));
      desenhar();
    } }, icon('trash', 16), t('banco.apagar'));
    return cartaoDiagrama({
      posicao, afinacao, nome: item.nome, acorde, capo: item.capo, titulo: null,
      extra: h('div', { class: 'banco-item-dados' }, campoNome, item.capo ? h('p', { class: 'mini mudo' }, t('banco.capo', { n: item.capo })) : null),
      acoes: [mover(-1, t('banco.subir', { nome: item.nome }), 'chevUp', k === 0), mover(1, t('banco.descer', { nome: item.nome }), 'chevDown', k === total - 1), apagarBtn]
    });
  }

  function desenhar() {
    const banco = lerBanco();
    const ctx = contexto();
    if (!banco.itens.length) {
      trocar(corpo, h('div', { class: 'vazio' }, icon('bookmark', 36), h('p', null, t('banco.vazio')), h('a', { class: 'btn btn-primario', href: '/acordes/' }, t('banco.irParaAcordes'))));
      return;
    }
    trocar(corpo, ...porAfinacao(banco).map((grupo) => {
      let af = null;
      try { af = afinacaoDoItem(grupo.itens[0]); } catch { af = null; }
      const id = grupo.itens[0].afinacaoId;
      const nomeAf = id && predefinicao(id) ? t(`predefinicoes.${id}`) : t('banco.afinacaoPropria');
      return h('section', { class: 'banco-grupo' },
        h('div', { class: 'banco-grupo-cab' },
          h('h2', null, nomeAf, ' ', h('span', { class: 'mudo pequeno' }, af ? afinacaoPorExtenso(af, ctx) : grupo.afinacao), ' ', h('span', { class: 'tag' }, t('banco.quantos', { n: grupo.itens.length }))),
          h('button', { type: 'button', class: 'btn btn-texto peq', onClick: () => {
            atualizar({ afinacao: grupo.afinacao, afinacaoId: id ?? null, escalaMm: grupo.itens[0].escalaMm });
            roteador.ir('/acordes/');
          } }, icon('forward', 16), t('banco.usarAfinacao'))),
        h('div', { class: 'grade-diagramas' }, grupo.itens.map((item, k) => cartaoItem(item, k, grupo.itens.length))));
    }));
  }
  desenhar();

  const no = h('div', null,
    h('div', { class: 'hero' }, h('h1', { id: 'titulo-pagina', tabindex: '-1' }, t('banco.titulo')), h('p', null, t('banco.sub'))),
    h('div', { class: 'banco-acoes' },
      h('button', { type: 'button', class: 'btn btn-contorno peq', onClick: exportarArquivo }, icon('download', 16), t('banco.exportar')),
      h('button', { type: 'button', class: 'btn btn-contorno peq', onClick: () => arquivo.click() }, icon('upload', 16), t('banco.importar')), arquivo),
    status, corpo,
    avisoEl(t('banco.aviso')));
  return { titulo: t('banco.tituloAba'), node: no };
}
