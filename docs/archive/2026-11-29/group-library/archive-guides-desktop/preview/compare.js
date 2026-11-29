(() => {
  const params = new URLSearchParams(location.search);
  const page = params.get('page') === 'guides' ? 'guides' : 'archive';
  const view = ['both', 'current'].includes(params.get('view')) ? params.get('view') : 'proposal';
  const area = page === 'guides' ? '科研指南' : '组内档案';
  const names = { current: '现状重建', proposal: '桌面提案' };
  const initialState = new URLSearchParams();
  if (page === 'archive' && params.get('tab') === 'albums') initialState.set('view', 'albums');
  if (page === 'guides') {
    for (const key of ['guide', 'q']) if (params.has(key)) initialState.set(key, params.get(key));
  }
  let activeState = initialState;
  const frameUrl = (version, state) => page + '/' + version + '.html' + (state.size ? '?' + state : '');
  function refreshLinks(state) {
    for (const link of document.querySelectorAll('.tools nav a')) {
      const targetPage = link.dataset.page || page;
      const targetView = link.dataset.view || view;
      const search = new URLSearchParams({ page: targetPage, view: targetView });
      if (targetPage === page && page === 'archive' && state.get('view') === 'albums') search.set('tab', 'albums');
      if (targetPage === page && page === 'guides') {
        for (const key of ['guide', 'q']) if (state.has(key)) search.set(key, state.get(key));
      }
      link.href = '?' + search;
    }
    document.querySelector('#original').href = frameUrl(view === 'current' ? 'current' : 'proposal', state);
  }
  for (const link of document.querySelectorAll('.tools nav a')) {
    const targetPage = link.dataset.page || page;
    const targetView = link.dataset.view || view;
    if (targetPage === page && targetView === view) link.setAttribute('aria-current', 'true');
  }
  document.title = area + ' · 桌面对照稿';
  refreshLinks(initialState);
  const panes = document.getElementById('panes');
  panes.classList.toggle('pair', view === 'both');
  for (const version of view === 'both' ? ['current', 'proposal'] : [view]) {
    const pane = document.createElement('section');
    pane.className = 'pane';
    if (view === 'both') {
      const caption = document.createElement('h2');
      caption.textContent = names[version];
      caption.className = 'caption';
      pane.append(caption);
    }
    const stage = document.createElement('div');
    stage.className = 'stage';
    const frame = document.createElement('iframe');
    frame.title = area + ' · ' + names[version];
    frame.src = frameUrl(version, initialState);
    frame.addEventListener('load', () => {
      const readState = () => {
        activeState = new URLSearchParams(frame.contentWindow.location.search);
        refreshLinks(activeState);
      };
      readState();
      frame.contentDocument.addEventListener('pointerdown', readState, { capture: true });
      frame.contentDocument.addEventListener('focusin', readState);
    });
    stage.append(frame);
    pane.append(stage);
    panes.append(pane);
    if (view === 'both') {
      const fit = () => {
        const scale = stage.clientWidth / 1366;
        frame.style.width = '1366px';
        frame.style.height = Math.max(768, Math.floor(stage.clientHeight / scale)) + 'px';
        frame.style.transform = 'scale(' + scale + ')';
      };
      new ResizeObserver(fit).observe(stage);
      fit();
    }
  }
})();
