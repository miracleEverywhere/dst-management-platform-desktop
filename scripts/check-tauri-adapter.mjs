/* eslint-disable sonarjs/no-clear-text-protocols -- 校验脚本刻意使用 LAN 的 http 地址模拟 DMP 服务端 */
/**
 * 离线校验 Tauri 网络 adapter（不需要 Tauri 运行时）。
 *
 * 用法：
 *   node scripts/check-tauri-adapter.mjs
 *
 * 覆盖点：
 * 1. GET + params 拼接（含 baseURL）
 * 2. 自定义请求头（X-DMP-TOKEN）原样透传
 * 3. POST JSON：body 序列化 + content-type
 * 4. FormData：序列化成 multipart 字节并强制覆盖 content-type（含 boundary）
 * 5. responseType: blob
 * 6. HTTP 4xx/5xx → axios 错误形状
 * 7. 超时 → ECONNABORTED
 */

import assert from 'node:assert/strict'
import { copyFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import axios from 'axios'

// 本项目 package.json 没有 "type": "module"，直接 import 源码会被当成 CJS。
// 这里把 adapter 复制成 .mjs 再加载（adapter 顶部没有任何 import，复制无副作用）。
const loadAdapter = async () => {
  const directory = await mkdtemp(join(tmpdir(), 'dmp-adapter-'))
  const target = join(directory, 'tauri.mjs')

  await copyFile(new URL('../src/platform/net/tauri.js', import.meta.url), target)

  return import(pathToFileURL(target).href)
}

const { createTauriAdapter } = await loadAdapter()

const calls = []

const stubFetch = handler => (url, init) => {
  calls.push({ url, init })

  return Promise.resolve(handler(url, init))
}

const jsonResponse = (payload, status = 200) => new Response(JSON.stringify(payload), {
  status,
  headers: { 'content-type': 'application/json' },
})

const makeInstance = (fetchImpl, options = {}) => {
  const instance = axios.create({ baseURL: 'http://192.168.1.10:9999/v3', ...options })

  instance.defaults.adapter = createTauriAdapter(config => instance.getUri(config), { fetch: fetchImpl })

  return instance
}

const cases = []

const test = (name, run) => cases.push({ name, run })

test('GET 拼接 baseURL 与 params，并透传 X-DMP-TOKEN', async () => {
  calls.length = 0

  const instance = makeInstance(stubFetch(() => jsonResponse({ status: 200, data: { ok: true } })))

  const response = await instance.get('/user/base', {
    params: { roomID: 1, worldID: 2 },
    headers: { 'X-DMP-TOKEN': 'token-abc' },
  })

  assert.equal(calls[0].url, 'http://192.168.1.10:9999/v3/user/base?roomID=1&worldID=2')
  assert.equal(calls[0].init.method, 'GET')
  assert.equal(calls[0].init.headers['X-DMP-TOKEN'], 'token-abc')
  assert.equal(calls[0].init.body, undefined)
  assert.deepEqual(response.data, { status: 200, data: { ok: true } })
  assert.equal(response.status, 200)
})

test('POST JSON 走字符串 body + application/json', async () => {
  calls.length = 0

  const instance = makeInstance(stubFetch(() => jsonResponse({ status: 200 })))

  await instance.post('/user/login', { username: 'admin', password: 'pwd' })

  assert.equal(calls[0].init.method, 'POST')
  assert.equal(calls[0].init.body, '{"username":"admin","password":"pwd"}')
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json')
})

test('FormData 序列化为字节并覆盖 content-type（含 boundary）', async () => {
  calls.length = 0

  const form = new FormData()

  form.append('file', new Blob(['hello'], { type: 'text/plain' }), 'a.txt')
  form.append('roomID', '7')

  const instance = makeInstance(stubFetch(() => jsonResponse({ status: 200 })))

  await instance.post('/room/upload', form)

  const { init } = calls[0]

  const contentType = Object.entries(init.headers)
    .find(([key]) => key.toLowerCase() === 'content-type')?.[1] || ''

  assert.match(contentType, /^multipart\/form-data; boundary=/)
  assert.ok(init.body instanceof ArrayBuffer || ArrayBuffer.isView(init.body), 'body 应为字节')
  assert.ok(init.body.byteLength > 0)
})

test('responseType: blob 返回 Blob', async () => {
  const instance = makeInstance(stubFetch(() => new Response(new Uint8Array([1, 2, 3]), {
    status: 200,
    headers: { 'content-type': 'application/zip' },
  })))

  const response = await instance.get('/logs/download', { responseType: 'blob' })

  assert.ok(response.data instanceof Blob)
  assert.equal(response.headers['content-type'], 'application/zip')
})

test('HTTP 500 抛出 ERR_BAD_RESPONSE 并带 response', async () => {
  const instance = makeInstance(stubFetch(() => jsonResponse({ code: 500, message: 'boom' }, 500)))

  const error = await instance.get('/user/base').then(
    () => null,
    cause => cause,
  )

  assert.ok(error, '应当抛错')
  assert.equal(error.code, 'ERR_BAD_RESPONSE')
  assert.equal(error.response?.status, 500)
})

test('超时抛出 ECONNABORTED', async () => {
  const hangingFetch = (url, init) => new Promise((resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(new Error('aborted')))
  })

  const instance = makeInstance(hangingFetch, { timeout: 60 })

  const error = await instance.get('/user/base').then(
    () => null,
    cause => cause,
  )

  assert.ok(error, '应当抛错')
  assert.equal(error.code, 'ECONNABORTED')
})

test('validateStatus 拒绝时走 HTTP 错误分支', async () => {
  const instance = makeInstance(stubFetch(() => jsonResponse({ status: 404 }, 404)))

  instance.defaults.validateStatus = status => status < 400

  const error = await instance.get('/user/base').then(
    () => null,
    cause => cause,
  )

  assert.equal(error.code, 'ERR_BAD_REQUEST')
})

let failed = 0

for (const { name, run } of cases) {
  try {
    await run()
    console.log(`  ✅ ${name}`)
  } catch (error) {
    failed += 1
    console.error(`  ❌ ${name}`)
    console.error(`     ${error.message}`)
  }
}

console.log(failed === 0
  ? `\n全部通过（${cases.length} 项）`
  : `\n失败 ${failed} / ${cases.length} 项`)

process.exit(failed === 0 ? 0 : 1)
