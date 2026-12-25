//! 饥荒管理平台桌面壳（Tauri 版）
//!
//! 目标：
//! 1. 三个窗口：entry（连接页）/ dashboard（主界面）/ tray-menu（托盘右键菜单）
//! 2. 系统托盘：左键恢复「最近使用的窗口」，右键弹出自绘的现代菜单
//! 3. 关闭窗口 = 隐藏到托盘，只有托盘「退出」才真正退出
//! 4. 提供 renderer 需要的命令：show_window / reload_window / open_external / set_theme / app_version
//!    / download_file / tray_menu_action

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use tauri::{
    ipc::Channel,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, LogicalSize, Manager, PhysicalPosition, PhysicalSize, Theme, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

const ENTRY: &str = "entry";
const DASHBOARD: &str = "dashboard";
const TRAY_MENU: &str = "tray-menu";
const WINDOWS: [&str; 2] = [ENTRY, DASHBOARD];

/// 托盘菜单窗口的尺寸（逻辑像素）。
///
/// 窗口比卡片大一圈：四周留 `TRAY_MENU_SHADOW_MARGIN` 给 CSS 投影，
/// 否则投影会被窗口边界裁掉，看起来像卡片外圈多了一层"方块阴影"。
/// 这三个常量与 src/views/tray-menu/index.vue 的 CSS（padding / 卡片尺寸）一一对应，
/// 改一边必须改另一边。
const TRAY_MENU_CARD_WIDTH: f64 = 216.0;
const TRAY_MENU_CARD_HEIGHT: f64 = 228.0;
const TRAY_MENU_SHADOW_MARGIN: f64 = 16.0;
const TRAY_MENU_WIDTH: f64 = TRAY_MENU_CARD_WIDTH + TRAY_MENU_SHADOW_MARGIN * 2.0;
const TRAY_MENU_HEIGHT: f64 = TRAY_MENU_CARD_HEIGHT + TRAY_MENU_SHADOW_MARGIN * 2.0;

/// 「关于」弹窗的窗口尺寸（逻辑像素）。
///
/// 「关于」不是原生消息框，而是把托盘窗口放大居中后展示的应用内 dialog：
/// 空间要能放下版本信息与一份可滚动查看的完整开源协议。
/// 与 src/views/tray-menu/index.vue 的 dialog 尺寸对应，改一边要同步另一边。
const TRAY_ABOUT_WIDTH: f64 = 640.0;
const TRAY_ABOUT_HEIGHT: f64 = 640.0;

/// 只有显式退出（托盘 / 菜单 / 快捷键）时才允许窗口真正关闭
static QUITTING: AtomicBool = AtomicBool::new(false);

/// 「关于」dialog 是否正在显示：显示期间窗口失焦不自动收起（它是 dialog，不是菜单）
static TRAY_ABOUT_OPEN: AtomicBool = AtomicBool::new(false);

/// 最近一次获得焦点的主窗口（entry / dashboard）。
/// 托盘「打开 / 重新载入」按它恢复，而不是永远恢复 entry。
static LAST_WINDOW: Mutex<Option<String>> = Mutex::new(None);

fn remember_window(label: &str) {
    // 托盘菜单窗口不是「主窗口」，不参与恢复
    if label == TRAY_MENU {
        return;
    }

    if let Ok(mut last) = LAST_WINDOW.lock() {
        *last = Some(label.to_string());
    }
}

/// 当前应恢复的窗口：最近获得焦点的主窗口，取不到时回退到 entry
fn last_window(app: &AppHandle) -> Option<WebviewWindow> {
    let label = LAST_WINDOW
        .lock()
        .ok()
        .and_then(|last| last.clone())
        .unwrap_or_else(|| ENTRY.to_string());

    app.get_webview_window(&label)
        .or_else(|| app.get_webview_window(ENTRY))
}

fn hide_tray_menu(app: &AppHandle) {
    TRAY_ABOUT_OPEN.store(false, Ordering::Relaxed);

    if let Some(menu) = app.get_webview_window(TRAY_MENU) {
        let _ = menu.hide();
        // 「关于」会把窗口放大并居中；收起后必须恢复成菜单尺寸，下次右键才按菜单位置定位
        let _ = menu.set_size(LogicalSize::new(TRAY_MENU_WIDTH, TRAY_MENU_HEIGHT));
        // 窗口只是 hide 没有销毁，通知页面复位 dialog 状态，下次右键回到菜单
        let _ = menu.eval("window.dispatchEvent(new Event('dmp:tray-reset'))");
    }
}

/// 恢复「最近使用的窗口」（托盘左键 / 菜单「打开」）
fn restore_last_window(app: &AppHandle) {
    hide_tray_menu(app);

    if let Some(window) = last_window(app) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn reload_last_window(app: &AppHandle) {
    hide_tray_menu(app);

    if let Some(window) = last_window(app) {
        let _ = window.eval("window.location.reload()");
    }
}

/// 托盘「关于」：把托盘窗口放大并居中，通知页面打开应用内 dialog。
///
/// 不用原生消息框：NSAlert 放不下完整协议也无法滚动，更做不出可展开的协议区块。
/// 窗口在启动时就已加载好 tray-menu 页面，这里只需要缩放、居中、显示并派发事件。
fn show_tray_about(app: &AppHandle) {
    let Some(window) = app.get_webview_window(TRAY_MENU) else {
        return;
    };

    let scale = window.scale_factor().unwrap_or(1.0);
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| app.primary_monitor().ok().flatten());

    let mut width = TRAY_ABOUT_WIDTH * scale;
    let mut height = TRAY_ABOUT_HEIGHT * scale;

    if let Some(monitor) = monitor {
        let area = monitor.work_area();
        let margin = 12.0 * scale;

        // 小屏幕上不能超出工作区，否则弹窗会有一部分跑到屏幕外
        width = width.min((area.size.width as f64 - margin * 2.0).max(1.0));
        height = height.min((area.size.height as f64 - margin * 2.0).max(1.0));

        let x = area.position.x as f64 + (area.size.width as f64 - width) / 2.0;
        let y = area.position.y as f64 + (area.size.height as f64 - height) / 2.0;

        let _ = window.set_position(PhysicalPosition::new(x.round() as i32, y.round() as i32));
    }

    let _ = window.set_size(PhysicalSize::new(width.round() as u32, height.round() as u32));
    TRAY_ABOUT_OPEN.store(true, Ordering::Relaxed);
    let _ = window.show();
    let _ = window.set_focus();
    let _ = window.eval("window.dispatchEvent(new Event('dmp:show-about'))");
}

/// 设置窗口标题（渲染层按「语言 + 版本号 + 是否有新版本」拼好再传进来）
#[tauri::command]
fn set_window_title(window: WebviewWindow, title: String) -> Result<(), String> {
    window.set_title(&title).map_err(|error| error.to_string())
}

/// 设置托盘图标的 hover 提示（同样跟随语言与版本）
#[tauri::command]
fn set_tray_tooltip(app: AppHandle, tooltip: String) -> Result<(), String> {
    if let Some(tray) = app.tray_by_id("main-tray") {
        tray.set_tooltip(Some(tooltip)).map_err(|error| error.to_string())?;
    }

    Ok(())
}

// ---------------------------------------------------------------------------
// renderer 可调用的命令
// ---------------------------------------------------------------------------

/// 只允许简单路由片段，避免把用户输入拼进 eval 的脚本里
fn validate_route(route: &str) -> Result<(), String> {
    let allowed = route
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '_' | '-'));

    if !route.starts_with('/') || !allowed {
        return Err(format!("非法路由: {route}"));
    }

    Ok(())
}

