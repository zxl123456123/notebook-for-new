const meetings = [
  { date: '2026-11-20', title: '实验设计与对照方法', presenter: '林舟', files: [['PDF', '实验设计汇报'], ['笔记', '讨论记录']] },
  { date: '2026-11-13', title: '多目标优化文献共读', presenter: '许遥', files: [['PDF', '文献汇报']] },
  { date: '2026-11-06', title: '仿真实验的结果复核', presenter: '周禾', files: [['PDF', '结果复核汇报'], ['笔记', '组会记录']] },
  { date: '2026-10-30', title: '研究进展与下月安排', presenter: '沈知', files: [['笔记', '进展记录']] },
]
const albums = [
  { date: '2026-11-05', title: '秋季校园漫步', images: [['walk.webp','林荫步道'],['grove.webp','秋日庭园']] },
  { date: '2026-04-17', title: '春季研讨工作坊', images: [['atelier.webp','研讨室'],['table.webp','讨论桌']] },
]
const proposed = document.body.dataset.layout === 'proposal'
const records = document.querySelector('#records')
const photo = document.querySelector('#photo')
const file = document.querySelector('#file')
let openAlbum = 0
let photoIndex = 0

function fileList(record, index) {
  return '<ul class="archive-files">' + record.files.map(([kind,title], n) =>
    `<li><button data-file="${index}/${n}" type="button"><span class="file-glyph" aria-hidden="true"></span><span class="archive-file-kind">${kind}</span><span class="file-title">${title}</span><span class="archive-file-arrow" aria-hidden="true">↗</span></button></li>`
  ).join('') + '</ul>'
}
function meeting(record, index) {
  const fullDate = record.date.replaceAll('-', '.')
  if (!proposed) return `<article class="archive-record"><time datetime="${record.date}">${fullDate}</time><div class="archive-record-content"><h2>${record.title}</h2><p>汇报人 · ${record.presenter}</p><details class="archive-meeting-files"><summary>本次资料 <span class="archive-file-count">${record.files.length} 项</span></summary>${fileList(record,index)}</details></div></article>`
  return `<details class="meeting" ${index === 0 ? 'open' : ''}><summary><time datetime="${record.date}">${fullDate.slice(5)}</time><strong>${record.title}</strong><span class="presenter">${record.presenter}</span><span class="file-count">${record.files.length} 项</span><span class="chevron" aria-hidden="true"></span></summary>${fileList(record,index)}</details>`
}
function album(record, index) {
  const fullDate = record.date.replaceAll('-', '.')
  if (!proposed) return `<article class="archive-record"><time datetime="${record.date}">${fullDate}</time><div class="archive-record-content"><h2>${record.title}</h2><button type="button" class="album-cover" data-album="${index}" aria-label="打开相册：${record.title}"><span class="album-stack">${record.images.map(([name]) => `<img src="${name}" alt="">`).join('')}</span><span class="album-cover-caption">查看 ${record.images.length} 张照片 ↗</span></button></div></article>`
  return `<article><button class="album-tile" type="button" data-album="${index}" aria-label="打开相册：${record.title}"><span class="album-art"><img src="${record.images[0][0]}" alt=""><span>${record.images.length} 张</span></span><span class="album-caption"><time datetime="${record.date}">${fullDate}</time><strong>${record.title}</strong><i aria-hidden="true">↗</i></span></button></article>`
}
function render() {
  const isAlbum = new URLSearchParams(location.search).get('view') === 'albums'
  document.querySelector('.archive-switch').innerHTML = ['meetings','albums'].map((value,i) =>
    `<a href="?view=${value}" ${Boolean(i) === isAlbum ? 'aria-current="page"' : ''}>${i ? '活动相册' : '组会记录'}</a>`
  ).join('')
  const heading = proposed ? `<div class="year-heading"><h2>2026 年</h2><span>${isAlbum ? albums.length+' 本相册' : meetings.length+' 次组会'}</span><small class="sample-label">${isAlbum ? '示例相册 · 场景插图' : '成员视图 · 示例档案'}</small></div>` : ''
  const cols = proposed && !isAlbum ? '<div class="meeting-columns" aria-hidden="true"><span>日期</span><span>组会主题</span><span>汇报人</span><span>资料</span></div>' : ''
  records.innerHTML = heading + cols + '<div class="' + (proposed && isAlbum ? 'album-grid' : 'archive-records') + '">' +
    (isAlbum ? albums.map(album) : meetings.map(meeting)).join('') + '</div>'
}
function showImage() {
  const album = albums[openAlbum]
  const [name, caption] = album.images[photoIndex]
  const img = document.querySelector('#picture')
  img.src = name
  img.alt = caption + '，示例插图'
  document.querySelector('#photo-count').textContent = (photoIndex+1) + ' / ' + album.images.length + ' · ' + caption + '（示意）'
}
function step(delta) {
  const total = albums[openAlbum].images.length
  photoIndex = (photoIndex + total + delta) % total
  showImage()
}

records.addEventListener('click', event => {
  const albumButton = event.target.closest('[data-album]')
  if (albumButton) {
    openAlbum = Number(albumButton.dataset.album)
    photoIndex = 0
    document.querySelector('#album-title').textContent = albums[openAlbum].title
    showImage()
    photo.showModal()
  }
  const fileButton = event.target.closest('[data-file]')
  if (fileButton) {
    const [m, f] = fileButton.dataset.file.split('/').map(Number)
    const [kind,title] = meetings[m].files[f]
    document.querySelector('#file-kind').textContent = kind
    document.querySelector('#file-title').textContent = title
    document.querySelector('#file-meeting').textContent = meetings[m].title + ' · ' + meetings[m].date
    file.showModal()
  }
})
document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()))
document.querySelector('#previous').addEventListener('click', () => step(-1))
document.querySelector('#next').addEventListener('click', () => step(1))
photo.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    step(event.key === 'ArrowLeft' ? -1 : 1)
  }
})
render()
