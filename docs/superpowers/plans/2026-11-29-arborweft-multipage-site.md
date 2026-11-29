# Arborweft 官网多页化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** 把官网从单页长文改为 5 页（Home / Features / Use cases / Download / About），导航即页面，落地已定稿文案。

**Architecture:** 静态多页（`/en|zh/{page}/index.html`）+ 共享壳（导航/主题/页脚）。`main.js` 按 `data-page` 解析路由并渲染对应页面；`siteContent.js` 重构为按页文案对象；`basePath.js` 改为按路径 locale 段推导，兼容 GitHub Pages 子路径。

**Tech Stack:** 原生 JS / CSS / 静态构建（`website/scripts/build-site.mjs`）。

---

## Task 1: 路由基础 basePath

**Files:** `website/src/lib/basePath.js`、`website/src/lib/basePath.test.js`

- [ ] `resolveBasePath` 改为按 locale 段推导（忽略第二个参数，兼容旧调用）：
```js
export function resolveBasePath(pathname = window.location.pathname) {
  const normalized = pathname.endsWith('index.html')
    ? pathname.slice(0, -'index.html'.length)
    : pathname
  const match = /\/(en|zh)(?:\/|$)/.exec(normalized)
  if (match) return normalized.slice(0, match.index + 1)
  return normalized.endsWith('/') ? normalized : `${normalized}/`
}
```
- [ ] `localizedPath` 支持页面：
```js
export function localizedPath(basePath, locale, page = 'home') {
  const suffix = page === 'home' ? '' : `${page}/`
  if (locale === 'root') return joinBasePath(basePath, suffix)
  return joinBasePath(basePath, `${locale}/${suffix}`)
}
```
- [ ] `basePath.test.js` 增加：
```js
assert.equal(resolveBasePath('/pyramidNotes/en/features/'), '/pyramidNotes/')
assert.equal(resolveBasePath('/pyramidNotes/zh/use-cases/'), '/pyramidNotes/')
assert.equal(resolveBasePath('/pyramidNotes/'), '/pyramidNotes/')
assert.equal(localizedPath('/pyramidNotes/', 'zh', 'use-cases'), '/pyramidNotes/zh/use-cases/')
assert.equal(localizedPath('/pyramidNotes/', 'en'), '/pyramidNotes/en/')
```
- [ ] 验证：`cd website && pnpm test`；提交 `feat(website): route base path for multi-page site`

---

## Task 2: 文案与导航（siteContent）

**Files:** `website/src/content/siteContent.js`