/// 切换窗口：隐藏另一个窗口，可指定落地路由并重载目标窗口（对齐 Electron 版行为）
#[tauri::command]
fn show_window(
    app: AppHandle,
    label: String,
    reload: Option<bool>,
    route: Option<String>,
) -> Result<(), String> {
    let target = app
        .get_webview_window(&label)
        .ok_or_else(|| format!("窗口 {label} 不存在"))?;

    hide_tray_menu(&app);

    for other in WINDOWS {
        if other == label.as_str() {
            continue;
        }
        if let Some(window) = app.get_webview_window(other) {
            let _ = window.hide();
        }
    }

    if let Some(route) = route {
        validate_route(&route)?;
        let _ = target.eval(&format!("window.location.hash = '#{route}';"));
    }

    if reload.unwrap_or(false) {
        // 切换连接时会变更 localStorage 中的连接信息，重载以让 Pinia 重新水合
        let _ = target.eval("window.location.reload()");
    }

    target.show().map_err(|error| error.to_string())?;
    target.set_focus().map_err(|error| error.to_string())?;

    // 记住用户真正在用的窗口，托盘「打开」按它恢复
    remember_window(&label);

    Ok(())
}

/// 重载当前窗口（工具栏「刷新」按钮）
#[tauri::command]
fn reload_window(window: WebviewWindow) -> Result<(), String> {
    window
        .eval("window.location.reload()")
        .map_err(|error| error.to_string())
}

