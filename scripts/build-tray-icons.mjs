/**
 * 生成系统托盘图标的多尺寸位图。
 *
 * 为什么需要：托盘图标在 Windows 上按 16 逻辑像素绘制，系统不会为你挑尺寸 ——
 * 只给一张 32×32 的话，100% 缩放下会被实时缩到 16×16（细节糊掉），
 * 150% 需要 24×24，200% 需要 32×32。Rust 侧（src-tauri/src/lib.rs 的
 * tray_icon_image）会按主显示器缩放比挑选最接近的尺寸。
 *
 * 源图：src-tauri/icons/tray-source.png（128×128，托盘专用素材里分辨率最高的一张）
 * 输出：src-tauri/icons/tray-{16,20,24,32,40,48}.png
 *
 * 用法：node scripts/build-tray-icons.mjs
 */
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = path.join(root, 'src-tauri', 'icons', 'tray-source.png')
const outputDir = path.join(root, 'src-tauri', 'icons')

// 16 逻辑像素 × 常见缩放比（100% / 125% / 150% / 200% / 250% / 300%）
const sizes = [16, 20, 24, 32, 40, 48]

await mkdir(outputDir, { recursive: true })

for (const size of sizes) {
  const target = path.join(outputDir, `tray-${size}.png`)

  // 托盘背景可能是浅色也可能是深色，统一保留 alpha
  await sharp(source)
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
    .png({ compressionLevel: 9 })
    .toFile(target)

  console.log(`tray-${size}.png`)
}
