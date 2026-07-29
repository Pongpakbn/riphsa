import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  // ใช้ alias เดียวกับ tsconfig (@/* → ./*) ให้เทส import ได้เหมือนโค้ดจริง
  resolve: {
    alias: {
      '@': resolve(here),
    },
  },
  test: {
    environment: 'node', // เทส helper เป็น pure TS ไม่ต้องมี DOM
    include: ['**/*.test.ts'],
  },
})
