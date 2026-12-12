# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Don't Starve Together Management Platform (饥荒管理平台) — a Tauri 2 desktop app for remotely managing DST game servers. It connects to a backend API server ([dst-management-platform-api](https://github.com/miracleEverywhere/dst-management-platform-api)).

## Commands

```bash
pnpm dev              # Start Vite dev server (port 5174) — `pnpm tauri:dev` launches it too
pnpm build            # Build the renderer into dist/ (Tauri's frontendDist)
pnpm lint             # ESLint with auto-fix
pnpm preview          # Preview production build
pnpm check:adapter    # Offline unit checks for the Tauri axios adapter
pnpm check:rust       # cargo check for src-tauri

pnpm tauri:dev        # Run the desktop app (Tauri) in dev mode
pnpm tauri:build      # Package with the Tauri bundler
pnpm tauri:build:win  # Package NSIS installer (Windows)
pnpm tauri:build:mac  # Package DMG (macOS)
```

There is no test runner configured in this project.

## Tech Stack

- **Desktop**: Tauri 2 (`src-tauri/` Rust shell) rendered by WebView2 / WKWebView
- **UI**: Vue 3 (Composition API, `<script setup>`), Vuetify 3, Sass/SCSS
- **State**: Pinia with `pinia-plugin-persistedstate` (persists to localStorage with `dmp-` prefix)
- **Routing**: Vue Router 4 (hash mode — works under Tauri's custom `tauri://localhost` protocol)
- **HTTP**: Axios with dynamic `baseURL`; in Tauri an adapter sends requests through Rust (`tauri-plugin-http`) because the DMP API has no CORS headers
- **i18n**: vue-i18n (zh/en)
- **Build**: Vite 8, pnpm

## Tauri: Window & Tray Architecture

The Rust shell (`src-tauri/src/lib.rs`) creates three `WebviewWindow`s. Only one of `entry` / `dashboard`
is visible at a time; `tray-menu` is a transient popup:

| Window | Label | Purpose | Default Route | Size |
|--------|-------|---------|--------------|------|
| entry | `entry` | Login / server connection setup | `/#/entry` | 1090×800 |
| dashboard | `dashboard` | Main management interface | `/#/rooms` | 1600×1080 |
| tray menu | `tray-menu` | Custom-drawn tray context menu (transparent, frameless, always-on-top) | `/#/tray-menu` | 248×260 (216×228 card + 16px shadow margin) |

The renderer talks to the shell through `src/platform` (`getDesktop()`), never through raw IPC:

| Renderer call | Rust command / event |
|---|---|
| `desktop.window.dashboard()` | `show_window` (`reload` + `route`) |
| `desktop.window.entry()` | `show_window` (`reload` + `route`) |
| `desktop.window.reload()` | `reload_window` |
| `desktop.window.themeChange()` | `set_theme` |
| `desktop.window.titleBarColors()` | `set_title_bar_colors` (Windows 11 caption/border color, follows the page `background` color) |
| `desktop.window.setTitle()` / `desktop.tray.setTooltip()` | `set_window_title` / `set_tray_tooltip` (composed in `src/App.vue`: `name · vX.Y.Z · new version available`) |
| `desktop.browser.open()` | `open_external` |
| `desktop.download.file()` | dialog plugin + `download_file` (streaming, taskbar progress) |
| `desktop.events.onNavigate()` | `navigate` event emitted by the shell |
| `desktop.tray.action()` | `tray_menu_action` (`open` / `reload` / `about` / `quit` / `hide`) |

Closing a window hides it to the system tray; the shell remembers the last focused main window
(`LAST_WINDOW`), and the tray left-click restores that window rather than always `entry`. There is no
native tray menu (it cannot be styled): right-click opens the transparent `tray-menu` window, whose Vue
page lives in `src/views/tray-menu/index.vue`. Keep that window transparent end to end — `index.html`
adds `html.tray-menu-window` for it and `App.vue` adds `app-bare` to `<v-app>`; the size is duplicated in
Rust (`TRAY_MENU_WIDTH` / `TRAY_MENU_HEIGHT`) and in the component CSS. Tauri has no `autoHideMenuBar`
equivalent, so on Windows no application menu is installed. macOS keeps a standard app menu.

Capabilities live in `src-tauri/capabilities/default.json`; the HTTP scope is intentionally wide
because server addresses are entered by the user at runtime. Note the patterns:
`http://*:*/*` / `https://*:*/*` cover **host:port** addresses (all DMP servers are `ip:port`),
while `http://**` / `https://**` only cover URLs **without** an explicit port. Tauri matches these
with URLPattern, not glob — dropping the `:port` part silently blocks every real request with
`url not allowed on the configured scope`.

Two desktop-only rules that are easy to break:

- **Streamed endpoints (SSE) are relative paths** in `src/api/**` because the web build is served by
  the API itself. In Tauri the page origin is `tauri://localhost`, so `src/utils/sse.js` resolves them
  against the connected server before calling `desktop.net.fetch`. Never call a stream URL with a bare
  `fetch`.
- **Theme**: `desktop.window.themeChange()` takes the *preference* (`light` / `dark` / `system`), never
  the resolved theme. wry forwards it to WebView2's `prefers-color-scheme`, so forcing a value pins the
  media query and breaks "follow system" (Rust maps `system` to `window.set_theme(None)`).

## Route Architecture

Hash-mode routing with two layout groups:

- **`default.vue` layout** (`src/layouts/default.vue`) — wraps pages in `DefaultLayoutWithVerticalNav` (sidebar + header + footer). Used by: rooms, dashboard, game settings (base/mod/player), tools (backup/announce/map/snapshot), logs (game/chat/download/steam/access/runtime/clean), upload, install, platform.
- **`blank.vue` layout** (`src/layouts/blank.vue`) — minimal wrapper. Used by: entry (login), tray-menu, 404 catch-all.

All route components are lazy-loaded. The router listens for the `navigate` event emitted by the Rust shell (used to redirect to `/dashboard` when the dashboard window is shown).

## State Management (Pinia)

Two persisted stores in `src/plugins/store/`:

- **`global`** (`dmp-global` in localStorage): theme, language, active room context (`id`, `gameName`), game/server version tracking, DMP version nag state, connection info (`entry` object with `ip`/`port`/`token`/`inEntry` flag).
- **`user`** (`dmp-user` in localStorage): user profile, menus, auth token. Has a `clearStore()` action.

## API Layer

`src/utils/axios.js` creates an Axios instance with dynamic `baseURL`:
- The URL is built at request time from `globalStore.entry.ip` + `globalStore.entry.port` + `ApiVersion` (`/v3`).
- Every request injects `X-DMP-TOKEN` (JWT) and `X-I18n-Lang` headers.
- HTTP 420 from the server means session expired → user is redirected to the entry (login) window.
- Response interceptor expects `response.data.status === 200` or `response.data.code === 200` for success.

API modules in `src/api/` are organized by domain: `dashboard.js`, `logs.js`, `mod.js`, `platform.js`, `player.js`, `room.js`, `tools.js`, `user.js`.

## Directory Map

```
src/
├── @core/             # Framework-level: SCSS base/template, shared card components, plugin registration helper
│   ├── components/    # CardStatistics*, MoreBtn, ThemeSwitcher
│   ├── scss/          # base/ and template/ SCSS (layout, Vuetify overrides, mixins, placeholders)
│   └── utils/         # colorConverter, formatters, helpers, plugins (auto-registration via import.meta.glob)
├── @layouts/          # Layout components + styles (DefaultLayoutWithVerticalNav, NavHeader, Footer, etc.)
├── api/               # API client modules per domain
├── assets/            # Fonts, images (avatars, pages, svg), styles (variables, Vuetify overrides)
├── components/        # Shared Vue components (CodeEditor, ConfirmBox, Message, scEcharts, etc.)
├── config/            # App constants: ApiVersion, GamePortFactor, DB_KEY, PiniaPrefix
├── directives/        # Custom directives (v-copy)
├── languages/         # i18n locale files (lang-zh.js, lang-en.js)
├── layouts/           # default.vue and blank.vue (thin wrappers over @layouts components)
├── plugins/           # router/, store/, vuetify/, i18n/, iconify/ — auto-registered via import.meta.glob
│   ├── router/        # routes.js (route definitions), index.js (router creation + navigate listener)
│   └── store/         # global.js, user.js, index.js (Pinia creation)
├── platform/          # desktop capability facade: contract.js, detect.js, desktop/{tauri,web,store}.js, net/tauri.js
├── utils/             # axios.js (HTTP client), sse.js, logStream.js, snackbar.js, eventBus.js, tools.js
└── views/             # Page components: entry/, dashboard/, rooms/, game/, tools/, logs/, upload/, install/, platform/, profile/
```

## Plugin Auto-Registration

`src/@core/utils/plugins.js` uses `import.meta.glob` to scan `src/plugins/*.{ts,js}` and `src/plugins/*/index.{ts,js}`. Any file that `default`-exports a function `(app) => void` is automatically registered as a Vue plugin. Plugins load in sorted path order.

## Path Aliases (Vite)

| Alias | Path |
|-------|------|
| `@` | `src/` |
| `@core` | `src/@core/` |
| `@layouts` | `src/@layouts/` |
| `@images` | `src/assets/images/` |
| `@styles` | `src/assets/styles/` |
| `@store` | `src/plugins/store/` |
| `@configured-variables` | `src/assets/styles/variables/_template.scss` |

ESLint enforces using these aliases — direct `@/assets/images`, `@/plugins/store`, `@/assets/styles` imports are lint errors.

## Vuetify Custom SASS Injection

`vite.config.js` defines a custom Vite plugin (`vuetifyConfigStyles`) that prepends `@use "src/assets/styles/variables/_vuetify.scss"` to every Vuetify SASS/SCSS file. This injects custom variable overrides into Vuetify's styles. The plugin exists because `vite-plugin-vuetify`'s built-in `styles.configFile` had a race condition with virtual modules.

## Auto-Imports

- **Components**: auto-imported from `src/@core/components` and `src/components` (via `unplugin-vue-components`)
- **Functions**: `vue`, `vue-router`, `@vueuse/core`, `@vueuse/math`, `pinia` are auto-imported (via `unplugin-auto-import`) — no need to manually import `ref`, `computed`, `watch`, `useRouter`, `useRoute`, etc.

## Key Conventions

- **Semicolons**: never (`@stylistic/semi: 'error'` with `never`)
- **Indentation**: 2 spaces
- **Trailing commas**: always in multiline
- **Case**: camelCase for JS/TS identifiers. Exception: `src/views/game/components/base/levelDataMap.js` and `src/views/game/components/mod/setting.vue` allow snake_case (DST game config data).
- **Template component naming**: kebab-case (`vue/component-name-in-template-casing`)
- **Component file naming**: must match component name (`vue/match-component-file-name`)
- **Icons**: only `mdi` icons allowed (not `tabler-*`)
- **`useLayouts` composable**: restricted to `@core` and `@layouts` directories only
- **Dynamic baseURL**: The app has no static API base URL — it connects to user-configured DST server instances at runtime.
