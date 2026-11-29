import { getPayload } from 'payload'
import config from '../src/payload.config'

async function bootstrap() {
  const email = process.env.GUIDES_ADMIN_EMAIL?.trim()
  const password = process.env.GUIDES_ADMIN_PASSWORD
  if (!email || !password || password.length < 12) {
    throw new Error('请设置 GUIDES_ADMIN_EMAIL 和至少 12 个字符的 GUIDES_ADMIN_PASSWORD。')
  }

  const payload = await getPayload({ config })
  try {
    const existing = await payload.count({ collection: 'users', overrideAccess: true })
    if (existing.totalDocs > 0) throw new Error('账号库已有用户。请通过现有管理员管理账号。')

    await payload.create({
      collection: 'users',
      overrideAccess: true,
      context: { bootstrapAdmin: true },
      data: { email, password, role: 'admin' },
    })
    console.log('首位管理员已创建，可登录 /admin。')
  } finally {
    await payload.destroy()
  }
}

bootstrap().catch((error: Error) => {
  console.error(error.message)
  process.exitCode = 1
})
