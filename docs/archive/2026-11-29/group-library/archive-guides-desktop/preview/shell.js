(() => {
  const mount = document.querySelector('[data-site-header]');
  const area = mount.dataset.siteHeader;
  const current = location.pathname.endsWith('/current.html');
  const live = 'http://127.0.0.1:3321';
  const sections = [
    ['首页', '/'], ['团队与研究', '/about'], ['毕业去向', '/alumni'],
    ['科研资料', '/library'], ['组内档案', '/archive'], ['科研指南', '/guides'],
  ];
  const sectionsHtml = sections.map(([label, path]) => {
    const key = path.slice(1);
    if (key === 'archive' || key === 'guides') {
      const state = key === area ? ' aria-current="page"' : '';
      return '<a target="_top" href="../index.html?page=' + key +
        '&amp;view=' + (current ? 'current' : 'proposal') + '"' + state + '>' + label + '</a>';
    }
    return '<a target="_blank" rel="noopener" href="' + live + path + '">' + label + '</a>';
  }).join('');
  mount.innerHTML = '<header class="site-header"><div class="header-inner">' +
    '<a class="site-brand" target="_blank" rel="noopener" href="' + live + '/"><span class="brand-symbol" aria-hidden="true"><i></i><i></i><i></i></span><span class="brand-type">堵威课题组</span></a>' +
    '<nav class="main-nav" aria-label="主导航">' + sectionsHtml +
    '<a class="member-link" target="_blank" rel="noopener" href="' + live + '/login">成员入口 <span aria-hidden="true">↗</span></a></nav></div></header>';
})();
