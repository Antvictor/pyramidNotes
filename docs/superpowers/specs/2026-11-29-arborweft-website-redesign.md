# Arborweft 官网重做方案（设计 + 实现规格）

> 状态：**仅方案文档，本轮不改 `website/` 代码。**
> 目标：把官网从当前的暖色窄版内容页，重做为参考图那种「全宽顶部导航 + 大标题 + 宽版 PC」的现代 SaaS 落地页；默认深色（AXIOM 风），并提供明暗切换。

## 1. 目标与参考

- 参考 A（深色，首选）：全宽深色导航、超大左对齐标题、副文案、CTA、产品截图/仪表盘大图、宽内容区。
- 参考 B（浅色）：全宽浅色导航、大标题 + 右侧插画/截图、宽栅格。
- 结论：**深色为默认主题**，同时支持 light/dark 切换；两者共享同一套布局与组件，只切换 CSS 变量。

非目标（本轮）：
- 不改下载/发布逻辑、不改 release 数据；
- 不重做应用图标与产品截图素材；
- 不引入前端框架（保持原生 JS + 模板字符串 + CSS）。

## 2. 信息架构

```
┌──────────────────────────────────────────────────────────────────────┐
│ [AW] Arborweft    功能  工作原理  使用场景  下载        [主题] [中/EN] │  ← 全宽 sticky nav
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│   Build knowledge as a tree,          ┌───────────────────────────┐  │
│   not a pile of files.                │                           │  │
│                                       │   产品截图（大树视图）      │  │
│   intro / alphaCopy ...               │                           │  │
│   [ Download Early Access ]  v1.x     └───────────────────────────┘  │
│                                                                      │
├──────────────────────────────────────────────────────────────────────┤
│  为什么存在（2 卡） / 四条原则（4 卡）                                │
│  How it works（demo 滚动故事，保留现有交互）                          │
│  Interface tour（workflow GIF）                                      │
│  Use cases（3 张场景卡）                                             │
│  Suitable workflows（适合/不适合 两栏）                               │
│  Why I built it（创始人叙述）                                         │
│  Download（推荐构建 + 其他平台）                                      │
│  System requirements / Install notes                                  │
├──────────────────────────────────────────────────────────────────────┤
│ footer note                                                          │
└──────────────────────────────────────────────────────────────────────┘
```

顶部导航（全宽、sticky、毛玻璃/半透明）：
- 左：logo 方块（`AW`）+ 品牌名 `Arborweft`。
- 中（桌面）：锚点导航 `功能 / 工作原理 / 使用场景 / 下载`（对应 section id）。
- 右：主题切换按钮（太阳/月亮）+ 语言切换（中文 / English）。
- 窄屏：导航折叠为菜单按钮，锚点进下拉。

Hero：
- 左对齐超大标题（用现有 `content.headline`），下方 `intro`/`alphaCopy`，主 CTA（下载，沿用 `#primary-download-row`），版本 pill（`#version-pill`）。
- 右侧/下方启用现有 `renderHeroMedia(content)`（当前被注释）展示产品截图，做轻微发光/描边，贴合深色背景。

## 3. 主题系统

- 主题挂载点：`<html data-theme="dark|light">`；三个入口 HTML 首帧默认 `data-theme="dark"`，避免闪白。
- 持久化：`localStorage['arborweft-theme']`；无值时默认 `dark`（可选：首次跟随系统 `prefers-color-scheme`，但默认仍以深色为准）。
- 切换：导航栏按钮调用 `initializeTheme` 暴露的 `setTheme(next)`，同步更新 `data-theme` 与按钮图标。
- CSS：`:root { ...dark tokens... }`，`:root[data-theme="light"] { ...覆盖... }`。所有颜色只走 token，不在组件里写死。

