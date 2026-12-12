<#
.SYNOPSIS
  生成 NSIS 安装包用的品牌化位图（安装向导顶部横幅 + 侧边图）。

.DESCRIPTION
  Tauri 的 NSIS 打包支持自定义 installerIcon / headerImage / sidebarImage，
  这里用应用图标（public/icon.png）与品牌紫生成两张 BMP：

    src-tauri/icons/nsis-header.bmp    150×57   （安装/卸载向导每页顶部）
    src-tauri/icons/nsis-sidebar.bmp   164×314  （欢迎页与完成页侧边）

  NSIS 只稳定支持 24 位 BMP（无 alpha），因此统一按 Format24bppRgb 输出。

  注意：本脚本依赖 System.Drawing，只能在 Windows 上运行；生成的 BMP 已入库，
  正常打包不需要执行它，仅在需要改图时重新生成。

.EXAMPLE
  pwsh -File scripts/build-installer-assets.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'src-tauri\icons\icon.png'
$outputDir = Join-Path $root 'src-tauri\icons'

if (-not (Test-Path $source)) { throw "找不到应用图标：$source" }

# 品牌紫（与 vuetify theme.js 的 staticPrimaryColor 一致）
$brandStart = [System.Drawing.Color]::FromArgb(255, 140, 87, 255)
$brandEnd = [System.Drawing.Color]::FromArgb(255, 78, 52, 168)
$textMain = [System.Drawing.Color]::White
$textSub = [System.Drawing.Color]::FromArgb(255, 226, 216, 255)

function New-BrandBrush {
    param([System.Drawing.Rectangle]$Rect)

    return New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        $Rect, $brandStart, $brandEnd, [System.Drawing.Drawing2D.LinearGradientMode]::ForwardDiagonal
    )
}

function Get-BrandFont {
    param([single]$Size, [System.Drawing.FontStyle]$Style = [System.Drawing.FontStyle]::Regular)

    # 优先雅黑（简体中文系统自带），找不到再退到无衬线字体
    foreach ($name in @('Microsoft YaHei UI', 'Microsoft YaHei', 'Segoe UI')) {
        $font = New-Object System.Drawing.Font($name, $Size, $Style, [System.Drawing.GraphicsUnit]::Pixel)

        if ($font.Name -eq $name) { return $font }
        $font.Dispose()
    }

    return New-Object System.Drawing.Font([System.Drawing.FontFamily]::GenericSansSerif, $Size, $Style, [System.Drawing.GraphicsUnit]::Pixel)
}

function New-Canvas {
    param([int]$Width, [int]$Height, [string]$Path)

    $bitmap = New-Object System.Drawing.Bitmap($Width, $Height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)

    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

    $rect = New-Object System.Drawing.Rectangle(0, 0, $Width, $Height)
    $brush = New-BrandBrush -Rect $rect

    $graphics.FillRectangle($brush, $rect)
    $brush.Dispose()

    return @{ Bitmap = $bitmap; Graphics = $graphics; Path = $Path }
}

$logo = [System.Drawing.Image]::FromFile($source)

# --- 顶部横幅 150×57 -------------------------------------------------------
$header = New-Canvas -Width 150 -Height 57 -Path (Join-Path $outputDir 'nsis-header.bmp')
$g = $header.Graphics

$g.DrawImage($logo, (New-Object System.Drawing.Rectangle(8, 9, 40, 40)))

$fontTitle = Get-BrandFont -Size 15 -Style ([System.Drawing.FontStyle]::Bold)
$fontSub = Get-BrandFont -Size 10
$titleBrush = New-Object System.Drawing.SolidBrush($textMain)
$subBrush = New-Object System.Drawing.SolidBrush($textSub)

$g.DrawString('饥荒管理平台', $fontTitle, $titleBrush, 54, 12)
$g.DrawString('DMP Desktop', $fontSub, $subBrush, 55, 32)

$header.Bitmap.Save($header.Path, [System.Drawing.Imaging.ImageFormat]::Bmp)

# --- 侧边图 164×314 -------------------------------------------------------
$sidebar = New-Canvas -Width 164 -Height 314 -Path (Join-Path $outputDir 'nsis-sidebar.bmp')
$g2 = $sidebar.Graphics

$g2.DrawImage($logo, (New-Object System.Drawing.Rectangle(34, 46, 96, 96)))

$fontSideTitle = Get-BrandFont -Size 17 -Style ([System.Drawing.FontStyle]::Bold)
$fontSideSub = Get-BrandFont -Size 11

$format = New-Object System.Drawing.StringFormat
$format.Alignment = [System.Drawing.StringAlignment]::Center

$g2.DrawString('饥荒管理平台', $fontSideTitle, $titleBrush, (New-Object System.Drawing.RectangleF(0, 168, 164, 28)), $format)
$g2.DrawString('远程管理饥荒联机版服务器', $fontSideSub, $subBrush, (New-Object System.Drawing.RectangleF(0, 198, 164, 20)), $format)
$g2.DrawString('Don''t Starve Together', $fontSideSub, $subBrush, (New-Object System.Drawing.RectangleF(0, 220, 164, 20)), $format)

$sidebar.Bitmap.Save($sidebar.Path, [System.Drawing.Imaging.ImageFormat]::Bmp)

# --- 收尾 ----------------------------------------------------------------
foreach ($resource in @($header, $sidebar)) {
    $resource.Graphics.Dispose()
    $resource.Bitmap.Dispose()
}
$logo.Dispose()
foreach ($font in @($fontTitle, $fontSub, $fontSideTitle, $fontSideSub)) { $font.Dispose() }
foreach ($brush in @($titleBrush, $subBrush)) { $brush.Dispose() }
$format.Dispose()

Get-ChildItem $outputDir -Filter 'nsis-*.bmp' | ForEach-Object {
    Write-Output ("{0}  {1} bytes" -f $_.Name, $_.Length)
}
