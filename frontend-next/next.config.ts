import type { NextConfig } from 'next'
import path from 'path'

const nextConfig: NextConfig = {
  // Pin turbopack to this app so a lockfile higher up (e.g. ~/package-lock.json)
  // is not treated as the workspace root.
  turbopack: {
    root: path.join(__dirname),
  },
}

export default nextConfig
