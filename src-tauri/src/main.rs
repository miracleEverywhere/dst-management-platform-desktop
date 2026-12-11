// 发布构建时不弹出控制台窗口（Windows）
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    dmp_desktop_lib::run()
}