/// 用系统默认浏览器打开链接。
///
/// 注意 **必须是 async 命令**：Tauri 的同步命令跑在主线程上，原先用
/// `Command::status()` 等待 `cmd /C start` 退出，点一次「GitHub / 文档」就会
/// 把整个窗口冻住好几秒。这里改为不等待子进程（spawn 后立刻返回）。
#[tauri::command]
async fn open_external(url: String) -> Result<(), String> {
    if !(url.starts_with("http://") || url.starts_with("https://") || url.starts_with("mailto:")) {
        return Err(format!("拒绝打开非 http(s)/mailto 链接: {url}"));
    }

    // Windows 走 rundll32 + FileProtocolHandler，直接进 ShellExecute：
    // 不经过 cmd.exe，既不会把 URL 里的 `&` 当命令分隔符，也省掉 shell 启动开销。
    #[cfg(target_os = "windows")]
    let status = std::process::Command::new("rundll32")
        .arg("url.dll,FileProtocolHandler")
        .arg(&url)
        .spawn();

    #[cfg(target_os = "macos")]
    let status = std::process::Command::new("open").arg(&url).spawn();

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let status = std::process::Command::new("xdg-open").arg(&url).spawn();

    status.map(|_| ()).map_err(|error| error.to_string())
}

/// 切换原生窗口主题（对齐 Electron 的 nativeTheme.themeSource）。
///
/// `system` 表示「跟随系统」：必须把窗口主题**清空**（`None`），这样 tao 会重新按
/// 系统偏好推导主题，wry 再把 WebView2 的 `prefers-color-scheme` 同步过去。
/// 之前这里只认 dark/light 并把 `system` 也当成 light/dark 写死，导致渲染层的
/// `matchMedia('(prefers-color-scheme: dark)')` 被自己钉住 —— 一旦切过深色，
/// 再选「跟随系统」也会永远是深色。
#[tauri::command]
fn set_theme(app: AppHandle, theme: String) -> Result<(), String> {
    let theme = match theme.as_str() {
        "dark" => Some(Theme::Dark),
        "light" => Some(Theme::Light),
        // 'system' 以及任何未知值都回到系统偏好
        _ => None,
    };

    // 托盘菜单窗口也要跟着主题走（它渲染在自己的 webview 里）
    for label in WINDOWS.into_iter().chain(std::iter::once(TRAY_MENU)) {
        if let Some(window) = app.get_webview_window(label) {
            let _ = window.set_theme(theme);
        }
    }

    Ok(())
}

/// 当前应用版本（供渲染层展示）
#[tauri::command]
fn app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

/// 把 `#RRGGBB` / `#RGB` 解析成 Windows 的 COLORREF（0x00BBGGRR）
#[cfg(target_os = "windows")]
fn parse_color_ref(value: &str) -> Option<u32> {
    let hex = value.trim().trim_start_matches('#');

    // 支持 #fff 这种三位简写（Vuetify 主题里的 light.surface 就是 '#fff'）
    let expanded = match hex.len() {
        3 => hex.chars().flat_map(|c| [c, c]).collect::<String>(),
        6 => hex.to_string(),
        _ => return None,
    };

    let red = u32::from_str_radix(&expanded[0..2], 16).ok()?;
    let green = u32::from_str_radix(&expanded[2..4], 16).ok()?;
    let blue = u32::from_str_radix(&expanded[4..6], 16).ok()?;

    Some((blue << 16) | (green << 8) | red)
}

