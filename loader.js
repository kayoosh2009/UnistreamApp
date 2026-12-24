(function () {
  const isNested = window.location.pathname.includes('/analysis/');
  const logoPath = isNested ? '../icons/logo.png' : 'icons/logo.png';

  const loader = document.createElement('div');
  loader.id = 'pageLoader';
  loader.className = 'page-loader';
  loader.innerHTML = `<img src="${logoPath}" alt="Loading..." class="page-loader-logo">`;

  document.body.prepend(loader);

  window.addEventListener('load', () => {
    loader.classList.add('hidden-loader');
    setTimeout(() => loader.remove(), 400);
  });
})();