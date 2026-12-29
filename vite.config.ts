import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  "connect-src 'self' https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

const productionCsp = {
  name: 'production-csp',
  apply: 'build' as const,
  transformIndexHtml() {
    return [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
        injectTo: 'head-prepend' as const,
      },
    ]
  },
}

export default defineConfig({
  base: './',
  plugins: [react(), productionCsp],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Demo export timestamps are authored in UTC+8 and the stats pipeline reads
    // local clock time. Pin tests to Asia/Shanghai so CI (UTC) matches local runs.
    env: { TZ: 'Asia/Shanghai' },
  },
})
