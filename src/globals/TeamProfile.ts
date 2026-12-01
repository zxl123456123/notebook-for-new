import { APIError, Forbidden, ValidationError, type GlobalConfig, type PayloadRequest, type TextField } from 'payload'

import { canEdit, isAdmin } from '../collections/roles'
import type { TeamProfile as TeamProfileData } from '../payload-types'

function validSource(value: unknown) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return false
  const url = URL.parse(value)
  return Boolean(url && !url.username && !url.password)
}

function checkPublishedWorks(doc: Pick<TeamProfileData, '_status' | 'works'>, req: PayloadRequest) {
  if (doc._status !== 'published' || !Array.isArray(doc.works)) return
  const errors = doc.works.flatMap((work, index) => validSource(work?.url) ? [] : [{
    path: `works.${index}.url`,
    message: `请为第 ${index + 1} 项成果填写有效的 HTTP 或 HTTPS 来源链接，再发布。`,
  }])
  if (errors.length) throw new ValidationError({ errors, global: 'team-profile', req }, req.t)
}

function assertLegacyWorksUnchanged(previous: TeamProfileData['works'], next: TeamProfileData['works']) {
  const fields = (rows: TeamProfileData['works']) => (rows ?? []).map(row =>
    [row.id, row.title, row.year, row.summary, row.url].map(value => value ?? null))
  if (JSON.stringify(fields(previous)) !== JSON.stringify(fields(next))) {
    throw new APIError('旧成果目录已冻结。请在「研究成果」中编辑。', 409, null, true)
  }
}
const sourceURL: TextField = {
  name: 'url', label: '来源链接', type: 'text', maxLength: 2048,
  validate: (value) => !value || validSource(value) || '请填写有效的 HTTP 或 HTTPS 链接。',
}

export const TeamProfile: GlobalConfig = {
  slug: 'team-profile',
  label: '公开团队资料',
  admin: { description: '仅填写已确认可公开的简介、成员和成果。管理员发布后显示在课题组网站。' },
  versions: { drafts: { validate: true } },
  access: {
    read: ({ req }) => canEdit(req.user) || { _status: { equals: 'published' } },
    readVersions: ({ req }) => canEdit(req.user),
    update: ({ data, req }) => isAdmin(req.user) || (canEdit(req.user) && data?._status !== 'published'),
  },
  hooks: {
    beforeOperation: [async ({ args, operation, overrideAccess, req }) => {
      if (operation === 'restoreVersion') {
        if (!overrideAccess && !isAdmin(req.user)) throw new Forbidden(req.t)
        // Payload restores a version directly, without running beforeChange.
        const frozen = process.env.RESEARCH_SHOWCASE_MODE === 'published'
        if (!args.draft || frozen) {
          const { version } = await req.payload.findGlobalVersionByID({
            slug: 'team-profile', id: args.id, depth: 0, req, overrideAccess,
          })
          if (frozen) {
            const current = await req.payload.findGlobal({ slug: 'team-profile', req, draft: !!args.draft,
              overrideAccess: true, depth: 0, select: { works: true } })
            assertLegacyWorksUnchanged(current.works, version.works)
          }
          if (!args.draft) checkPublishedWorks(version, req)
        }
        return
      }
      if (overrideAccess || isAdmin(req.user)) return
      if (operation === 'update' && (!canEdit(req.user) || args.draft !== true
        || args.data?._status === 'published' || args.publishAllLocales || args.publishSpecificLocale || args.unpublishAllLocales)) {
        throw new Forbidden(req.t)
      }
    }],
    beforeChange: [async ({ data, req }) => {
      // Field-level beforeValidate has already merged omitted rows and the current status.
      if (process.env.RESEARCH_SHOWCASE_MODE === 'published') {
        const current = await req.payload.findGlobal({ slug: 'team-profile', req, draft: data._status !== 'published',
          overrideAccess: true, depth: 0, select: { works: true } })
        assertLegacyWorksUnchanged(current.works, data.works)
      }
      checkPublishedWorks(data, req)
    }],
  },
  fields: [
    { name: 'introduction', type: 'textarea', label: '团队简介' },
    {
      name: 'people', type: 'array', label: '公开成员', labels: { singular: '成员', plural: '成员' },
      fields: [
        { name: 'name', type: 'text', label: '姓名', required: true, maxLength: 100 },
        { name: 'role', type: 'text', label: '身份或职务', maxLength: 150 },
        { name: 'bio', type: 'textarea', label: '简介' },
        { ...sourceURL },
      ],
    },
    {
      name: 'works', type: 'array', label: '代表成果',
      admin: { readOnly: process.env.RESEARCH_SHOWCASE_MODE === 'published' }, labels: { singular: '成果', plural: '成果' },
      fields: [
        { name: 'title', type: 'text', label: '成果标题', required: true, maxLength: 500 },
        { name: 'year', type: 'text', label: '年份', maxLength: 20 },
        { name: 'summary', type: 'textarea', label: '简介' },
        { ...sourceURL, label: '来源链接（发布时必填）' },
      ],
    },
  ],
}