/// 让原生标题栏与页面顶栏同色，消除「标题栏一条、页面一条」的分割感。
///
/// 依赖 Windows 11（22000+）的 DWMWA_CAPTION_COLOR；更老的系统上调用会失败，
/// 这时仍然由 `set_theme` 提供的深色/浅色标题栏兜底（不会报错给用户）。
#[tauri::command]
fn set_title_bar_colors(app: AppHandle, caption: String, text: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::ffi::c_void;

        #[link(name = "dwmapi")]
        extern "system" {
            fn DwmSetWindowAttribute(
                hwnd: *mut c_void,
                attribute: u32,
                value: *const c_void,
                size: u32,
            ) -> i32;
        }

        const DWMWA_BORDER_COLOR: u32 = 34;
        const DWMWA_CAPTION_COLOR: u32 = 35;
        const DWMWA_TEXT_COLOR: u32 = 36;

        let caption_color =
            parse_color_ref(&caption).ok_or_else(|| format!("非法标题栏颜色: {caption}"))?;
        let text_color =
            parse_color_ref(&text).ok_or_else(|| format!("非法标题栏文字颜色: {text}"))?;
        let size = std::mem::size_of::<u32>() as u32;

        for label in WINDOWS {
            let Some(window) = app.get_webview_window(label) else {
                continue;
            };
            let Ok(hwnd) = window.hwnd() else {
                continue;
            };
            let hwnd = hwnd.0 as *mut c_void;

            unsafe {
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_CAPTION_COLOR,
                    &caption_color as *const u32 as *const c_void,
                    size,
                );
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_TEXT_COLOR,
                    &text_color as *const u32 as *const c_void,
                    size,
                );
                // 边框也刷成同色，去掉标题栏下面那条浅色分隔线
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_BORDER_COLOR,
                    &caption_color as *const u32 as *const c_void,
                    size,
                );
            }
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, caption, text);
    }

    Ok(())
}

/// 读取旧 Electron 版（electron-store）的配置，供首次启动时迁移服务器列表/主题/语言。
///
/// electron-store 的文件固定落在 userData 目录（app.setName 决定了目录名），
/// 与 Tauri 的 app_config_dir 不同，因此这里按 Electron 的规则拼路径。
#[tauri::command]
fn read_legacy_store(app: AppHandle) -> Option<String> {
    let dir = app.path().config_dir().ok()?;
    let path = dir.join("饥荒管理平台").join("config.json");

    std::fs::read_to_string(path).ok()
}

/// 下载进度事件（通过 Channel 逐条推给渲染层）
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct DownloadProgress {
    received: u64,
    total: Option<u64>,
}

/// 原生下载：Rust 侧流式拉取并写盘，同时推进任务栏/程序坞进度。
///
/// 为什么不在 WebView 里做：Tauri 的 WKWebView / WebView2 都不支持
/// 「blob + <a download>」的保存流程，且大文件走 IPC 会把内存翻倍。
#[tauri::command]
async fn download_file(
    window: WebviewWindow,
    url: String,
    path: String,
    token: Option<String>,
    on_event: Channel<DownloadProgress>,
) -> Result<String, String> {
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return Err(format!("仅允许下载 http(s) 链接: {url}"));
    }

    let client = tauri_plugin_http::reqwest::Client::new();
    let mut request = client.get(&url);

    if let Some(token) = token.as_deref() {
        if !token.is_empty() {
            request = request.header("X-DMP-TOKEN", token);
        }
    }

    let response = request.send().await.map_err(|error| error.to_string())?;

    if !response.status().is_success() {
        return Err(format!("下载失败：HTTP {}", response.status()));
    }

    let total = response.content_length();
    let mut file = std::fs::File::create(&path).map_err(|error| error.to_string())?;
    let mut response = response;
    let mut received: u64 = 0;
    let mut last_percent: u64 = u64::MAX;

    while let Some(chunk) = response.chunk().await.map_err(|error| error.to_string())? {
        use std::io::Write;

        file.write_all(&chunk).map_err(|error| error.to_string())?;
        received += chunk.len() as u64;

        let percent = match total {
            Some(total) if total > 0 => (received * 100 / total).min(100),
            _ => 0,
        };

        // 进度条按整数百分比推进，避免每个数据块都跨进程通信
        if percent != last_percent {
            last_percent = percent;

            if total.unwrap_or(0) > 0 {
                let _ = window.set_progress_bar(tauri::window::ProgressBarState {
                    status: Some(tauri::window::ProgressBarStatus::Normal),
                    progress: Some(percent),
                });
            }

            let _ = on_event.send(DownloadProgress {
                received,
                total,
            });
        }
    }

    drop(file);

    // 清理进度条
    let _ = window.set_progress_bar(tauri::window::ProgressBarState {
        status: Some(tauri::window::ProgressBarStatus::None),
        progress: None,
    });

    let _ = on_event.send(DownloadProgress {
        received,
        total,
    });

    Ok(path)
}

