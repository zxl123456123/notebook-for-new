import config from '@payload-config'
import { getPayload } from 'payload'
import { selectedPapers } from './selected-papers'

export const facultyPage = 'https://faculty.ecust.edu.cn/cise/dw/main.htm'
export const affiliation = '华东理工大学 · 信息科学与工程学院'
export const teamIntroduction = '研究智能优化的理论、方法与应用，关注复杂工业过程中的决策优化问题。'

export function publicUrl(value?: string | null) {
  if (!value || !URL.canParse(value)) return undefined
  const url = new URL(value)
  return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined
}

export async function getPublicTeam() {
  const payload = await getPayload({ config })
  const profile = await payload.findGlobal({
    slug: 'team-profile',
    depth: 0,
    draft: false,
    overrideAccess: false,
  })
  const published = profile._status === 'published' ? profile : undefined
  const sourcedWorks = published?.works?.filter((work) => publicUrl(work.url))
  return {
    introduction: published?.introduction?.trim() || teamIntroduction,
    people: published?.people || [],
    works: sourcedWorks?.length ? sourcedWorks : selectedPapers,
  }
}
