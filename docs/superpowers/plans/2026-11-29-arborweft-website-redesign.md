# Arborweft 官网重做 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 把官网改成全宽顶部导航 + 大标题 + 宽版 PC 布局，深色（AXIOM 风）默认并支持明暗切换。

**Architecture:** Token-first 改造。重定义 CSS 变量为深色 + `[data-theme="light"]` 覆盖；新增全宽 sticky 导航与宽版 Hero；保留现有 section 渲染函数、demo 滚动故事、场景高亮、图片缩放与下载链路。原生 JS + 模板字符串，无框架。

**Tech Stack:** 原生 JS / CSS / 静态构建（`website/scripts/build-site.mjs`）。

---

## Task 1: 导航文案（siteContent）

**Files:** `website/src/content/siteContent.js`

- [ ] 在 `en` 对象里（`languageName` 附近）加：
```js
    nav: {
      features: 'Features',
      howItWorks: 'How it works',
      useCases: 'Use cases',
      download: 'Download',
      themeToggle: 'Toggle theme',
      menu: 'Menu',
    },
```
- [ ] 在 `zh` 对象里加：
```js
    nav: {
      features: '功能',
      howItWorks: '工作原理',
      useCases: '使用场景',
      download: '下载',
      themeToggle: '切换主题',
      menu: '菜单',
    },
```
- [ ] 校验：`node --check website/src/content/siteContent.js`
- [ ] 提交：`git commit -m "feat(website): add nav labels for Arborweft site"`

---

## Task 2: HTML 首帧主题 + 缓存版本

**Files:** `website/index.html`、`website/en/index.html`、`website/zh/index.html`

- [ ] `<html ...>` 加 `data-theme="dark"`（保留 `lang`/`data-page`）。
- [ ] 在 `<link rel="stylesheet" ...>` **之前**插入：
```html
    <script>
      try {
        const t = localStorage.getItem('arborweft-theme')
        if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t
      } catch (e) {}
    </script>
```
- [ ] 三个文件里 `site.css?v=20260628` 与 `main.js?v=20260628` 的版本号改成 `v=20261129`（强制刷新缓存）。
- [ ] 提交：`git commit -m "feat(website): default dark theme and cache-bust assets"`

---

## Task 3: CSS token 化 + 全宽导航/宽版 Hero

**Files:** `website/src/styles/site.css`