// ---------------------------------------------------------------------------
// 菜单与托盘
// ---------------------------------------------------------------------------

fn quit_app(app: &AppHandle) {
    QUITTING.store(true, Ordering::Relaxed);
    app.exit(0);
}

fn handle_menu_event(app: &AppHandle, id: &str) {
    match id {
        "open" => restore_last_window(app),
        "reload" => reload_last_window(app),
        "about" => show_tray_about(app),
        "quit" => quit_app(app),
        _ => {}
    }
}

/// 把托盘事件里的 rect 统一换算成物理像素。
///
/// tauri::Rect 的 position / size 是 `Position` / `Size` 枚举，各平台可能给 Logical，
/// 这里按窗口缩放比换算，避免高 DPI 下菜单跑到屏幕外。
fn tray_rect_physical(rect: tauri::Rect, scale: f64) -> (f64, f64, f64) {
    let (x, y) = match rect.position {
        tauri::Position::Physical(position) => (position.x as f64, position.y as f64),
        tauri::Position::Logical(position) => (position.x * scale, position.y * scale),
    };

    let width = match rect.size {
        tauri::Size::Physical(size) => size.width as f64,
        tauri::Size::Logical(size) => size.width * scale,
    };

    (x, y, width)
}

/// 在托盘图标正上方弹出右键菜单（再次右键则收起）。
fn show_tray_menu(app: &AppHandle, rect: tauri::Rect) {
    let Some(window) = app.get_webview_window(TRAY_MENU) else {
        return;
    };

    if window.is_visible().unwrap_or(false) {
        hide_tray_menu(app);

        return;
    }

    TRAY_ABOUT_OPEN.store(false, Ordering::Relaxed);
    // 上一次打开的是「关于」时窗口被放大过，先恢复菜单尺寸再按菜单位置定位
    let _ = window.set_size(LogicalSize::new(TRAY_MENU_WIDTH, TRAY_MENU_HEIGHT));

    let scale = window.scale_factor().unwrap_or(1.0);
    let width = TRAY_MENU_WIDTH * scale;
    let height = TRAY_MENU_HEIGHT * scale;
    let margin = TRAY_MENU_SHADOW_MARGIN * scale;
    let (icon_x, icon_y, icon_width) = tray_rect_physical(rect, scale);

    // 窗口比卡片大一圈：按「卡片」的边而不是窗口的边来对齐 ——
    // 卡片右边缘与图标右边缘对齐、卡片底边离图标 6px
    let mut x = icon_x + icon_width - width + margin;
    let mut y = icon_y - height + margin - 6.0 * scale;

    if let Ok(Some(monitor)) = app.monitor_from_point(icon_x, icon_y) {
        let area = monitor.work_area();
        let left = area.position.x as f64;
        let top = area.position.y as f64;
        let right = left + area.size.width as f64;
        let bottom = top + area.size.height as f64;
        let edge = 4.0 * scale;

        x = x.clamp(left + edge, (right - width - edge).max(left + edge));
        y = y.clamp(top + edge, (bottom - height - edge).max(top + edge));
    }

    let _ = window.set_position(PhysicalPosition::new(x.round() as i32, y.round() as i32));
    let _ = window.show();
    let _ = window.set_focus();
    let _ = window.eval("window.dispatchEvent(new Event('dmp:tray-reset'))");
}

