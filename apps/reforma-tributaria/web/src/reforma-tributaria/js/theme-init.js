// Aplica o tema e o tamanho de texto salvos ANTES da pintura (evita "flash" de tema). Arquivo externo por causa da CSP (sem scripts inline).
// O tema é um só para o site todo (chave st26:prefs): o que se escolhe na página principal vale em todos os apps.
// O tamanho do texto continua o deste app (strt:prefs), com o do site de reserva.
(function () {
  var r = document.documentElement;
  function ler(chave) {
    try { return JSON.parse(localStorage.getItem(chave) || 'null'); } catch (e) { return null; }
  }
  function aplicar() {
    var site = ler('st26:prefs');
    var p = ler('strt:prefs') || site || {};
    var tema = (site && site.tema) || p.tema;
    if (tema === 'CLARO') r.setAttribute('data-theme', 'light');
    else if (tema === 'ESCURO') r.setAttribute('data-theme', 'dark');
    else r.removeAttribute('data-theme');
    var f = { PEQUENA: 0.9, NORMAL: 1, GRANDE: 1.15, MUITO_GRANDE: 1.3 }[p.tamanhoFonte];
    if (f) r.style.setProperty('--fs', String(f));
  }
  aplicar();
  // Cor da barra do navegador: os dois <meta name="theme-color"> seguem o aparelho (media); com Claro ou Escuro forçado, os dois
  // recebem a cor do cabeçalho daquele tema. Observa data-theme, então vale para qualquer código que troque o tema.
  var COR_BARRA = { light: '#FFFFFF', dark: '#0C2340' };
  function barra() {
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) {
      var m = metas[i];
      if (!m.hasAttribute('data-auto')) m.setAttribute('data-auto', m.getAttribute('content'));
      m.setAttribute('content', COR_BARRA[r.getAttribute('data-theme')] || m.getAttribute('data-auto'));
    }
  }
  if (document.querySelectorAll && typeof MutationObserver === 'function') {
    barra();
    new MutationObserver(barra).observe(r, { attributes: true, attributeFilter: ['data-theme'] });
  }
  // volta pelo navegador (página em cache) e troca de tema em outra aba
  window.addEventListener('pageshow', function (e) { if (e.persisted) aplicar(); });
  window.addEventListener('storage', function (e) { if (e.key === 'st26:prefs') aplicar(); });
})();
