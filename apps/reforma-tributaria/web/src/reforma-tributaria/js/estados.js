// Estados de interface (carregando, erro de carga com nova tentativa e busca vazia) em HTML puro,
// com textos vindos do catálogo i18n e tokens visuais do design SaibaTudo (base.css/app.css).
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function htmlCarregando() {
  const card = '<div class="skel-card"><div class="skel skel-linha"></div><div class="skel skel-linha curta"></div><div class="skel skel-linha"></div></div>';
  return `<div class="estado-carregando" aria-hidden="true">${card.repeat(3)}</div>`;
}

export function htmlErroCarga(c, erro) {
  const detalhe = erro?.message ? `<p class="mudo mini">${esc(erro.message)}</p>` : '';
  return `<div class="bloco-erro">
    <svg class="bloco-erro-ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
    <div class="bloco-erro-corpo">
      <strong>${esc(c.erroCargaTitulo)}</strong>
      <p>${esc(c.erroCargaTexto)}</p>
      ${detalhe}
      <button type="button" class="btn btn-contorno" data-acao="recarregar">${esc(c.tentarNovamente)}</button>
    </div>
  </div>`;
}

export function htmlBuscaVazia(c) {
  return `<div class="estado-vazio">
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.5" y2="16.5"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
    <p>${esc(c.buscaVazia)}</p>
    <button type="button" class="btn btn-contorno" data-acao="limpar-busca">${esc(c.limparBusca)}</button>
  </div>`;
}