- [ ] 用深色默认 + 浅色覆盖替换文件开头 `:root { ... }`：
```css
:root {
  color-scheme: dark;
  --bg: #0b0c0f;
  --bg-soft: #111318;
  --bg-strong: #171a20;
  --panel: rgba(22, 24, 29, 0.92);
  --panel-strong: #181b21;
  --text: #b9bec6;
  --text-strong: #f2f3f5;
  --muted: #8b9199;
  --line: rgba(255, 255, 255, 0.10);
  --line-strong: rgba(255, 255, 255, 0.18);
  --accent: #e8804a;
  --accent-strong: #d96b35;
  --accent-soft: rgba(232, 128, 74, 0.14);
  --accent-contrast: #14100c;
  --shadow: 0 24px 48px rgba(0, 0, 0, 0.35);
  font-family: "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Noto Sans", sans-serif;
  line-height: 1.5;
}
:root[data-theme="light"] {
  color-scheme: light;
  --bg: rgb(248, 246, 242);
  --bg-soft: rgb(242, 239, 233);
  --bg-strong: rgb(236, 232, 224);
  --panel: rgba(252, 250, 246, 0.92);
  --panel-strong: rgb(250, 248, 244);
  --text: rgb(108, 110, 103);
  --text-strong: rgb(67, 72, 63);
  --muted: rgb(132, 132, 124);
  --line: rgba(114, 115, 108, 0.16);
  --line-strong: rgba(114, 115, 108, 0.24);
  --accent: rgb(44, 121, 90);
  --accent-strong: rgb(35, 95, 71);
  --accent-soft: rgba(44, 121, 90, 0.12);
  --accent-contrast: rgb(250, 248, 244);
  --shadow: 0 18px 36px rgba(66, 64, 58, 0.08);
}
html { scroll-behavior: smooth; scroll-padding-top: 88px; }
```
- [ ] `html, body` 背景改为 token（移除写死的浅色渐变）：
```css
html, body { margin: 0; min-height: 100%; background: var(--bg); }
body { color: var(--text); }
```
- [ ] 删除/替换旧 `.topbar`、`.brand`、`.brand-copy`、`.brand-mark`（品牌块）为新的导航样式：
```css
.site-container { width: min(1320px, calc(100% - 48px)); margin: 0 auto; }

.site-nav {
  position: sticky; top: 0; z-index: 100;
  background: color-mix(in srgb, var(--bg) 82%, transparent);
  backdrop-filter: blur(16px);
  border-bottom: 1px solid var(--line);
}
.site-nav-inner {
  width: min(1320px, calc(100% - 48px)); margin: 0 auto;
  height: 68px; display: flex; align-items: center; justify-content: space-between; gap: 24px;
}
.site-brand { display: inline-flex; align-items: center; gap: 10px; color: var(--text-strong); font-weight: 600; }
.brand-mark {
  width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center;
  background: linear-gradient(180deg, var(--accent) 0%, var(--accent-strong) 100%);
  color: var(--accent-contrast); font-size: 0.8rem; font-weight: 700; letter-spacing: 0.02em;
}
.site-nav-links { display: flex; align-items: center; gap: 28px; }
.site-nav-links a { color: var(--muted); font-size: 0.95rem; transition: color 150ms ease; }
.site-nav-links a:hover { color: var(--text-strong); }
.site-nav-actions { display: flex; align-items: center; gap: 10px; }
.theme-toggle, .nav-toggle {
  display: inline-flex; align-items: center; justify-content: center;
  width: 38px; height: 38px; border-radius: 10px;
  border: 1px solid var(--line); background: var(--panel); color: var(--text-strong); cursor: pointer;
}
.theme-toggle svg { width: 18px; height: 18px; }
.nav-toggle { display: none; font-size: 1.1rem; }
```
- [ ] Hero 宽版两栏 + 更新 h1 选择器：
```css
.site-main { padding-bottom: 80px; }
.hero {
  display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  gap: 48px; align-items: center; padding: 72px 0 40px;
}
.hero-copy { padding: 0; background: none; border: none; box-shadow: none; backdrop-filter: none; }
.hero-copy h1 {
  margin: 0 0 18px; font-size: clamp(2.5rem, 5vw, 4.5rem); line-height: 1.04;
  letter-spacing: -0.03em; color: var(--text-strong);
}
.hero-copy .section-intro { max-width: 52ch; }
.hero-visual { padding: 0; background: none; border: none; box-shadow: none; backdrop-filter: none; }
.hero-media-frame { aspect-ratio: 16 / 10; border: 1px solid var(--line-strong); box-shadow: 0 30px 80px rgba(0, 0, 0, 0.45); }
```
- [ ] 把注释 `/* Hero visual */` 等旧的 `.hero-panel` 卡片观感覆盖掉（`.hero-panel` 仍用于其他卡片，别删）。
- [ ] 把写死的浅色替换为 token（逐项 grep）：
  - `.button-link.primary { color: var(--accent-contrast); box-shadow: 0 14px 28px var(--accent-soft); }`
  - `.button-link.secondary { background: var(--panel); border-color: var(--line-strong); color: var(--text-strong); }`
  - `.eyebrow { color: var(--accent-strong); background: var(--accent-soft); border-color: var(--line); }`
  - `.step-index` 同理用 `--accent-soft` / `--accent-strong`
  - `.language-switch { background: var(--panel); border-color: var(--line); }`
  - `.media-frame { border-color: var(--line); background: var(--bg-soft); }`
  - `.brand-mark` 用 accent 渐变（已在导航样式中定义）
  - 所有 `box-shadow: 0 ... rgba(66,64,58,...)` / `rgba(44,121,90,...)` 改为 `var(--shadow)` 或 `var(--accent-soft)`
