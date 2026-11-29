import { readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import sharp from 'sharp'
import { getSiteSession } from '../../../session'

export const dynamic = 'force-dynamic'
const privateHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, payload } = await getSiteSession()
  if (!user) return new Response(null, { status: 403, headers: privateHeaders })
  const { id } = await params
  const missing = () => new Response(null, { status: 404, headers: privateHeaders })
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) return missing()
  const { docs: [photo] } = await payload.find({
    collection: 'resources', user, overrideAccess: false, depth: 0, limit: 1,
    where: { id: { equals: Number(id) }, visibility: { equals: 'internal' }, kind: { equals: 'file' } },
    select: { filename: true, mimeType: true },
  })
  const filename = photo?.filename
  if (!filename || basename(filename) !== filename || !photo.mimeType?.startsWith('image/')) return missing()
  const directory = payload.collections.resources.config.upload
  if (!directory || typeof directory !== 'object' || !directory.staticDir) return missing()
  try {
    // Release the original file before decoding so the image cache cannot lock it on Windows.
    const original = await readFile(join(/* turbopackIgnore: true */ directory.staticDir, filename))
    const bytes = await sharp(original, { animated: false })
      .autoOrient().resize({ width: 360, height: 280, fit: 'inside', withoutEnlargement: true }).webp({ quality: 74 }).toBuffer()
    return new Response(new Uint8Array(bytes), { headers: { ...privateHeaders, 'Content-Type': 'image/webp' } })
  } catch {
    return missing()
  }
}
