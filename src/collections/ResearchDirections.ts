import { APIError, type CollectionConfig } from 'payload'
import { researchAccess, researchOperation, sourceKey } from './researchPublication'

export const ResearchDirections: CollectionConfig = {
  slug: 'research-directions',
  labels: { singular: '研究方向', plural: '研究方向' },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'sortOrder', '_status'],
    preview: (doc) => doc.id ? '/research-preview/' + doc.id : null },
  versions: { drafts: { validate: false } },
  access: researchAccess,
  hooks: {
    beforeOperation: [researchOperation],
    beforeChange: [async ({ data, req }) => {
      const rows = (data.entries ?? []) as { work?: number | { id: number } | null }[]
      const ids = rows.map(row => typeof row.work === 'object' ? row.work?.id : row.work)
      if (ids.some(id => !Number.isInteger(id)) || new Set(ids).size !== ids.length) {
        throw new APIError('请为每项选择不同的研究成果。', 400, null, true)
      }
      if (!ids.length) return
      const publishing = data._status === 'published'
      const refs = await req.payload.find({ collection: 'research-works', req, overrideAccess: true,
        draft: !publishing, depth: 0, pagination: false, select: { title: true },
        where: { id: { in: ids as number[] }, ...(publishing ? { _status: { equals: 'published' } } : {}) } })
      const available = new Set(refs.docs.map(doc => doc.id))
      const missing = ids.filter(id => !available.has(Number(id)))
      if (missing.length) throw new APIError(
        (publishing ? '请先发布或移除关联成果' : '请移除已不存在的成果') + ' #' + missing.join('、#') + '。', 409, null, true)
    }],
  },
  fields: [
    { name: 'title', label: '方向名称', type: 'text', required: true, maxLength: 100 },
    { name: 'summary', label: '一句话介绍', type: 'textarea', required: true },
    { name: 'sortOrder', label: '首页顺序', type: 'number', required: true, defaultValue: 0 },
    { name: 'featuredCount', label: '精选展示数量', type: 'number', required: true, defaultValue: 2,
      admin: { hidden: true },
      min: 2, max: 3, validate: (v: unknown) => v === 2 || v === 3 || '请选择 2 或 3 项。' },
    { name: 'entries', label: '关联成果', type: 'array',
      admin: { description: '拖动调整该方向下的论文顺序。' },
      fields: [
        { name: 'work', label: '研究成果', type: 'relationship', relationTo: 'research-works', required: true },
        { name: 'summaryOverride', label: '关联论文简介（供编辑参考）', type: 'textarea' },
      ] },
    sourceKey,
  ],
}
