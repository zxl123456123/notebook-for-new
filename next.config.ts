import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  experimental: { globalNotFound: true },
  turbopack: {
    root: import.meta.dirname,
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
