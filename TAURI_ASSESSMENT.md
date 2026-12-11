# 迁移 Tauri 可行性评估

> 评估对象：`dst-management-platform-desktop`（当前 Electron 42 桌面端，版本 v3.2.1）
> 参考基线：`dst-management-platform-web`（已切 SSE、含诊断/云同步/动态菜单）、`dst-management-platform-api`（Go + Gin，v3.2.4，无 CORS 中间件）
> 评估日期：2026-12-11
> 结论：**技术可行，但"换壳"不是主要成本；主要成本在网络栈（CORS/SSE）和与 web 端的功能对齐欠账。**

---

## 1. 一句话结论

| 问题 | 判断 |
|---|---|
| 渲染层要改多少？ | 极少。12 个文件依赖 Electron，且全部收敛在 `src/utils/electronApi.js` 这一层 |
| 桌面壳要重写多少？ | `electron/main.js` 415 行 + `preload.js` 54 行 → 约 500~700 行 Rust，属于可控规模 |
| 真正的硬点 | **项目靠 `webSecurity: false` 绕过 CORS**，而 API（Gin）没有任何 CORS 头。Tauri 三平台没有"关掉同源策略"的开关 → 必须把 HTTP 走 Rust |
| 第二硬点 | SSE（web 已改 fetch+ReadableStream）需要走 `tauri-plugin-http` 的流式 fetch；好在这条路已经有人趟平，web 端代码几乎可直接复用 |
| 最大风险不在 Tauri | **桌面端已落后 web 好几个版本**，换框架不会解决落后问题，只会多一条维护轴 |
| 工作量 | Tauri 迁移本身约 8~15 人日；与 web 对齐约 10~20 人日；回归测试 3~5 天。单人合计约 4~7 周 |

---

## 2. 现状盘点（先搞清楚改造面）

### 2.1 规模

| 指标 | 数值 |
|---|---|
| 源码文件 | 140 个（86 个 `.vue`） |
| 代码行数 | 38,391 行 |
| Electron 主进程 | `electron/main.js` 415 行 |
| preload | `electron/preload.js` 54 行 |
| 直接依赖 Electron 的渲染层文件 | 12 个 |
| API 模块 | 8 个模块 / 82 个端点引用 |

### 2.2 Electron 依赖面（**这是最好的消息**）

渲染层是**纯 Web**，没有 `nodeIntegration`，没有 `require()`，没有 Node 内置模块：

```js
// electron/main.js:92-97
webPreferences: {
  webSecurity: false,        // ← 关键，见 3.1 节
  contextIsolation: true,
  nodeIntegration: false,
  preload: join(__dirname, 'preload.js'),
}
```

所有原生能力都收敛在两层薄封装：

- `electron/preload.js`（54 行）→ `window.electronAPI`（12 个方法）
- `src/utils/electronApi.js`（46 行）→ `ElectronApi` 静态门面（store / window / download / browser）

调用方只有这些（**逐个替换即可**）：

| 文件 | 用途 |
|---|---|
| `src/plugins/router/index.js:10` | `onNavigate` → `router.push` |
| `src/utils/axios.js:73` | 420 过期 → 切回 entry 窗口 |
| `src/views/entry/index.vue:50` | 读取已保存服务器列表 `dmps` |
| `src/views/entry/components/dmp.vue` | 增删改 `dmps`、登录后打开 dashboard |
| `src/layouts/components/HeaderMain.vue:202` | 读取 `dmps` 恢复选中房间 |
| `src/layouts/components/LangSelect.vue:68` | 语言写入 store |
| `src/layouts/components/Refresh.vue` | 重载窗口 |
| `src/layouts/components/GotoEntry.vue` | 切回 entry 窗口 |
| `src/layouts/components/Document.vue` / `Github.vue` | 打开外部链接 |
| `src/@core/components/ThemeSwitcher.vue` | 主题写入 store + `nativeTheme` |
| `src/utils/electronApi.js` | 门面本体 |

### 2.3 主进程能力清单（迁移映射）

