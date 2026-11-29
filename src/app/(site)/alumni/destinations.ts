type City = {
  id: string
  name: string
  region: string
  lat: number
  lon: number
  records: readonly { unit: string; role: string; year: string }[]
}

export const cities: readonly City[] = [
  {
    id: 'shanghai', name: '上海', region: '中国 · 华东', lat: 31.2304, lon: 121.4737,
    records: [
      { unit: '澄川工业计算研究所', role: '工业过程建模与优化', year: '2025' },
      { unit: '申澜智造科技', role: '生产计划与调度算法研发', year: '2024' },
      { unit: '禾序供应链科技', role: '物流网络优化', year: '2022' },
    ],
  },
  {
    id: 'shenzhen', name: '深圳', region: '中国 · 华南', lat: 22.5431, lon: 114.0579,
    records: [
      { unit: '南栖机器人研究院', role: '机器人运动规划', year: '2025' },
      { unit: '岭舟智造', role: '智能产线控制', year: '2023' },
    ],
  },
  {
    id: 'chengdu', name: '成都', region: '中国 · 西南', lat: 30.5728, lon: 104.0668,
    records: [{ unit: '锦衡能源实验室', role: '能源系统优化', year: '2024' }],
  },
  {
    id: 'singapore', name: '新加坡', region: '新加坡 · 东南亚', lat: 1.3521, lon: 103.8198,
    records: [
      { unit: '海峡运筹研究中心', role: '港口物流调度', year: '2025' },
      { unit: '狮湾智能系统', role: '决策优化工程', year: '2023' },
    ],
  },
  {
    id: 'munich', name: '慕尼黑', region: '德国 · 欧洲', lat: 48.1351, lon: 11.5820,
    records: [{ unit: '南德工业系统实验室', role: '制造系统仿真', year: '2023' }],
  },
  {
    id: 'boston', name: '波士顿', region: '美国 · 北美', lat: 42.3601, lon: -71.0589,
    records: [{ unit: '北岸决策科学中心', role: '多目标优化研究', year: '2022' }],
  },
]
