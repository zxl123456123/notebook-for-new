(() => {
  const guides = [
    {
      id: 'meeting', title: '第一次组会怎么准备', internal: true,
      sections: [
        ['先定一个想讨论的问题', '把“我读了一篇论文”改写成一个能在组会上讨论的问题。例如，同一份计算预算下，增加种群规模是否比延长迭代更有效？在准备单上写下你目前的判断，以及哪一种实验结果会让你改变判断。'],
        ['挑一张能支撑判断的图或表', '在论文或自己的实验记录中选一份证据。记下出处、页码或实验编号，讲清横纵轴、单位、比较基线和适用条件。如果两组实验的计算预算不同，把它列为待核对项。区分作者报告的结果和你自己复现的结果。'],
        ['排练一次，再带着问题去讨论', '先用一句话讲问题，再用一张图讲证据，最后说出仍不确定的地方。用准备单记下最希望听众回答的一个问题。提前试开原始论文、演示文稿和备用 PDF。'],
        ['会后留一条能执行的行动', '记录讨论中改变的判断、下一步实验、负责人和约定的回看时间。把记录和对应原件放回同一场组会，方便下次核对。'],
      ],
      attachment: '组会准备单',
    },
    {
      id: 'notes', title: '怎样整理一份文献笔记',
      sections: [
        ['标出原文位置', '在笔记开头记下文章题名、页码和图表编号，便于回到同一份材料。'],
        ['写下自己的问题', '把仍需核对的问题单列出来，下一次阅读时从这里接续。'],
      ],
    },
    {
      id: 'experiment', title: '实验记录里需要留下什么', internal: true,
      sections: [
        ['记录实验条件', '把本次使用的数据版本、参数和运行日期放在同一处。'],
        ['关联结果文件', '记录对应的图表文件和观测结果，方便下次复查。'],
      ],
    },
    {
      id: 'figures', title: '读图时如何核对比较条件',
      sections: [
        ['先辨认坐标和单位', '阅读坐标轴、图例和单位，再判断曲线各自对应哪一组条件。'],
        ['回看比较基线', '回到图注和正文，核对同一组数据的设置。'],
      ],
    },
  ]

  const proposed = document.body.dataset.version === 'proposal'
  const page = document.querySelector('#guide-page')
  const params = new URLSearchParams(location.search)
  const query = (params.get('q') || '').trim().slice(0, 120)
  const file = proposed ? 'proposal.html' : 'current.html'
  const guide = guides.find(item => item.id === params.get('guide'))
  const link = (q, id) => {
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (id) params.set('guide', id)
    return file + (params.size ? '?' + params.toString() : '')
  }
  const flag = guide => guide.internal ? '<small class="guide-scope">组内</small>' : ''
  const search = '<form class="guide-search" role="search" method="get"><label><input name="q" type="search" maxlength="120" aria-label="搜索指南标题或正文" placeholder="搜索标题或正文"></label><button type="submit">搜索</button></form>'
  const clear = query ? '<a class="guide-clear" href="' + file + '">清除搜索</a>' : ''

  if (!guide) {
    const term = query.toLocaleLowerCase()
    const matches = guides.filter(item => [item.title, ...item.sections.flat()].some(value => value.toLocaleLowerCase().includes(term)))
    const list = matches.length ? '<ul class="guide-rows">' + matches.map(item =>
      '<li><a href="' + link(proposed ? query : '', item.id) + '">' +
      (proposed ? '<i class="guide-book" aria-hidden="true"></i>' : '') +
      '<span class="guide-name">' + item.title + '</span>' + flag(item) +
      '<span class="guide-arrow" aria-hidden="true">→</span></a></li>').join('') + '</ul>' :
      '<p class="guide-empty">没有找到可查看的指南。</p>'
    page.className = 'guide-catalog'
    if (proposed) {
      page.innerHTML = '<header class="guide-head"><h1>科研指南</h1>' + search + '</header>' +
        '<div class="guide-catalog-body"><div class="guide-rail"><h2>' + (query ? '搜索结果' : '指南目录') +
        '</h2><span>' + matches.length + ' 篇</span>' + clear + '</div>' + list + '</div>'
    } else {
      page.innerHTML = '<header class="guide-head"><h1>科研指南</h1></header>' +
        '<div class="current-search">' + search + clear + '</div>' + list
    }
    page.querySelector('input').value = query
    return
  }

  page.className = 'guide-reader'
  document.title = guide.title + ' · 科研指南'
  const toc = guide.sections.map(([heading], index) => '<li><a href="#part-' + (index + 1) + '">' + heading + '</a></li>').join('')
  const sections = guide.sections.map(([heading, paragraph], index) =>
    '<section id="part-' + (index + 1) + '"><h2>' + heading + '</h2><p>' + paragraph + '</p></section>').join('')
  const attachment = guide.attachment ? '<section class="guide-attachment"><h2>附件</h2><a href="meeting-notes.pdf" download>' +
    (proposed ? guide.attachment + ' · PDF' : '下载 PDF') + ' <span aria-hidden="true">↓</span></a></section>' : ''
  const back = '<a class="guide-back" href="' + link(proposed ? query : '') + '">← 返回科研指南</a>'
  const heading = '<header class="guide-title"><h1>' + guide.title + '</h1>' + flag(guide) + '</header>'
  page.innerHTML = proposed
    ? back + heading + '<div class="guide-reading-grid"><nav class="guide-toc" aria-label="本文目录"><h2>本文目录</h2><ol>' +
      toc + '</ol></nav><article class="guide-text">' + sections + attachment + '</article></div>'
    : back + heading + '<article class="guide-text">' + sections + attachment + '</article>'
})()