| # | Electron 能力 | 位置 | Tauri 对应方案 | 难度 |
|---|---|---|---|---|
| 1 | 双窗口（entry / dashboard）+ 显隐切换 + reload | `main.js:82-191, 288-306` | 核心 API：`WebviewWindowBuilder` + `hide/show` + `eval("location.reload()")`；`WebviewUrl::App("index.html#/entry")` | 低 |
| 2 | 关闭拦截 → 最小化到托盘 | `main.js:114-120, 176-182` | `on_window_event` + `CloseRequested.api.prevent_close()` + `window.hide()` | 低 |
| 3 | 系统托盘（3 项菜单 + 点击唤醒） | `main.js:209-261` | 核心 API：`TrayIconBuilder` + `Menu` | 低 |
| 4 | 应用菜单（文件/编辑/视图/帮助） | `main.js:20-80` | 核心 API：`Menu::with_items`（注意 Windows 无 `autoHideMenuBar` 等价物） | 低 |
| 5 | `electron-store`（同步读写） | `main.js:8-12, 317-331` | `tauri-plugin-store` 是**异步**的 → 建议直接用 `localStorage`（见 4.4） | 低 |
| 6 | 下载文件 + 任务栏进度 | `main.js:341-394` | Rust `reqwest` 流式写盘 + `Channel` 回传进度 + `window.set_progress_bar()` | 中 |
| 7 | 保存对话框 | `main.js:396-404` | `tauri-plugin-dialog` (`save()`) | 低 |
| 8 | 打开外部浏览器 | `main.js:412-414` | `tauri-plugin-opener` | 低 |
| 9 | `nativeTheme` 主题 | `main.js:280-286, 406-410` | 窗口级 `set_theme` / `with_theme`；无全局 `themeSource` 等价物 | 低 |
| 10 | `force-navigate` IPC | `main.js:172, preload:20-22` | `app.emit` / `window.emit` + `listen` | 低 |
| 11 | DevTools | `main.js:333-335` | 仅 debug 构建可用（release 需 `devtools` feature） | 低 |
| 12 | `read-file`（**实际未被调用**） | `main.js:308-315` | 可直接删除 | 无 |

> 结论：桌面壳部分**没有不可替代的能力**，Tauri 官方 API + 4 个插件（http/dialog/fs/store/opener）即可全覆盖。

---

## 3. 三个真正的技术风险

### 3.1 【高风险 · 必解】CORS：项目当前依赖 `webSecurity: false`

事实链：

1. 桌面端所有请求的 baseURL 是运行时拼接的用户服务器地址：
   ```js
   // src/utils/axios.js:25
   config.baseURL = `${globalStore.entry.protocol || 'http'}://${globalStore.entry.ip}:${globalStore.entry.port}/${ApiVersion}`
   ```
2. 生产环境页面来源是 `file://`（`main.js:107`），请求跨源 → 浏览器同源策略必然拦截。
3. Electron 用 `webSecurity: false` 把策略整体关掉，所以现在能用。
4. 后端（Gin）**没有任何 CORS 处理**：
   - `grep -rn "Access-Control" --include="*.go"` → 无结果
   - `cmd/dmp/run.go:115` 用的是 `gin.New()`，中间件只有 Logger / Recovery / CacheControl / Gzip / TokenCheck
   - `middleware.TokenCheck()` 从 `X-DMP-TOKEN` **请求头**取 token（`middleware/middleware.go:23-30`），这个自定义头会触发 **OPTIONS 预检**，而 Gin 没注册 OPTIONS 路由 → 预检直接 404
5. Tauri **没有跨平台的"关闭同源策略"开关**：`additionalBrowserArgs`（含 `--disable-web-security`）**仅 Windows/WebView2 有效**；macOS（WKWebView）和 Linux（WebKitGTK）没有对应能力。

**可选解法对比：**

| 方案 | 做法 | 评价 |
|---|---|---|
| **A. HTTP 走 Rust（推荐）** | `tauri-plugin-http` 的 `fetch` 从 Rust 发请求，彻底无 CORS；把全局 `fetch` 替换掉，axios 用 fetch adapter（或用 `axios-tauri-http-adapter`） | 一次改造，全平台可用；连自签名 https 也能救（`danger: { acceptInvalidCerts: true }`） |
| B. 给 API 加 CORS 中间件 | `gin-contrib/cors` + 处理 OPTIONS + `ExposeHeaders: X-DMP-New-Token` | 老版本服务端不会升级 → 桌面端连不上旧服务器；**只能作为 A 的补充** |
| C. Windows 专属 `--disable-web-security` | 只改 WebView2 参数 | 放弃 mac/linux，不可接受 |
| D. 本地反向代理 | Rust 起 127.0.0.1 代理，baseURL 指向它 | 能保住 axios 全部逻辑（改动最小），但多一层本地端口、要防本地滥用；属于 A 的变体，复杂度更高 |

**方案 A 的落地成本**：`tauri.conf.json` 配 `plugins.http.scope = ["http://**", "https://**"]`（局域网任意 IP:端口，只能放宽到全集），然后：

