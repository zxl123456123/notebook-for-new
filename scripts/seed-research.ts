import { createHash } from 'node:crypto'
import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { getPayload, type Payload } from 'payload'
import config from '../src/payload.config'
import { selectedPapers } from '../src/app/(site)/components/selected-papers'

const labels: Record<string, [string, string]> = {
  '10.1109/TEVC.2025.3622888': ['重叠变量的学习型分解', '学习如何拆分变量相互重叠的大规模优化问题。'],
  '10.1109/TAI.2024.3444736': ['汽油调合调度', '将偏好预测用于汽油调合的多目标调度。'],
  '10.1109/TAI.2024.3373391': ['大规模全局优化的组合分解', '组合使用分解方法，求解大规模全局优化问题。'],
  '10.1109/TETCI.2024.3369710': ['两阶段搜索鲁棒解', '先定位目标函数的峰，再利用这些位置搜索鲁棒解。'],
  '10.1109/TETCI.2024.3353590': ['大规模原油调度', '将调度知识引入两阶段进化搜索，优化原油调度方案。'],
  '10.1109/TEVC.2022.3218375': ['可分问题的变量分解', '研究加性与非加性可分问题的分解方法。'],
  '10.1109/TEVC.2021.3092343': ['搜索方案的鲁棒区间', '给定一个方案，找出变量可以波动而方案仍保持稳健的范围。'],
  '10.1021/acs.iecr.0c05416': ['加氢裂化过程优化', '对加氢裂化过程进行混合建模，优化操作条件。'],
  '10.1016/j.swevo.2020.100741': ['多目标优化的路径繁殖算子', '沿路径生成新的候选解，用于多目标搜索。'],
  '10.1016/j.ins.2019.03.062': ['自适应分解进化算法', '用自适应分解处理包含多个优化目标的问题。'],
  '10.1109/TII.2018.2836189': ['订单调度中的变量分类', '对决策变量分类，求解高维鲁棒多目标订单调度问题。'],
  '10.1109/TCYB.2015.2512942': ['带脉冲控制的差分进化', '把事件触发的脉冲控制引入差分进化搜索。'],
}
const directions = [
  ['evolution', '进化计算', '通过选择与演化寻找更好的候选方案。'],
  ['scale', '大规模优化', '分解彼此关联的变量，协调求解高维问题。'],
  ['robustness', '鲁棒优化', '寻找在条件波动下仍表现稳定的方案。'],
  ['process', '工业过程优化', '优化汽油调合、原油调度等生产决策。'],
]

function identity(raw?: string | null) {
  if (!raw) return
  const address = URL.parse(raw.trim())
  if (!address || !['https:', 'http:'].includes(address.protocol) || address.username || address.password) return
  if (['doi.org', 'dx.doi.org'].includes(address.hostname.toLowerCase())) {
    return 'doi:' + address.pathname.slice(1).toLowerCase()
  }
  return address.href
}

function normalizedTitle(title?: string | null) {
  return title?.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
}

type Candidate = { title: string; url: string; year: string; venue: string; shortTitle: string; summary: string; direction?: string; legacyId?: string }