- [ ] 响应式：
```css
@media (max-width: 900px) {
  .site-nav-links { display: none; }
  .nav-toggle { display: inline-flex; }
  .site-nav.is-open .site-nav-links {
    display: flex; position: absolute; top: 68px; left: 0; right: 0;
    flex-direction: column; align-items: flex-start; gap: 14px;
    padding: 18px 24px; background: var(--bg-soft); border-bottom: 1px solid var(--line);
  }
  .hero { grid-template-columns: 1fr; gap: 28px; padding-top: 40px; }
}
@media (max-width: 720px) {
  .section-grid, .downloads-layout, .audience-grid, .info-grid, .principles-grid { grid-template-columns: 1fr; }
}
```
- [ ] 保留 `.image-lightbox`、demo/scenario scrollytelling 等现有样式；仅确保颜色走 token。
- [ ] 校验：`cd website && pnpm build`
- [ ] 提交：`git commit -m "feat(website): dark theme tokens, full-width nav and wide hero"`

---

## Task 4: 主题切换与移动导航逻辑（main.js）

**Files:** `website/src/main.js`

- [ ] 顶部（`const basePath = ...` 后）加：
```js
const THEME_KEY = 'arborweft-theme'
const SUN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
const MOON_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'

function resolveInitialTheme() {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch (e) {}
  return 'dark'
}
function applyTheme(theme, content) {
  document.documentElement.dataset.theme = theme
  const btn = document.querySelector('[data-theme-toggle]')
  if (!btn) return
  // 图标表示“点击后切到的目标”
  btn.innerHTML = theme === 'dark' ? SUN_ICON : MOON_ICON
  btn.setAttribute('aria-label', content?.nav?.themeToggle || 'Toggle theme')
}
function initializeTheme(content) {
  applyTheme(resolveInitialTheme(), content)
  const btn = document.querySelector('[data-theme-toggle]')
  btn?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    try { localStorage.setItem(THEME_KEY, next) } catch (e) {}
    applyTheme(next, content)
  })
}
function initializeNavToggle() {
  const nav = document.querySelector('.site-nav')
  const toggle = document.querySelector('[data-nav-toggle]')
  if (!nav || !toggle) return
  const close = () => { nav.classList.remove('is-open'); toggle.setAttribute('aria-expanded', 'false') }
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open')
    toggle.setAttribute('aria-expanded', String(open))
  })
  nav.querySelectorAll('.site-nav-links a').forEach((a) => a.addEventListener('click', close))
  window.addEventListener('resize', () => { if (window.innerWidth > 900) close() })
}
```
- [ ] 提交：`git commit -m "feat(website): theme toggle and mobile nav logic"`

---

## Task 5: 导航/Hero/外壳重构（main.js）

**Files:** `website/src/main.js`

