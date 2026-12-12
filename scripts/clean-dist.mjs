/**
 * 构建前清空 dist。
 *
 * 为什么需要：本项目用的 Vite 8（rolldown 版）实测**不会**清空 outDir
 * （`build.emptyOutDir: true` 与 CLI 的 `--emptyOutDir` 都不生效），
 * 旧哈希文件会一直堆积；而 Tauri 会把 dist 整个打进安装包，
 * 于是每次构建都白多出 1MB+ 的死文件（实测 dist 从 14MB 涨到 27MB）。
 *
 * 用法：pnpm build 会先执行本脚本，再跑 vite build。
 */
import { rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist', import.meta.url))

await rm(dist, { recursive: true, force: true })
