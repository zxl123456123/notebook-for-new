import type { UIFieldServerProps } from 'payload'
import { canEdit } from './roles'

export async function ResearchWorkUsage({ id, payload, req }: UIFieldServerProps) {
  if (!id || !canEdit(req.user)) return null
  const directions = await payload.find({
    collection: 'research-directions', req, overrideAccess: false, draft: false, depth: 0,
    where: { _status: { equals: 'published' }, 'entries.work': { equals: id } },
    pagination: false, sort: 'title', select: { title: true },
  })
  if (!directions.docs.length) return <p>目前没有已发布方向引用此成果。</p>
  return <p>发布更改将更新以下方向中的论文信息：{directions.docs.map(direction => direction.title).join('、')}。</p>
}