/// 托盘图标：按主显示器的缩放比挑选最接近的位图。
///
/// 托盘图标在 Windows 上按 16 逻辑像素绘制，若只提供一张 32×32 的图，100% 缩放下
/// 会被系统实时缩到 16×16（细节糊掉）；150% 缩放又需要 24×24。这里按
/// `16 × scale_factor` 选择预先生成好的尺寸，避免运行期缩放。
fn tray_icon_image(app: &AppHandle) -> tauri::Result<tauri::image::Image<'static>> {
    let scale = app
        .primary_monitor()
        .ok()
        .flatten()
        .map(|monitor| monitor.scale_factor())
        .unwrap_or(1.0);

    let target = (16.0 * scale).round().clamp(16.0, 48.0) as u32;

    let bytes: &'static [u8] = match target {
        0..=16 => include_bytes!("../icons/tray-16.png"),
        17..=20 => include_bytes!("../icons/tray-20.png"),
        21..=24 => include_bytes!("../icons/tray-24.png"),
        25..=32 => include_bytes!("../icons/tray-32.png"),
        33..=40 => include_bytes!("../icons/tray-40.png"),
        _ => include_bytes!("../icons/tray-48.png"),
    };

    tauri::image::Image::from_bytes(bytes)
}

/// 托盘菜单的动作（入口：tray-menu 窗口里的按钮）。
#[tauri::command]
fn tray_menu_action(app: AppHandle, action: String) -> Result<(), String> {
    match action.as_str() {
        "open" => restore_last_window(&app),
        "reload" => reload_last_window(&app),
        "about" => show_tray_about(&app),
        "quit" => quit_app(&app),
        "hide" => hide_tray_menu(&app),
        other => return Err(format!("未知的托盘菜单动作: {other}")),
    }

    Ok(())
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let icon = tray_icon_image(app)?;

    // 注意：这里**不挂原生菜单**。
    // 右键菜单改由自绘的 tray-menu 窗口渲染（圆角卡片 + 图标 + hover 高亮），
    // 原生菜单在 Windows 上是系统样式，做不出这种观感。
    TrayIconBuilder::with_id("main-tray")
        // 使用彩色图标（默认非模板）；macOS 若要随浅/深色自动反色，可改用 icon_templated
        .icon(icon)
        .tooltip("饥荒管理平台")
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button,
                button_state: MouseButtonState::Up,
                rect,
                ..
            } = event
            {
                let app = tray.app_handle();

                match button {
                    // 左键：恢复最近使用的窗口
                    MouseButton::Left => restore_last_window(app),
                    // 右键：弹出自绘菜单
                    MouseButton::Right => show_tray_menu(app, rect),
                    _ => {}
                }
            }
        })
        .build(app)?;

    Ok(())
}

/// macOS 需要标准的应用菜单（复制/粘贴/最小化/退出），Windows 保持无菜单栏以贴近 Electron 的 autoHideMenuBar
#[cfg(target_os = "macos")]
fn build_app_menu(app: &AppHandle) -> tauri::Result<()> {
    use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};

    let app_menu = SubmenuBuilder::new(app, "饥荒管理平台")
        .item(&PredefinedMenuItem::about(app, None, None)?)
        .separator()
        .item(&PredefinedMenuItem::hide(app, None)?)
        .item(&PredefinedMenuItem::hide_others(app, None)?)
        .separator()
        .item(&PredefinedMenuItem::quit(app, None)?)
        .build()?;

    let edit_menu = SubmenuBuilder::new(app, "编辑")
        .item(&PredefinedMenuItem::copy(app, None)?)
        .item(&PredefinedMenuItem::paste(app, None)?)
        .item(&PredefinedMenuItem::select_all(app, None)?)
        .build()?;

    let reload = MenuItemBuilder::with_id("reload", "重新载入")
        .accelerator("CmdOrCtrl+R")
        .build(app)?;

    let view_menu = SubmenuBuilder::new(app, "视图")
        .item(&reload)
        .separator()
        .item(&PredefinedMenuItem::minimize(app, None)?)
        .build()?;

    let about = MenuItemBuilder::with_id("about", "关于").build(app)?;
    let help_menu = SubmenuBuilder::new(app, "帮助").item(&about).build()?;

    let menu = MenuBuilder::new(app)
        .item(&app_menu)
        .item(&edit_menu)
        .item(&view_menu)
        .item(&help_menu)
        .build()?;

    app.set_menu(menu)?;

    Ok(())
}