- [ ] `nav` 改为（en/zh）：
```js
// en
nav: { home: 'Home', features: 'Features', useCases: 'Use cases', download: 'Download', about: 'About', themeToggle: 'Toggle theme', menu: 'Menu' },
// zh
nav: { home: '首页', features: '功能', useCases: '使用场景', download: '下载', about: '关于', themeToggle: '切换主题', menu: '菜单' },
```
- [ ] `zh.languageCode` 改为 `'zh-CN'`。
- [ ] 每个 locale 增加按页对象（定稿文案）：
```js
home: {
  title: 'Arborweft | Tree-structured Markdown notes',
  description: 'Tree-structured Markdown notes with live preview, stored as local files.',
  headline: 'Structure is the system. A node is a note.',
  subhead: 'Arborweft organizes knowledge as a tree. Each node is a Markdown note, edited with live preview.',
  primaryCta: 'Download Early Access',
  secondaryCta: 'Explore features',
  cards: [
    { title: 'Structure is the system', body: 'Chapters, topics and branches live in one tree. Relationships stay visible.' },
    { title: 'A node is a note', body: 'Each node is a Markdown note, saved as a local file.' },
    { title: 'Live preview', body: 'Headings, lists, tables, code and math render as you type.' },
  ],
  note: 'Early Access. Still evolving — keep backups.',
},
features: {
  title: 'Arborweft | Features',
  description: 'Tree structure, one note per node, live preview, links, embeds and search.',
  headline: 'A tree structure with Markdown notes',
  intro: 'The tree organizes. The node is where you write.',
  sections: [
    { title: 'Tree structure', body: 'Chapters, sections and topics in one tree. Move a subtree when the structure changes.' },
    { title: 'One node, one note', body: 'Each node is a Markdown note saved as a local .md file.' },
    { title: 'Live preview', body: 'Headings, lists, tables, code, math and Mermaid diagrams render as you type.' },
    { title: 'Links and embeds', body: 'Link nodes with [[name]], embed note bodies with ![[name]], and see backlinks.' },
    { title: 'Search', body: 'Node search and full-text search.' },
    { title: 'How to use', body: 'Double-click a node to edit. Press Esc to return to the tree.' },
  ],
  demo: { title: 'What it looks like in use', intro: 'Browse the tree, search, and open a node to write.' },
  workflow: { title: 'From tree to note and back' },
},
useCases: {
  title: 'Arborweft | Use cases',
  description: 'Course notes, research and technical knowledge — when notes need a long-lived hierarchy.',
  headline: 'What Arborweft is good for',
  intro: 'When notes need a long-lived hierarchy, a tree is easier to keep than folders.',
  fitTitle: 'Good for',
  nonFitTitle: 'Less suitable',
  fitPoints: ['long-lived study, research or technical notes', 'Markdown content', 'local files'],
  nonFitPoints: ['quick capture on mobile', 'real-time collaboration', 'simple to-do lists'],
},
download: {
  title: 'Arborweft | Download',
  description: 'Download Arborweft for macOS or Windows. Early Access builds.',
  headline: 'Download Arborweft',
  intro: 'Choose a macOS or Windows build. This is an Early Access release — keep backups.',
  requirementsTitle: 'System requirements',
  requirements: ['macOS Intel or Apple Silicon', 'Windows x64 or 32-bit', 'Local file access for Markdown storage'],
  installTitle: 'Install',
  installSteps: ['Download the build for your platform.', 'macOS: open the DMG and move the app to Applications.', 'Windows: run the installer or unzip the portable ZIP.', 'Early Access: keep backups of important notes.'],
},
about: {
  title: 'Arborweft | About',
  description: 'Why Arborweft exists: structure, Markdown and local files.',
  headline: 'Why I built Arborweft',
  intro: 'Notes kept piling up, and folders stopped showing how topics relate — so I started organizing with a tree.',
  paragraphs: [
    'I built it for myself first. As material grew, folders and links were not enough: I could find content, but not see the relationships.',
    'Then I put a tree and Markdown together: the tree holds the structure, each node holds the note, and every node is a local file.',
    'It is now a desktop app for people with the same problem.',
  ],
  principlesTitle: 'Principles',
  principles: ['local files', 'Markdown', 'structure first'],
},
```
- [ ] 中文对应（title/description/headline/subhead/cards/sections/useCases/download/about）用计划中已定稿的中文，例如：
```js
home: {
  title: 'Arborweft | 树状结构 Markdown 笔记',
  description: '树状结构的 Markdown 笔记，实时预览，保存在本地文件。',
  headline: '结构就是体系，节点就是笔记。',
  subhead: 'Arborweft 用树组织知识，每个节点是一篇 Markdown 笔记。编辑时实时预览，所见即所得。',
  primaryCta: '下载抢先体验版', secondaryCta: '了解功能',
  cards: [
    { title: '结构就是体系', body: '章节、主题、分支都在同一棵树里，关系一直可见。' },
    { title: '节点就是笔记', body: '一个节点对应一篇 Markdown 笔记，保存在本地文件。' },
    { title: '所见即所得', body: '编辑时实时预览：标题、列表、表格、代码、公式直接显示。' },
  ],
  note: '抢先体验版，仍在迭代，请保留备份。',
},
// features/useCases/download/about 同理见计划「文案（已定稿）」
```
- [ ] 保留：`supportedTargets`、`targetLabels`、`localeMedia`、`demoSteps`、`scenarioSteps`、`alphaBadge`、release 字段（`primaryCtaIdle/primaryCtaLabel/fallback*/manual*/versionPrefix/manualRecommended/manualPrimary/manualSecondary/unavailableLabel/prereleaseLabel`）。
- [ ] 删除不再使用的旧字段：`whySection`、`principlesSection`、`audienceSectionTitle/Intro`、`storySection`、`downloadSectionTitle/Intro`、旧 `headline/intro/alphaCopy` 等；避免新旧文案并存。
- [ ] 验证：`cd website && pnpm build`；提交 `feat(website): per-page content and navigation`

---

## Task 3: 路由 + 共享壳 + 分页渲染（main.js）

**Files:** `website/src/main.js`

- [ ] 路由：
```js
const PAGES = ['home', 'features', 'use-cases', 'download', 'about']
function resolveRoute(pageKey) {
  if (pageKey === 'root') return { locale: resolvePreferredLocale(), page: 'home', root: true }
  const m = /^(en|zh)(?:-(.+))?$/.exec(pageKey) || []
  const locale = m[1] || resolvePreferredLocale()
  const page = PAGES.includes(m[2]) ? m[2] : 'home'
  return { locale, page, root: false }
}
function pageHref(locale, page, root) {
  if (root && page === 'home') return joinBasePath(basePath, '')
  return localizedPath(basePath, locale, page)
}
```
- [ ] `renderLanguageSwitch(route)` → 指向另一语言的同页：`localizedPath(basePath, other, route.page)`；active 按 `route.locale`。
- [ ] `renderTopbar(route, content)`：导航 5 项（`pageHref`），当前页 `aria-current="page"`，保留主题/语言/移动菜单。
- [ ] 新增 `renderShell(route, content, body)`：
```js
`${renderTopbar(route, content)}
 <main class="site-main"><div class="site-container">${body}</div></main>
 <footer class="site-footer">…</footer>`
```
- [ ] 分页渲染：
  - `renderHome(content, route)`：Hero（`home.headline/subhead`，主 CTA → `pageHref(route.locale,'download',route.root)`，次 CTA → features，产品截图 `renderHeroMedia(content)`）+ 3 张 `.info-card` 差异点 + `.note`。
  - `renderFeatures(content)`：标题/简介 + `features.sections` 卡片 + `renderDemoStory(content)`（lead 用 `features.demo`）+ `renderWorkflowSection(content)`（lead 用 `features.workflow.title`）。
  - `renderUseCases(content)`：`renderScenarioStory(content)`（lead 用 `useCases.headline/intro`）+ 适合/不适合两栏。
  - `renderDownload(content)`：标题/简介 + 推荐构建（`#primary-download-row`、`#version-pill`、`#recommended-*`、`#manual-targets`、`#fallback-banner`）+ `renderInfoLists(content.download)`。
  - `renderAbout(content)`：标题/简介 + `about.paragraphs` + `about.principles` + CTA → Download。