- [ ] 删除 `renderBrandTagline`，替换 `renderTopbar`：
```js
function renderTopbar(activeKey, content) {
  return `
    <header class="site-nav">
      <div class="site-nav-inner">
        <a class="site-brand" href="#top">
          <span class="brand-mark">AW</span>
          <span>Arborweft</span>
        </a>
        <nav class="site-nav-links">
          <a href="#features">${content.nav.features}</a>
          <a href="#how-it-works">${content.nav.howItWorks}</a>
          <a href="#use-cases">${content.nav.useCases}</a>
          <a href="#download">${content.nav.download}</a>
        </nav>
        <div class="site-nav-actions">
          <button class="theme-toggle" data-theme-toggle type="button"></button>
          ${renderLanguageSwitch(activeKey)}
          <button class="nav-toggle" data-nav-toggle type="button" aria-expanded="false" aria-label="${content.nav.menu}">☰</button>
        </div>
      </div>
    </header>
  `
}
```
- [ ] 新增 `renderHero(content)`：
```js
function renderHero(content) {
  return `
    <section id="top" class="hero">
      <div class="hero-copy">
        <div class="eyebrow">${content.alphaBadge}</div>
        <h1>${content.headline}</h1>
        <p class="section-intro">${content.intro}</p>
        <p class="section-intro">${content.alphaCopy}</p>
        <div class="cta-row" id="primary-download-row">
          <span class="button-link primary disabled" aria-disabled="true">${content.primaryCtaLabel}</span>
        </div>
        <div class="meta-inline">
          <span id="version-pill" class="version-pill">${content.versionPrefix}: --</span>
        </div>
      </div>
      ${renderHeroMedia(content)}
    </section>
  `
}
```
- [ ] `renderHeroMedia` 的根 class 去掉 `hero-panel`：`class="hero-visual"`。
- [ ] 给 section 加锚点：`renderPrinciplesSection` 的 `<section>` 加 `id="features"`；`renderDemoStory` 加 `id="how-it-works"`；`renderScenarioStory` 加 `id="use-cases"`。
- [ ] `renderLocalizedPage` 重构：
```js
  app.innerHTML = `
    ${renderTopbar(pageKey === 'root' ? locale : pageKey, content)}
    <main class="site-main">
      ${renderHero(content)}
      <div class="site-container">
        ${renderWhySection(content)}
        ${renderPrinciplesSection(content)}
        ${renderDemoStory(content)}
        ${renderWorkflowSection(content)}
        ${renderScenarioStory(content)}
        ${renderAudienceSection(content)}
        ${renderStorySection(content)}
        <section id="download" class="section-stack sidebar-section">
          ${renderSectionLead(content.downloadSectionTitle, content.downloadSectionIntro)}
          <div class="downloads-layout">…（保持原有推荐/其他平台卡片结构，含 #recommended-*/#manual-targets）…</div>
        </section>
        ${renderInfoLists(content)}
        <div id="fallback-banner"></div>
        <p class="footer-note">…</p>
      </div>
    </main>
  `
  initializeTheme(content)
  initializeNavToggle()
  initializeStorytelling()
  hydrateReleaseState(locale)
```
- [ ] 删除旧的 `site-shell`/`content-layout` 包裹（保留 class 样式不影响）。
- [ ] 校验：`cd website && pnpm build`；`node --check website/src/main.js` 不适用（ESM）；用 build 验证。
- [ ] 提交：`git commit -m "feat(website): full-width nav, wide hero and anchor sections"`

---

## Task 6: 验证

- [ ] `cd website && pnpm test` → 10 passed。
- [ ] `cd website && pnpm build` → 成功。
- [ ] `cd website && pnpm dev` → 打开 `http://localhost:4173`（en/zh 与 `/`）：
  - 深色默认；切换浅色并刷新保持；导航 sticky、4 个锚点、窄屏菜单；
  - Hero 大标题 + 产品截图；下载/版本 pill 正常（无数据时 fallback 链接）；
  - demo 滚动、场景高亮、图片双击放大正常；无横向溢出。
- [ ] `grep -n "rgba(25[0-9]\|rgba(24[0-9]\|rgb(250\|rgb(248\|#fff" website/src/styles/site.css` 审计残留浅色。
- [ ] 提交（如有修补）：`git commit -m "chore(website): polish dark theme contrast"`

## Self-Review

- 覆盖 spec：导航/主题/Hero/锚点/响应式/token 化均有任务；DOM 钩子保持不变。
- 依赖顺序：1 文案 → 2 HTML → 3 CSS → 4 逻辑 → 5 外壳 → 6 验证。
- 命名一致：`THEME_KEY='arborweft-theme'`、`data-theme-toggle`、`data-nav-toggle`、`.site-container` 全篇一致。