// ---------------------------------------------------------------------------
// 窗口
// ---------------------------------------------------------------------------

fn create_windows(app: &tauri::App) -> tauri::Result<()> {
    // entry：登录/服务器选择窗口（先显示，避免白屏过久）
    let entry = WebviewWindowBuilder::new(app, ENTRY, WebviewUrl::App("index.html#/entry".into()))
        .title("饥荒管理平台")
        .inner_size(1090.0, 800.0)
        .min_inner_size(820.0, 600.0)
        .resizable(true)
        // 兜底：若自定义协议丢掉了 hash 片段，强制落到 entry 路由
        .initialization_script(concat!(
            "if (!window.location.hash) {",
            "  window.location.hash = '#/entry';",
            "}"
        ))
        .build()?;

    let _ = entry.center();

    // dashboard：主界面，等登录成功后再显示
    let dashboard = WebviewWindowBuilder::new(app, DASHBOARD, WebviewUrl::App("index.html#/rooms".into()))
        .title("饥荒管理平台")
        .inner_size(1600.0, 1080.0)
        .min_inner_size(1024.0, 700.0)
        .resizable(true)
        .visible(false)
        .initialization_script(concat!(
            "if (!window.location.hash) {",
            "  window.location.hash = '#/rooms';",
            "}"
        ))
        .build()?;

    let _ = dashboard.center();

    Ok(())
}

/// 托盘右键菜单窗口：无边框、透明、置顶、不进任务栏。
///
/// 启动时创建但保持隐藏，页面先加载完 —— 用户右键时可以直接 show（不会闪白）。
fn create_tray_menu_window(app: &tauri::App) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, TRAY_MENU, WebviewUrl::App("index.html#/tray-menu".into()))
        .title("")
        .inner_size(TRAY_MENU_WIDTH, TRAY_MENU_HEIGHT)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .visible(false)
        .focused(false)
        .initialization_script(concat!(
            "if (!window.location.hash) {",
            "  window.location.hash = '#/tray-menu';",
            "}"
        ))
        .build()?;

    Ok(())
}

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            show_window,
            reload_window,
            open_external,
            set_theme,
            app_version,
            set_title_bar_colors,
            set_window_title,
            set_tray_tooltip,
            download_file,
            read_legacy_store,
            tray_menu_action
        ])
        .setup(|app| {
            let handle = app.handle().clone();

            create_windows(app)?;
            create_tray_menu_window(app)?;
            build_tray(&handle)?;

            #[cfg(target_os = "macos")]
            build_app_menu(&handle)?;

            Ok(())
        })
        .on_menu_event(|app, event| handle_menu_event(app, event.id.as_ref()))
        .on_window_event(|window, event| match event {
            // 关闭窗口 = 隐藏到托盘（对齐 Electron 版行为）
            WindowEvent::CloseRequested { api, .. } => {
                if window.label() == TRAY_MENU {
                    // 托盘菜单不是真正的窗口：关闭即收起
                    api.prevent_close();
                    hide_tray_menu(window.app_handle());

                    return;
                }

                if !QUITTING.load(Ordering::Relaxed) {
                    api.prevent_close();
                    // 记住用户关掉的是哪个窗口，托盘「打开」要恢复它
                    remember_window(window.label());
                    let _ = window.hide();
                }
            }
            // 焦点即「最近使用的窗口」；托盘菜单失焦时自动收起
            WindowEvent::Focused(true) => remember_window(window.label()),
            WindowEvent::Focused(false) => {
                // 「关于」dialog 展示期间不跟随失焦收起：用户可能要切窗口查看/复制协议
                if window.label() == TRAY_MENU && !TRAY_ABOUT_OPEN.load(Ordering::Relaxed) {
                    hide_tray_menu(window.app_handle());
                }
            }
            _ => {}
        })
        .run(tauri::generate_context!())
        .expect("启动 Tauri 应用失败");
}
