export const libraryKinds = [
  { label: '笔记', value: 'note' },
  { label: '链接', value: 'link' },
  { label: '附件', value: 'file' },
] as const

export const libraryTopics = [
  { label: '论文写作', value: 'writing' },
  { label: '科研方法', value: 'research' },
  { label: '组会报告', value: 'meetings' },
  { label: '入组指南', value: 'onboarding' },
  { label: '工具与模板', value: 'tools' },
  { label: '组内生活', value: 'life' },
] as const

export type LibraryKind = (typeof libraryKinds)[number]['value']
export type LibraryTopic = (typeof libraryTopics)[number]['value']

export const libraryFileMimeTypes: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}

export const libraryFileAccept = Object.keys(libraryFileMimeTypes).join(',')
export const maxLibraryFileBytes = 20 * 1024 * 1024
