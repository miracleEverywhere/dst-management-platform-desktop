/**
 * 把 `package.json` 的 `version` 同步到 `src-tauri/Cargo.toml`。
 *
 * 为什么需要：`src-tauri/tauri.conf.json` 的 `version` 写的是 `"../package.json"`，
 * 即 **`package.json` 是唯一权威源**（Tauri 2 支持把 version 指到一个 package.json 路径，
 * 解析基准是 `src-tauri/` 目录，与 `frontendDist: "../dist"` 相同）。
 *
 * 但 `Cargo.toml` 的 `version` 是 cargo 自己的字段，Tauri 不会帮你改：它只影响
 * crate 元数据 / `Cargo.lock` / Windows 的 exe 文件版本信息，留着旧值就会和安装包名不一致。
 * 所以打包前先跑本脚本（挂在 `beforeBuildCommand` 里）。
 *
 * 约束：`package.json` 的 `version` 必须是**纯 semver**（`3.2.3`）。
 * 带 `v` 前缀会被 Tauri 直接拒绝：`failed to parse config: version must be a semver string`。
 * `v` 只允许出现在 git tag 与界面文案里。
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const pkgFile = fileURLToPath(new URL('../package.json', import.meta.url))
const cargoFile = fileURLToPath(new URL('../src-tauri/Cargo.toml', import.meta.url))

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9a-z.-]+)?$/i

// [package] 段的 version 是 Cargo.toml 里第一个行首 `version = "..."`；
// 后面的 `version` 都出现在 `tauri-build = { version = ... }` 这类内联表里，不会误匹配。
const VERSION_LINE = /^version = "([^"]*)"$/m

const pkg = JSON.parse(await readFile(pkgFile, 'utf8'))
const version = String(pkg.version ?? '').trim()

if (!SEMVER.test(version)) {
  throw new Error(
    `package.json 的 version 必须是纯 semver（如 3.2.3），当前为 "${version}"；`
    + '带 v 前缀会导致 tauri build 报 "version must be a semver string"',
  )
}

const toml = await readFile(cargoFile, 'utf8')
const matched = VERSION_LINE.exec(toml)

if (!matched) {
  throw new Error('src-tauri/Cargo.toml 里找不到 [package] 段的 version 行')
}

if (matched[1] === version) {
  console.log(`[sync-version] Cargo.toml 已是 ${version}，无需改动`)
} else {
  await writeFile(cargoFile, toml.replace(VERSION_LINE, `version = "${version}"`), 'utf8')
  console.log(`[sync-version] Cargo.toml: ${matched[1]} -> ${version}（Cargo.lock 会由 cargo 自动更新）`)
}