async function seed(payload: Payload) {
  const db = payload.db as unknown as PostgresAdapter
  const transactionID = await db.beginTransaction()
  if (!transactionID) throw new Error('无法建立预填事务')
  const req = { transactionID }
  try {
    await db.execute({ db: db.sessions[transactionID].db, sql: sql`select pg_advisory_xact_lock(310221, 1)` })
    const published = await payload.findGlobal({ slug: 'team-profile', draft: false, depth: 0, req })
    const latest = await payload.findGlobal({ slug: 'team-profile', draft: true, depth: 0, req })
    const old = published._status === 'published' ? published.works || [] : []
    const candidates = new Map<string, Candidate>()
    const review = new Set<string>()
    for (const paper of selectedPapers) {
      const [shortTitle, summary] = labels[paper.url.slice('https://doi.org/'.length)]
      candidates.set(identity(paper.url)!, { ...paper, year: String(paper.year), shortTitle, summary })
    }
    const blocked = new Set<string>()
    const oldKeys = new Set<string>()
    for (const row of old) {
      const key = identity(row.url)
      if (!key || !row.url || oldKeys.has(key)) {
        if (key) blocked.add(key)
        review.add('旧公开成果缺少有效地址或存在重复，请核对：' + row.title + ' ' + (row.url || ''))
        continue
      }
      oldKeys.add(key)
      const current = candidates.get(key)
      candidates.set(key, {
        title: row.title, url: row.url, year: row.year?.trim() || current?.year || '',
        shortTitle: current?.shortTitle || row.title, summary: row.summary?.trim() || current?.summary || '',
        venue: current?.venue || '', direction: current?.direction, legacyId: row.id || undefined,
      })
    }
    if (latest._status === 'draft' && JSON.stringify(latest.works || []) !== JSON.stringify(old)) {
      for (const row of latest.works || []) {
        if (!old.some(prior => JSON.stringify(prior) === JSON.stringify(row))) review.add('旧草稿另有编辑，请核对：' + row.title)
      }
      for (const row of old) {
        if (!latest.works?.some(draft => draft.id === row.id)) review.add('旧草稿移除了公开条目，请核对：' + row.title)
      }
    }

    const titles = new Map<string, string[]>()
    for (const [key, row] of candidates) {
      const title = normalizedTitle(row.title)
      if (title) titles.set(title, [...(titles.get(title) || []), key])
    }
    for (const keys of titles.values()) {
      if (keys.length < 2) continue
      for (const key of keys) {
        blocked.add(key)
        const row = candidates.get(key)!
        review.add((row.legacyId ? '旧公开记录' : '内置成果') + '同题异址，暂缓导入：' + row.title + ' ' + row.url)
      }
    }
    const existing = (await payload.find({ collection: 'research-works', draft: true, pagination: false, depth: 0, req })).docs
    const linked = new Map<string, number[]>()
    for (const [key, row] of candidates) {
      if (blocked.has(key)) continue
      const sourceKey = row.legacyId ? 'legacy:' + row.legacyId : 'source:' + createHash('sha256').update(key).digest('hex')
      const matched = existing.filter(item => identity(item.url) === key || item.sourceKey === sourceKey)
      if (matched.length > 1 || (!matched.length && existing.some(item => normalizedTitle(item.title) === normalizedTitle(row.title)))) {
        review.add('疑似重复成果，请核对：' + row.title + ' ' + row.url)
        continue
      }
      const found = matched[0]
      if (found && (found.title !== row.title || identity(found.url) !== key || String(found.year || '') !== row.year || (row.legacyId && row.summary && found.summary !== row.summary))) {
        review.add('保留已有成果的人工修改；请对账：' + row.title)
      }
      const work = found || await payload.create({
        collection: 'research-works', draft: true, req,
        data: { sourceKey, title: row.title, year: row.year, url: row.url, venue: row.venue, shortTitle: row.shortTitle, summary: row.summary },
      })
      if (!found) existing.push(work)
      if (row.direction) {
        const ids = linked.get(row.direction) || []
        ids.push(work.id)
        linked.set(row.direction, ids)
      } else {
        review.add('旧公开成果待指定方向：' + row.title)
      }
      console.log(found ? '复用' : '新增草稿', work.id, row.title)
    }

    const priorDirections = (await payload.find({ collection: 'research-directions', draft: true, pagination: false, depth: 0, req })).docs
    for (const [index, [slug, title, summary]] of directions.entries()) {
      const sourceKey = 'direction:' + slug
      const matches = priorDirections.filter(item => item.sourceKey === sourceKey || item.title === title)
      if (matches.length) {
        if (matches.length > 1) review.add('方向有重复匹配，请核对：' + title)
        console.log('保留已有方向', title)
        continue
      }
      await payload.create({ collection: 'research-directions', draft: true, req,
        data: { sourceKey, title, summary, sortOrder: index + 1, featuredCount: 2, entries: (linked.get(title) || []).map(work => ({ work })) },
      })
      console.log('新增方向草稿', title)
    }
    await db.commitTransaction(transactionID)
    for (const entry of review) console.warn(entry)
    console.log('完成预填。待人工核对：%d 项。', review.size)
    if (review.size) process.exitCode = 2
  } catch (error) {
    await db.rollbackTransaction(transactionID)
    throw error
  }
}

const payload = await getPayload({ config })
try {
  await seed(payload)
} finally {
  await payload.destroy()
}