- [ ] 适配已有函数：
  - `renderDemoStory` 的 lead 用 `content.features.demo.title/intro`；`renderWorkflowSection` 用 `content.features.workflow.title`；`renderScenarioStory` 用 `content.useCases.headline/intro`。
  - `renderInfoLists(downloadContent)` 用 `downloadContent.requirementsTitle/requirements/installTitle/installSteps`。
  - 删除 `renderWhySection`、`renderPrinciplesSection`、`renderAudienceSection`、`renderStorySection`、`renderLocalizedPage`（被 `renderPage` 取代）。
- [ ] 启动：
```js
const route = resolveRoute(page)
const content = siteContent[route.locale]
document.documentElement.lang = content.languageCode
app.innerHTML = renderShell(route, content, renderPageBody(route, content))
initializeTheme(content)
initializeNavToggle()
initializeStorytelling()
if (route.page === 'download') hydrateReleaseState(route.locale)
```
- [ ] 验证：`cd website && pnpm build`；提交 `feat(website): multi-page routing and shared shell`

---

## Task 4: HTML 页面

**Files:** 更新 `website/index.html`、`website/en/index.html`、`website/zh/index.html`；新增 8 个 `website/{en,zh}/{features,use-cases,download,about}/index.html`

- [ ] 每个页面 head 模板（以 `/en/features/` 为例）：
```html
<!doctype html>
<html lang="en" data-page="en-features" data-theme="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Arborweft | Features</title>
    <meta name="description" content="Tree structure, one note per node, live preview, links, embeds and search." />
    <link rel="canonical" href="./" />
    <link rel="alternate" hreflang="en" href="./" />
    <link rel="alternate" hreflang="zh-Hans" href="../../zh/features/" />
    <link rel="alternate" hreflang="x-default" href="./" />
    <script>
      try {
        const t = localStorage.getItem('arborweft-theme')
        if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t
      } catch (e) {}
    </script>
    <link rel="stylesheet" href="../../src/styles/site.css?v=20261129" />
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="../../src/main.js?v=20261129"></script>
  </body>
</html>
```
- [ ] 更新 3 个现有首页：`data-page` 保持 `root`/`en`/`zh`；title/description 用 Home 定稿；资源版本 `v=20261129`。
- [ ] 8 个子页按上表设置 `data-page`、title/description、canonical/hreflang、相对路径（深一层用 `../`，两层用 `../../`）。
- [ ] 验证：`cd website && pnpm build`，确认 `website/dist/en/features/index.html` 等存在。
- [ ] 提交：`feat(website): add features, use-cases, download and about pages`

---

## Task 5: 验证

- [ ] `cd website && pnpm test` → 10+ passed（含 basePath 新用例）。
- [ ] `cd website && pnpm build` → 成功；检查 `dist/{en,zh}/{features,use-cases,download,about}/index.html`。
- [ ] `cd website && pnpm dev` 手动：
  - 5 页 × en/zh 可访问；导航 active；语言切换停在同页；root 跳 `/en/`/`/zh/`。
  - Home 简洁；主 CTA → Download；Download 版本/下载由 release 数据驱动。
  - Features demo/workflow；Use cases 场景/适合与否；双击放大；主题跨页保持；移动菜单。
  - GitHub Pages 子路径由 basePath 测试覆盖。
- [ ] 提交（修补）：`chore(website): polish multi-page layout`

## Self-Review

- Spec 覆盖：IA/路由、文案、5 页渲染、HTML 元数据、basePath、验证均有任务。
- 依赖：1 路由 → 3 渲染；2 文案 → 3 渲染；3 → 4 HTML 的 data-page；4 → 5 验证。
- 命名一致：`PAGES`、`resolveRoute`、`pageHref`、`localizedPath(basePath, locale, page)`、`data-page` 值。
