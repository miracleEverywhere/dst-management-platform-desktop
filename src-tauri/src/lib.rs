//! 饥荒管理平台桌面壳（Tauri 版）
//!
//! 线 B-0 目标（最小可运行原型）：
//! 1. 双窗口（entry / dashboard）：显隐切换与重载
//! 2. 系统托盘：重新载入 / 打开 / 关于 / 退出
//! 3. 关闭窗口 = 隐藏到托盘，只有托盘「退出」才真正退出
//! 4. 提供 renderer 需要的命令：show_window / reload_window / open_external / set_theme / app_version
//!
//! 尚未实现（见 AGENTS_WORK.md 的「未完成的工作」）：
//! - 原生保存对话框 + Rust 流式下载 + 任务栏/程序坞进度（线 B）
//! - 旧 Electron（electron-store）配置导入（线 B）
//! - 窗口显示后的 force-navigate 强制跳转（需 on_page_load，线 B）
//! - 托盘/程序坞的「关于」面板（当前只发事件，渲染层待接）

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{
    ipc::Channel,
    menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, Theme, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

const ENTRY: &str = "entry";
const DASHBOARD: &str = "dashboard";
const WINDOWS: [&str; 2] = [ENTRY, DASHBOARD];

/// 只有显式退出（托盘 / 菜单 / 快捷键）时才允许窗口真正关闭
static QUITTING: AtomicBool = AtomicBool::new(false);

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

    Ok(())
}

/// 重载当前窗口（工具栏「刷新」按钮）
#[tauri::command]
fn reload_window(window: WebviewWindow) -> Result<(), String> {
    window
        .eval("window.location.reload()")
        .map_err(|error| error.to_string())
}

/// 用系统默认浏览器打开链接
#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    if !(url.starts_with("http://") || url.starts_with("https://") || url.starts_with("mailto:")) {
        return Err(format!("拒绝打开非 http(s)/mailto 链接: {url}"));
    }

    #[cfg(target_os = "macos")]
    let status = std::process::Command::new("open").arg(&url).status();

    #[cfg(target_os = "windows")]
    let status = std::process::Command::new("cmd")
        .args(["/C", "start", "", &url])
        .status();

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let status = std::process::Command::new("xdg-open").arg(&url).status();

    match status {
        Ok(status) if status.success() => Ok(()),
        Ok(status) => Err(format!("打开链接失败（退出码 {:?}）", status.code())),
        Err(error) => Err(error.to_string()),
    }
}

/// 切换原生窗口主题（对齐 Electron 的 nativeTheme.themeSource）
#[tauri::command]
fn set_theme(app: AppHandle, theme: String) -> Result<(), String> {
    let dark = theme == "dark";

    for label in WINDOWS {
        if let Some(window) = app.get_webview_window(label) {
            let _ = window.set_theme(Some(if dark { Theme::Dark } else { Theme::Light }));
        }
    }

    Ok(())
}

/// 当前应用版本（供渲染层展示）
#[tauri::command]
fn app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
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

fn visible_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.webview_windows()
        .into_values()
        .find(|window| window.is_visible().unwrap_or(false))
}

fn handle_menu_event(app: &AppHandle, id: &str) {
    match id {
        "open" => {
            if let Some(window) = app.get_webview_window(ENTRY) {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }
        "reload" => {
            if let Some(window) = visible_window(app) {
                let _ = window.eval("window.location.reload()");
            }
        }
        "about" => {
            // TODO(线 B)：改为原生「关于」对话框；当前先发事件，渲染层可自行弹出提示
            let _ = app.emit("about", app.package_info().version.to_string());
        }
        "quit" => quit_app(app),
        _ => {}
    }
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let reload = MenuItemBuilder::with_id("reload", "    重新载入    ").build(app)?;
    let open = MenuItemBuilder::with_id("open", "    打开").build(app)?;
    let about = MenuItemBuilder::with_id("about", "    关于").build(app)?;
    let quit = MenuItemBuilder::with_id("quit", "    退出").build(app)?;

    let menu = MenuBuilder::new(app)
        .item(&reload)
        .item(&open)
        .item(&about)
        .separator()
        .item(&quit)
        .build()?;

    let icon = tauri::image::Image::from_bytes(include_bytes!("../icons/tray.png"))?;

    TrayIconBuilder::with_id("main-tray")
        // 使用彩色图标（默认非模板）；macOS 若要随浅/深色自动反色，可改用 icon_templated
        .icon(icon)
        .tooltip("饥荒管理平台")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| handle_menu_event(app, event.id.as_ref()))
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(window) = app.get_webview_window(ENTRY) {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        })
        .build(app)?;

    Ok(())
}

/// macOS 需要标准的应用菜单（复制/粘贴/最小化/退出），Windows 保持无菜单栏以贴近 Electron 的 autoHideMenuBar
#[cfg(target_os = "macos")]
fn build_app_menu(app: &AppHandle) -> tauri::Result<()> {
    use tauri::menu::PredefinedMenuItem;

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
            download_file,
            read_legacy_store
        ])
        .setup(|app| {
            let handle = app.handle().clone();

            create_windows(app)?;
            build_tray(&handle)?;

            #[cfg(target_os = "macos")]
            build_app_menu(&handle)?;

            Ok(())
        })
        .on_menu_event(|app, event| handle_menu_event(app, event.id.as_ref()))
        .on_window_event(|window, event| {
            // 关闭窗口 = 隐藏到托盘（对齐 Electron 版行为）
            if let WindowEvent::CloseRequested { api, .. } = event {
                if !QUITTING.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("启动 Tauri 应用失败");
}
