// Раннее применение темы до отрисовки <body> (устраняет белую вспышку при F5, особенно в тёмной теме).
// Подключается внешним синхронным скриптом в <head>: inline-скрипты запрещены строгим CSP ядра (script-src /apps/ /core/).
(function () {
  var root = document.documentElement;
  var theme = null;
  try {
    var q = new URLSearchParams(location.search).get('yadro-theme');
    if (q === 'dark' || q === 'light') theme = q;
  } catch {}
  if (!theme) {
    try {
      var saved = localStorage.getItem('yadro-theme');
      if (saved === 'dark' || saved === 'light') theme = saved;
    } catch {}
  }
  if (!theme && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches) {
    theme = 'dark';
  }
  if (theme) root.dataset.theme = theme;
  // Подхватываем тему от страницы ядра ещё до загрузки React-бандла.
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || !e.data || e.data.type !== 'yadro.theme') return;
    root.dataset.theme = e.data.dark === true ? 'dark' : 'light';
  });
})();
