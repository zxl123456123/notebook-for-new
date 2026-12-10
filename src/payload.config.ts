import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { zh } from '@payloadcms/translations/languages/zh'
import { buildConfig } from 'payload'
import { Users } from './collections/Users'
import { Guides } from './collections/Guides'
import { Media } from './collections/Media'
import { Library } from './collections/Library'
import { LibraryTopics } from './collections/LibraryTopics'
import { Archives } from './collections/Archives'
import { ResearchWorks } from './collections/ResearchWorks'
import { ResearchDirections } from './collections/ResearchDirections'
import { TeamProfile } from './globals/TeamProfile'

const configDirectory = dirname(fileURLToPath(import.meta.url))

export default buildConfig({
  admin: {
    theme: 'all',
    user: Users.slug,
    importMap: {
      baseDir: configDirectory,
    },
  },
  collections: [Users, Guides, Media, Library, LibraryTopics, Archives, ResearchWorks, ResearchDirections],
  globals: [TeamProfile],
  db: postgresAdapter({
    pool: { connectionString: process.env.DATABASE_URL || '' },
    push: false,
    migrationDir: resolve(configDirectory, 'migrations'),
  }),
  graphQL: { disable: true },
  i18n: {
    fallbackLanguage: 'zh',
    supportedLanguages: { zh },
  },
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: resolve(configDirectory, 'payload-types.ts'),
  },
  upload: {
    limits: { fileSize: 20 * 1024 * 1024 + 1 },
    abortOnLimit: true,
  },
})
