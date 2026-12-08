// Aplica o tema salvo ANTES da pintura (evita flash de tema). Compartilha a preferência do portal (st26:prefs).
(function () {
  try {
    var p = JSON.parse(localStorage.getItem('st26:prefs') || 'null');
    if (!p) return;
    var r = document.documentElement;
    if (p.tema === 'CLARO') r.setAttribute('data-theme', 'light');
    else if (p.tema === 'ESCURO') r.setAttribute('data-theme', 'dark');
  } catch (e) { /* sem armazenamento: segue o tema do sistema */ }
})();
