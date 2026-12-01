import { APIError, type CollectionConfig } from 'payload'
import { assertWorkCanBeRemoved, publicWorkURL, researchAccess, researchOperation, sourceKey } from './researchPublication'

export const ResearchWorks: CollectionConfig = {
  slug: 'research-works',
  labels: { singular: '研究成果', plural: '研究成果' },
  admin: { useAsTitle: 'shortTitle', defaultColumns: ['shortTitle', 'year', '_status'],
    description: '同一篇论文只需维护一条记录。发布修改会更新所有引用此成果的方向。' },
  versions: { drafts: { validate: false } },
  access: researchAccess,
  hooks: {
    beforeOperation: [researchOperation],
    beforeChange: [({ data }) => {
      if (data._status === 'published' && !publicWorkURL(data.url)) {
        throw new APIError('发布前请填写有效的 HTTP 或 HTTPS 论文链接。', 400, null, true)
      }
    }],
    afterChange: [async ({ doc, req }) => {
      if (doc._status !== 'draft') return
      // A draft over a published paper leaves the live row published; an actual withdrawal changes it.
      const live = await req.payload.db.findOne({
        collection: 'research-works', req, where: { id: { equals: doc.id }, _status: { equals: 'published' } }, select: { id: true },
      })
      if (!live) await assertWorkCanBeRemoved(req, doc.id, false)
    }],
    beforeDelete: [async ({ id, req }) => assertWorkCanBeRemoved(req, Number(id), true)],
  },
  fields: [
    { name: 'title', label: '正式题名', type: 'text', required: true, maxLength: 500 },
    { name: 'shortTitle', label: '中文短题', type: 'text', required: true, maxLength: 180 },
    { name: 'summary', label: '一句话介绍', type: 'textarea', required: true },
    { name: 'year', label: '年份', type: 'text', maxLength: 20 },
    { name: 'venue', label: '期刊或会议', type: 'text' },
    { name: 'url', label: '论文链接', type: 'text', required: true, maxLength: 2048,
      validate: (value: unknown) => !value || publicWorkURL(value) || '请输入有效的 HTTP 或 HTTPS 链接。' },
    { name: 'usage', type: 'ui', admin: { position: 'sidebar',
      components: { Field: './collections/ResearchWorkUsage#ResearchWorkUsage' } } },
    sourceKey,
  ],
}