建议 token（可调）：
```
--bg / --bg-elevated / --bg-soft
--text / --text-muted / --text-strong
--line / --line-strong
--accent / --accent-strong / --accent-contrast
--shadow
```
深色建议：近黑底（#0b0c0e ~ #111316），暖橙或青绿作为唯一强调色；浅色建议：暖白底 + 同色强调。

## 4. 视觉规格

- 容器：`width: min(1320px, calc(100% - 48px)); margin: 0 auto;`；导航背景全宽，内容居中。
- 导航高度 ~64–72px；桌面锚点间距 ~28px；右侧控件紧凑。
- Hero：`h1` 桌面 56–72px、行高 1.05、字重 600；副文案 18–20px、最大 60ch；CTA 主按钮实心强调色 + 次按钮描边。
- section 垂直留白 96–128px；卡片圆角 14–18px、1px 描边、暗色下用 `--bg-elevated`，hover 轻微提亮。
- 栅格：why 2 列、principles 2×2、scenarios 3 列、audience 2 列、download 2 列；窄屏逐级降为单列。
- 过渡：主题切换 200ms；导航 hover 150ms；遵循 `prefers-reduced-motion`。

## 5. 实现落点（后续实现时）

| 文件 | 改动 |
|---|---|
| `website/src/styles/site.css` | 重写为 token 驱动的深色默认主题 + 宽版布局；`.topbar` → `.site-nav`，新增 hero 宽版样式、卡片/栅格/响应式 |
| `website/src/main.js` | `renderTopbar` 改为全宽导航（logo/锚点/主题/语言）；hero 结构改为大标题 + 产品截图；新增 `initializeTheme()` 并绑定切换；保留所有渲染函数与数据流 |
| `website/src/content/siteContent.js` | 新增 `nav: { features, workflow, scenarios, download }`（en/zh）；品牌已替换为 Arborweft |
| `website/index.html`、`website/en/index.html`、`website/zh/index.html` | `<html data-theme="dark">`；title/meta 已为 Arborweft；按需加 `data-theme` 默认 |

可复用现状：`renderLocalizedPage`、`renderSectionLead`、`renderDemoStory`、`renderWorkflowSection`、`renderScenarioStory`、`renderWhySection`、`renderPrinciplesSection`、`renderAudienceSection`、`renderStorySection`、`renderInfoLists`、`hydrateReleaseState`。

## 6. 必须保留的 JS 钩子（不能改名/删除）

- 下载/版本：`#primary-download-row`、`#version-pill`、`#recommended-title`、`#recommended-copy`、`#recommended-actions`、`#manual-targets`、`#fallback-banner`。
- demo 滚动故事：`[data-demo-story]`、`[data-demo-track]`、`[data-demo-preview]`、`[data-demo-dot]`、`data-step-index`。
- 场景故事：`[data-scenario-story]`、`[data-scenario-step]`。
- 图片双击放大：`.media-frame img`。
- 语言切换链接结构与 `data-page`（root/en/zh）。
- `releaseData.js` / `hydrateReleaseState` 逻辑不改。

## 7. 验收清单（实现后）

- [ ] 深色默认；点击切换为浅色，刷新后保持；反向切换正常。
- [ ] 顶部导航全宽、sticky；锚点跳转到对应 section；窄屏折叠菜单可用。
- [ ] Hero 大标题 + 产品截图；下载按钮与版本 pill 仍由 release 数据驱动。
- [ ] demo 滚动切换、场景高亮、图片双击放大均正常。
- [ ] zh/en 两套页面均无溢出、无遮挡；桌面 1280+ 与窄屏都可用。
- [ ] `cd website && pnpm test && pnpm build && pnpm dev` 通过。

## 8. 风险

- 官网是模板字符串 + 原生 JS：改 `renderLocalizedPage` 外壳时容易漏掉上述 DOM 钩子，导致下载/轮播失效 → 实现时逐项对照第 6 节。
- 深色默认需注意图片/截图对比度（可加描边/发光），避免「暗底暗图」。
- 全宽导航在超宽屏需要限制内容宽度，否则元素过散。
