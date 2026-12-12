---
name: sync-from-web
description: 当用户让你同步web项目时，你需要查看本skill
---

# web项目
web项目是指`../dst-management-platform-web`，是一个`vue`前端项目，也是本项目的渲染页面

# 注意事项
1. 无需同步`lite`子项目
2. 本项目中采用用户输入的`access token`进行http请求，无需登录，无需令牌刷新，无需profile页面
3. 除1和2中提到的，其余的页面需要1：1复刻
4. 如果遇到`<v-btn href target="_blank">`，则改为`desktop.browser.open()`