- `src/utils/axios.js` 换 adapter（~30 行）
- `src/plugins/store/global.js:69` 直连 GitHub 的裸 `fetch`（1 处）
- SSE 复用 web 端 `src/utils/sse.js`，只把 `fetch` 换成插件的 `fetch`（**web 端那套代码本来就是 fetch 实现，几乎零改动**）

> 参考：[tauri-plugin-http](https://v2.tauri.app/plugin/http-client/)（scope 用 glob 匹配 URL）、[http 2.4.0 起支持流式响应体](https://tauri.app/release/http/v2.4.0/)、[danger 选项（自签名证书）PR](https://github.com/tauri-apps/plugins-workspace/pull/2204)。

### 3.2 【中风险】SSE 与实时流

web 端已是 fetch + `ReadableStream` 手写 SSE（`dst-management-platform-web/src/utils/sse.js`，290 行，含断线重连 / `Last-Event-ID` 续传 / 420 处理），端点：

- `/v3/logs/content/stream`（日志实时）
- `/v3/platform/game/install/stream`（安装/更新输出）
- `/v3/platform/update/stream`（平台自更新）
- `/v3/diagnosis/*`（诊断）

Tauri 侧结论：

- `tauri-plugin-http` 自 **2.4.0** 起 `Response.body` 是 `ReadableStream`，`getReader()` 可用 → web 端 `sse.js` 可直接复用。
- 需实测：`TextDecoder(stream: true)` 跨 chunk、15s 心跳 `: ping`、gzip 不缓冲（API 已针对性关闭 SSE 的 gzip，见 `cmd/dmp/run.go:141,148`）。
- 若实测不顺，退路是 Rust 侧用 `Channel<T>` 实现 SSE 读取，JS 只消费事件流（工作量 +2~3 天，但完全可控）。

**顺带一个现状 bug**：桌面端 `src/views/install/index.vue:704-714` 仍在用 `new WebSocket(ws://${window.location.host}/...)`，而 API 早已删除 websocket（`go.mod` 无 `gorilla/websocket`，`grep webssh` 无结果）。这个页面在 Electron 里也已经坏了（`file://` 下 `location.host` 为空）。**对齐 web 时必须改成 SSE。**

### 3.3 【中风险】大文件上传走 IPC 的性能

- 上传入口：`src/views/upload/index.vue:220-224`，`FormData` + `<v-file-upload>`（mod 压缩包，可能几十 MB）。
- 走 `plugin-http` 的 `fetch` 时，请求体要从 JS 序列化过 IPC → 内存翻倍 + 明显延迟。
- 更优做法：改用 `tauri-plugin-dialog` 原生文件选择拿**文件路径**，Rust 侧流式读文件直接发（零 IPC 拷贝）。代价是上传 UI 从 `<v-file-upload>` 换成"选择文件"按钮（1 个页面的改造）。

下载同理：`http.download` 目前是 blob + `<a download>`（`src/utils/axios.js:111-158`），WKWebView 下不可靠，建议统一改成"Rust 流式下载 → 写盘 → 进度回传"，顺带把任务栏进度条恢复（Electron 版本有 `setProgressBar`，Tauri 用 `set_progress_bar`）。

---

## 4. 其他需要留意的差异

### 4.1 平台 WebView 差异

| 平台 | WebView | 风险 |
|---|---|---|
| Windows 10/11 | WebView2（Chromium） | 基本无风险；老 Win10 需装 WebView2 运行时（安装器会处理，但离线机器要注意） |
| macOS | WKWebView | 渲染/字体基本 OK；`<a download>`、部分输入法行为需实测 |
| Linux | WebKitGTK 4.1 | **最不确定**：要求 Ubuntu 22.04+/Debian 12+ 基线，glibc 兼容性要求用最老基线构建；中文输入法（fcitx/ibus）、canvas 性能（ECharts 6）、xterm 渲染都需回归 |

> 参考：[Webview Versions](https://v2.tauri.app/reference/webview-versions/)、[AppImage 指南](https://tauri.app/distribute/appimage/)（需 WebKitGTK 4.1，建议 Ubuntu 22.04 基线或 Docker 构建）。

### 4.2 自签名 HTTPS 服务器

API 支持 `-cert/-key` 参数起 HTTPS（`cmd/dmp/run.go:202-204`），用户完全可能用自签证书。Electron 侧目前也没忽略证书错误（会直接失败）。Tauri + plugin-http 反而**更好**：`danger: { acceptInvalidCerts: true }` 可以做成"连接设置里勾选忽略证书错误"。

### 4.3 中文 `productName` / 打包标识

现 `package.json` 的 `appId: "Miracle"` 不是合法反向域名。Tauri 的 `identifier` 必须 ASCII 反向域名（如 `top.miraclesses.dmp`），`productName` 是中文（"饥荒管理平台"）需要验证 Windows NSIS / macOS .app / deb 包名是否正常（deb 包名通常要 ASCII）。这是**配置层面**的小坑，不是阻塞项。

### 4.4 旧数据迁移（容易被忽略）

| 数据 | 现在存哪 | 迁移方案 |
|---|---|---|
| 服务器列表 `dmps` | `electron-store` → `userData/config.json` | Rust 启动时读旧文件，写入新存储（一次性导入，~40 行） |
| 主题/语言 | `electron-store` + localStorage | 同上 |
| 登录态、房间选择、用户信息 | Pinia → localStorage（`dmp-` 前缀） | Electron 的 localStorage 位于 Chromium profile，**无法可靠迁移** → 让用户重新登录即可（可接受） |

顺带一个**降低改造量的小技巧**：`ElectronApi.store` 是同步 API（`sendSync`），被 6~8 处直接同步调用。迁 Tauri 时**别**用异步的 `tauri-plugin-store`（会导致这些地方全部要改成 `await`），直接用 `localStorage` 实现同签名封装即可，**零调用点改动**。

### 4.5 开发体验

- `pnpm dev` 现在是 Vite + `vite-plugin-electron`；迁 Tauri 后改成 `beforeDevCommand: pnpm dev` + `devUrl: http://localhost:5174`，同时删掉 `vite-plugin-electron` 与 `electron`/`electron-builder` 依赖。
- 开发时页面来源变成 `http://localhost:5174`，同样是跨源 → 依然必须走 plugin-http，**不存在"开发能跑、打包坏了"的假象**（这是好事）。
- CI：现 workflow 是 3 平台跑 `npm run electron:build`；Tauri 需要每平台装 Rust 工具链 + Linux 装 `libwebkit2gtk-4.1-dev` 等（GitHub Actions 改动 1 小时级）。

---

## 5. 更重要的发现：桌面端已经落后 web 好几个版本

这部分**和 Tauri 无关，但决定了项目价值**，也是你提到的"很久没更新"。

| 维度 | 桌面端 v3.2.1 | web 端（当前） | 影响 |
|---|---|---|---|
| API 端点引用 | 82 | 117（多 35 个） | 缺诊断 `/diagnosis*`、云同步 `/cloud/*`、大厅 `/tools/lobby/*`、平台更新 `/platform/update*`、安装状态 `/platform/game/install/state`、`/menu`、`/profile` |
| 日志实时 | `setInterval` 轮询 `/logs/content`（`singleLog.vue:120`） | `/logs/content/stream` SSE | 桌面端延迟高、请求多 |
| 安装/更新 | WebSocket（**已失效**） | SSE | 功能不可用 |
| 路由 | 静态路由表（`src/plugins/router/routes.js`） | **由服务端菜单动态注册**（`createDynamicRouter`） | 新增页面必须发桌面版；web 端热更新即可 |
| 备份下载 | `link.href = "/v3/tools/backup/download?..."`（`backup.vue:284`） | — | 在 `file://` 下解析为 `file:///v3/...`，**疑似已失效，需实测确认** |

**这直接影响迁移决策**：换 Tauri 不解决"落后"，只是把"落后"从 1 个渲染层复制到 1 个渲染层 + 1 个 Rust 壳。

---

## 6. 方案对比与建议

### 6.1 三个可选路线

| 方案 | 内容 | 工作量 | 风险 | 适用前提 |
|---|---|---|---|---|
| **A. 先对齐、后换壳（推荐）** | 第一步：桌面端对齐 web（SSE、诊断、动态路由、失效功能修复）+ 把 Electron 依赖收敛到单点门面、网络层做成可插拔 adapter；第二步：再替换 Tauri 壳 | 先 10~20 人日，再 8~15 人日 | 低，可随时止损（第一步的成果 Electron 版同样受益） | 你更在意长期可维护性 |
| **B. 一步到位** | 对齐 + Tauri 一起做，双线并行 | 18~35 人日 | 中高（两个变量同时动，出问题难定位） | 你有整块时间 + 愿意啃 Rust |
| **C. 只做壳（不推荐）** | 换成 Tauri 但现在先不管 web 对齐 | 8~15 人日 | 中（功能差距不变；且 3.3 的失效功能还得单独修） | 唯一动机是"安装包太大/内存太高" |

> **已确认采用方案 B（见第 8、9 节）**，本节对比保留作为决策依据。

### 6.2 有没有"换个思路"的选项

还有一个不常见的选项：**让 dashboard 窗口直接加载 DMP 服务器自带的 web UI**（API 已经 `static.ServeEmbed("dist", embedFS.Dist)` 内嵌前端，永远和 API 同版本，天然同源、无 CORS、永远不落后）。代价：

- Tauri 对**远程页面**的 IPC 访问需要能力声明绑定具体域名，用户服务器 IP 是运行时任意值 → 基本给不了原生能力（下载、托盘联动都要放弃）；
- 需要保留本地 entry 窗口做多服务器管理，等于"半壳"；
- 体验上会退化成浏览器套壳（失去本地离线、主题、保存的服务器列表等）。

→ **仅作为"低成本不落后"的备选告知，不建议作为主方案**。

### 6.3 候选串行路线（已被 9.1 的并行方案取代，保留备查）

1. **第 0 步（1 天）**：把 `src/utils/electronApi.js` 改造成 `desktopApi` 门面 + 接口契约（`src/platform/desktop/electron.js` / `tauri.js` 两实现），网络层抽出 adapter 接口。**这步在 Electron 上做，无风险。**
2. **第 1 步（10~20 天）**：对齐 web —— 引入 SSE 客户端、日志/安装/更新/诊断改流式、动态菜单路由、补齐缺失页面、修掉备份下载与安装页。**此时 Electron 版已恢复维护能力。**
3. **第 2 步（8~15 天）**：`src-tauri/` 起壳，实现第 2.3 节的 12 项能力，网络走 plugin-http，跑 Windows + macOS 回归。
4. **第 3 步**：打包/签名/CI 切换，灰度发一版，保留 Electron 分支一个版本周期。

---

## 7. 判定阈值：什么情况下"值得"迁 Tauri

Tauri 的净收益主要三块：

| 收益 | 量级（估算） | 对这个项目有意义吗 |
|---|---|---|
| 安装包体积 | Electron NSIS 约 70~110 MB → **Tauri DMG 实测 9.3 MB**（release 二进制 13 MB） | 有（GitHub Releases 下载、更新流量） |
| 内存占用 | 双窗口 + ECharts 场景约 250~400 MB → 约 100~200 MB（估算） | 一般（管理工具不常驻高负载） |
| 安全性 | capabilities/scope 显式授权、无 Node 集成 | 有（但 Electron 侧已经 `nodeIntegration: false`，收益有限） |

**净成本**：Rust 工具链 + 双栈维护 + WebKit 三平台回归 + 后续每个 Tauri 大版本升级。

> 判断建议：**若痛点主要是"跟不上 web"，先做第 1 步，别急着换壳**；**若痛点确实是包体和内存（用户抱怨下载慢/占内存），那 Tauri 值得做，且第 0 步是必要前置。**

---

## 8. 已确认的决策（2026-12-11）

| 决策项 | 结论 | 对方案的影响 |
|---|---|---|
| 迁移动机 | **安装包体积 / 更新流量** + **内存占用 / 启动速度** | 属于 Tauri 的真实收益区，迁移成立（不是"为换而换"） |
| 目标平台 | **Windows + macOS** | **Linux 相关风险（4.1 节）从 P0 降为不适用**；CI 矩阵从 3 个 runner 减到 2 个；macOS（WKWebView）仍需回归下载/输入法/渲染 |
| 上传下载交互 | **可以接受改成原生文件选择器** | 上传/下载走 Rust 流式读写，规避 IPC 字节拷贝（3.3 节方案可采纳，且是最终形态） |
| Rust 维护者 | **你自己学 / 自己写** | 需要一块"学习 + 地基"的安全垫 → 增加线 B-0 前置原型（见 9.1），否则并行时容易返工 |
| 推进路线 | **一步到位，对齐 + Tauri 双线并行** | 必须在并行前先做**线 0 契约冻结**，否则两条线会同时改 `axios.js` / `router/index.js` 而互相踩踏 |
| 版本号与发布 | **v3.2.3，Windows 与 macOS 同时发** | `tauri.conf.json` 的 `version` 必须是无 `v` 前缀的 `3.2.3`；发布时需同步 `package.json`（当前 `v3.2.1`）与 `src/config/index.js` 的 `Version` |
| 代码签名 | **两平台都不签名，沿用现状** | 打包配置不需要证书；发布说明继续提示 macOS 右键打开、Windows 忽略 SmartScreen |
| 产品形态 | **保留 entry 多服务器形态** | 线 A 需做「服务端菜单 → 动态路由」，但不改为加载服务端 web UI |

---

## 9. 据此调整后的执行方案

### 9.1 并行结构（线 0 与线 B-0 为串行前置）

| 线 | 写入范围 | 内容 | 工期 |
|---|---|---|---|
| **线 0 · 契约冻结（前置）** | `src/utils/desktopApi.js`(新)、`src/utils/axios.js`、`src/plugins/router/index.js` | 定型桌面能力门面契约 + 网络 adapter 注入点 + 主↔渲染事件契约。完成后这三处**冻结**，两条线都不得再改 | 1~2 天 |
| **线 B-0 · 最小可运行壳（前置）** | `src-tauri/`(新) | 两窗口 + 托盘 + 一次登录 GET + 切换窗口 + 关闭到托盘。既是 Rust 学习靶子，也是后续地基 | 2~3 天 |
| **线 A · 对齐 web** | `src/views/**`、`src/api/**`、`src/languages/**`、`src/plugins/router/routes.js` | 引入 SSE（复用 web `sse.js`）、日志/安装/更新/诊断改流式、动态菜单路由、补齐缺失页面、修失效功能（安装页 WS、备份下载） | 10~20 天 |
| **线 B · Tauri 壳** | `src-tauri/**`、`src/platform/**`、`electron/**`(删除)、`vite.config.js`、`.github/workflows/**` | 2.3 节 12 项能力、plugin-http 网络、原生上传下载 + 任务栏进度、双平台打包与 CI | 8~15 天 |

**工期**：串行前置 3~5 天 + 并行 3~5 周 → 单人合计 **约 4~6 周**（含 windows/macOS 双平台回归）。

### 9.2 里程碑与验收标准

| 里程碑 | 验收标准 |
|---|---|
| M0 契约冻结 | `desktopApi` 接口清单定稿；Electron 实现不变；`axios` 可切换 adapter；lint 通过 |
| M1 壳原型跑通 | Windows 上 `pnpm tauri dev` 能登录取到真实数据、切窗口、托盘可用、关窗不退出 |
| M2 功能对齐 | 桌面端能连 **v3.2.4 API**：日志实时（SSE）、安装/更新输出、诊断、动态菜单、备份下载全部可用 |
| M3 双平台发布 | NSIS + DMG 产物可安装；体积/内存对比数据实测；macOS 下载与中文输入法回归通过 |

### 9.3 必须守住的三条控制点

1. **交集文件只在 M0 改一次**：`axios.js`、`router/index.js` 是两条线唯一的交叠点，冻结后并行才安全。
2. **线 B-0 不可省**：Rust 自学 + 一步到位的组合下，先有跑通的壳再铺开，能把"地基返工"这类最贵的错误挡在前面。
3. **保留 Electron 分支到 M3 之后**：Tauri 版功能对齐前不删 `electron/`，保留一个版本的灰度回退能力。

---

## 10. 执行记录（线 0 + 线 B-0）

已确认开工，线 0 与线 B-0 已完成代码落地。详细文件清单与验证结果见 `AGENTS_WORK.md`。

### 10.1 线 0：契约冻结（已完成）

| 新增/修改 | 文件 | 作用 |
|---|---|---|
| 新增 | `src/platform/contract.js` | 契约定义（JSDoc typedef + 方法清单），冻结件 |
| 新增 | `src/platform/detect.js` | 运行时识别 electron / tauri / web |
| 新增 | `src/platform/index.js` | 唯一门面 `getDesktop()`，开发态校验契约完整性 |
| 新增 | `src/platform/desktop/store.js` | 同步键值存储（Electron→IPC，Tauri/Web→localStorage），缺失键返回 `''` |
| 新增 | `src/platform/desktop/electron.js` | Electron 实现（转发 electronAPI） |
| 新增 | `src/platform/desktop/tauri.js` | Tauri 实现（invoke/listen + plugin-http） |
| 新增 | `src/platform/desktop/web.js` | 纯浏览器降级实现（hash 路由模拟双窗口） |
| 新增 | `src/platform/net/tauri.js` | axios adapter：请求交给 Rust 发出，绕过 CORS |
| 改写 | `src/utils/electronApi.js` | 变成门面 shim，**12 处调用点零改动** |
| 修改 | `src/utils/axios.js` | 注入桌面 adapter（Electron 下为 null，保持不变） |
| 修改 | `src/plugins/router/index.js` | 事件契约改为 `getDesktop().events.onNavigate` |

### 10.2 线 B-0：最小可运行壳（已完成代码，待实机验证）

| 文件 | 内容 |
|---|---|
| `src-tauri/Cargo.toml` | tauri 2 + tray-icon/image-png + tauri-plugin-http |
| `src-tauri/src/lib.rs` | 双窗口（含 hash 兜底）、托盘（重载/打开/关于/退出）、关闭到托盘、5 个命令、macOS 应用菜单 |
| `src-tauri/src/main.rs` / `build.rs` | 标准入口与构建脚本 |
| `src-tauri/tauri.conf.json` | productName 中文、identifier `top.miraclesses.dmp.desktop`、version `3.2.3`、NSIS(currentUser)/DMG |
| `src-tauri/capabilities/default.json` | core/window/event 权限 + `http:default` 放宽到 `http://**`、`https://**` |
| `src-tauri/icons/*` | 从 `public/` 生成的 32/128/256 png + icns + ico + tray |
| `vite.config.js` | 改为 `mode` 感知：`tauri` 模式下不注入 Electron 插件 |
| `package.json` | 新增 `dev:tauri` / `build:tauri` / `tauri:dev` / `tauri:build(:win|:mac)` 与 3 个 Tauri 依赖 |
| `.gitignore` | 忽略 `/src-tauri/target/`、`/src-tauri/gen/schemas/` |

### 10.3 开工期间我自行决定的项（需你复核）

1. **HTTP scope 放宽到任意主机**（`http://**`、`https://**`）：因为服务器地址是运行期用户输入，无法收窄。风险：渲染层若被注入恶意脚本，可任意发起请求。
2. **未开启 `dangerous-settings`（自签名证书忽略）**：当前与 Electron 行为一致（自签证书直接失败）；建议在线 B 做成「连接设置里可选忽略证书错误」。
3. **Windows 不设置应用菜单栏**（只保留托盘菜单）：Tauri 没有 `autoHideMenuBar` 等价物，有菜单栏会常驻，比 Electron 现状更占地方。
4. **NSIS `installMode: currentUser`**：Electron 版是 perMachine（需管理员）。改为当前用户可免 UAC，若你希望沿用 perMachine 我改回来。
5. **托盘「关于」先发 `about` 事件**：等渲染层接一个提示框；若希望原生对话框需引入 `tauri-plugin-dialog`。
6. **identifier 定为 `top.miraclesses.dmp.desktop`**：一旦发布再改会导致 WebView 数据目录变化（丢 localStorage），需尽早定稿。

### 10.4 验证结果

| 验证项 | 结果 |
|---|---|
| 新/改 JS 语法（`node --check`，12 个文件） | ✅ 全部通过 |
| `eslint src/platform …` | ✅ 0 error 0 warning |
| `pnpm build`（Electron 版前端） | ✅ 通过，行为未变 |
| `pnpm build:tauri`（Tauri 版前端） | ✅ 通过；Tauri 依赖被拆成独立懒加载 chunk（`dist-js-*.js`），Electron 版永不加载 |
| `cargo check`（tauri 2.13.0 / plugin-http 2.10.0 / rustc 1.100.1） | ✅ 通过，0 warning |
| `cargo build` + 启动冒烟测试 | ✅ 二进制正常运行、无 panic；观察到 2 个 WKWebView 进程（两个窗口均创建并加载）、WebView 与 Vite 建连（页面真加载） |
| 交互流程：登录 / 切窗口 / 托盘菜单 / 关闭到托盘 | ❌ 未验证（需 GUI 手动操作），**下一步第一件事** |

### 10.5 第二轮：线 A（SSE 对齐）+ 线 B（原生下载/迁移/CI）

在第一轮壳原型之后继续完成：

| 项 | 内容 | 验证 |
|---|---|---|
| SSE 基础设施 | `src/utils/sse.js`（fetch+ReadableStream，走 `getDesktop().net.fetch`），`src/utils/logStream.js` | 构建通过 |
| 安装/更新页 | **WebSocket → SSE**（原 WS 端点已随后端下线，功能此前完全不可用），按 `chunk`/`done` 事件渲染，支持偏移续传与手动重连 | 构建通过，待实机 |
| 日志页 | 2 秒轮询 → SSE 长连接（尾部快照 + 增量 + 行数裁剪） | 构建通过，待实机 |
| 下载 | Tauri：原生保存对话框 + Rust 流式写盘 + 任务栏进度；顺带修好备份下载（原相对 URL 在 `file://` 下失效） | Rust 编译 + 构建通过 |
| 旧数据迁移 | 首次启动读取旧 Electron `config.json`，导入 `dmps`/`theme`/`language`（幂等、不覆盖新值） | 冒烟启动通过 |
| CI | 新增 `.github/workflows/tauri.yml`（macOS arm64/x64 + Windows），与 electron 工作流并存 | 未实跑 |
| 可重复验证 | `pnpm check:adapter`（7 项）+ `pnpm check:rust` | ✅ 7/7、cargo check 通过 |

### 10.6 尚未验证（阻塞项）

1. **实机交互验证**：`pnpm tauri:dev` → entry 登录 → 打开 dashboard → 托盘 → 关闭到托盘 → 主题切换。
2. **网络链路实测**：adapter 逻辑已有离线用例覆盖（7/7），但 `tauri-plugin-http` 的传输层（`signal` 中断、FormData 字节、blob、自签 https）仍需在真实服务端上确认。
3. **HTTP scope 实际匹配**：`http://**` 是否能覆盖 `http://192.168.x.x:9999/v3/...` 这类带端口地址（若不能则改为 `http://*:*/*`）。
4. **平台自更新**：桌面端尚无该入口（属与 web 对齐的欠账）；`selfUpdateStreamURL()` 已备好待用。
5. **上传原生化**：仍是 FormData 走 IPC，待改原生文件选择器 + Rust 流式上传。
6. **与 web 对齐的剩余部分**：诊断、云同步、大厅、动态菜单路由（约 35 个端点）。

---

## 附：关键文件索引

| 主题 | 位置 |
|---|---|
| 主进程全部原生能力 | `electron/main.js` |
| 原生 API 暴露面 | `electron/preload.js` |
| 渲染层门面（唯一改造入口） | `src/utils/electronApi.js` |
| 网络层（CORS 关键点） | `src/utils/axios.js:25` |
| 失效的安装页 WebSocket | `src/views/install/index.vue:704-714` |
| 疑似失效的备份下载 | `src/views/tools/backup.vue:282-288` |
| 日志轮询（应改 SSE） | `src/views/logs/components/singleLog.vue:107-121` |
| 可选参考实现：fetch 版 SSE | `../dst-management-platform-web/src/utils/sse.js` |
| 可选参考实现：动态菜单路由 | `../dst-management-platform-web/src/plugins/router/routes.js` |

---

## 11. 收尾：Electron 已彻底移除（2026-12-11）

按你的决定「不要 Electron 构建，完全删除它」，双轨方案结束，仓库现在只有 Tauri 一条轨道：

| 已删除 | 影响 |
|---|---|
| `electron/`（main.js + preload.js） | 原生能力全部由 `src-tauri/src/lib.rs` 提供 |
| `src/utils/electronApi.js`（兼容 shim） | 9 处调用点已改为 `getDesktop()`，门面成为唯一入口 |
| `src/platform/desktop/electron.js` | 平台层只剩 `tauri` 与 `web`（浏览器降级） |
| `electron`/`electron-builder`/`electron-devtools-installer`/`vite-plugin-electron`/`electron-store` | 依赖与 `pnpm-lock.yaml` 已清理 |
| `.github/workflows/electron.yml` | 只剩 `tauri.yml` |
| electron-builder 打包配置、`main` 字段、`electron:build` 脚本 | `package.json` 精简 |

命令也收敛为一套：`pnpm dev`（Vite）/ `pnpm build`（渲染层产物）/ `pnpm tauri:dev`（桌面调试）/ `pnpm tauri:build(:win|:mac)`（打包）/ `pnpm check:adapter` + `pnpm check:rust`（自检）。

**验证**：`pnpm build` 通过、`cargo check` 通过、`eslint` 干净、二进制启动冒烟通过、浏览器实跑页面完整渲染（控制台只剩两个历史遗留警告：`App.vue` 引用了不存在的 `<readme-dialog />`、i18n 空键 `global.`）。

**打包实测（macOS）**：`pnpm tauri:build:mac` 成功，release 编译 2m12s，产出 `饥荒管理平台_3.2.3_aarch64.dmg` **9.3 MB**（二进制 13 MB）；release 二进制直接运行无 panic，说明生产环境的自定义协议资源加载与 hash 路由正常。**对比旧 Electron 包 70~110 MB，体积收益已落地。**

**旧数据**：仍可通过 `desktop.migrate()`（Rust `read_legacy_store`）从旧 Electron 的 `config.json` 一次性导入服务器列表/主题/语言。

**注意**：`src-tauri/Cargo.lock` 应随代码提交；`src-tauri/target/` 与 `src-tauri/gen/schemas/` 已在 `.gitignore` 中。
