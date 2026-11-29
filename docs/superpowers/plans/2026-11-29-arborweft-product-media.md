# 官网产品媒体：学习方法 demo + 深/浅色截图 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** 用「学习方法」双语 demo 重新截取深/浅色产品图与工作流 GIF，并让官网按主题显示对应素材。

**Architecture:** 新建 demo Markdown 库 → 通过环境变量门控的 Electron 采集模块（`capturePage`）按语言启动、按主题切 `html.dark`、截取 4 个视图 → Node 编排脚本合成深浅两套 GIF → 官网媒体改为 `srcDark/srcLight` + `applyTheme` 切换。

**Tech Stack:** Electron / 原生 JS / `pngjs` + `gifenc`（GIF 构建）/ 静态网站。

---

## Task 1: 学习方法 demo 库

**Files:** 新建 `demo-data/zh/*.md`、`demo-data/en/*.md`；更新 `demo-data/README.md`

- [ ] 中文 13 个节点（文件名 `{id}-{title}.md`）：
  - `1-学习方法.md`（`id:"1"`, `top:"0"`, `sort:0`）
  - `mem-记忆.md`（top `1`, sort 1）、`mem-1-间隔重复.md`（top `mem`, sort 1）、`mem-2-主动回忆.md`（top `mem`, sort 2）
  - `prac-练习.md`（top `1`, sort 2）、`prac-1-刻意练习.md`、`prac-2-交错练习.md`
  - `input-输入.md`（top `1`, sort 3）、`input-1-阅读理解.md`、`input-2-笔记方法.md`
  - `review-复习.md`（top `1`, sort 4）、`review-1-周复习.md`、`review-2-考试准备.md`
- [ ] 英文同名 13 个节点（id 相同，title 英文）：`Learning Methods / Memory / Spaced Repetition / Active Recall / Practice / Deliberate Practice / Interleaving / Input / Reading / Note-taking / Review / Weekly Review / Exam Prep`。
- [ ] YAML 统一：
```md
---
id: "mem-1"
title: "间隔重复"
top: "mem"
left: ""
sort: 1
---
# 间隔重复

间隔重复把复习安排在学习即将遗忘时，用更少的次数保持长期记忆。

## 怎么做
- 第一次复习：当天
- 第二次：第 2 天
- 第三次：第 4 天
- 之后按 1、2、4、7、15 天递增

> 关键不是重复次数，而是复习时机。

| 间隔 | 适合内容 |
| --- | --- |
| 1 天 | 新概念 |
| 7 天 | 章节复习 |
```
- [ ] 其余叶子 1–2 段 + 列表；分类节点 1 段 + 子项列表；确保含“复习/记忆/间隔”（en: review/memory/spaced）等全文搜索关键词。
- [ ] 更新 `demo-data/README.md`：说明学习方法 zh/en 数据集、目录结构、编辑页目标 `mem-1`。
- [ ] 验证文件数：`find demo-data -name '*.md' | wc -l` → 26 + README。

---

## Task 2: GIF 构建依赖

**Files:** 根 `package.json`

- [ ] `pnpm add -Dw pngjs gifenc`
- [ ] 验证：`node -e "for (const p of ['pngjs','gifenc']) console.log(p, require.resolve(p))"`
- [ ] 提交：`chore: add pngjs and gifenc for product media GIFs`

---

## Task 3: 采集模块（Electron，dev-only）

**Files:** `electron/main.cjs`、`electron/window/window.cjs`、`electron/package.json`、新建 `electron/capture/captureMedia.cjs`

- [ ] `electron/main.cjs` 顶部（`app` 引入后）：
```js
if (process.env.PYRAMID_CAPTURE_USER_DATA) {
  app.setPath('userData', process.env.PYRAMID_CAPTURE_USER_DATA)
}
```
- [ ] `electron/main.cjs` 在 `runReconcile(...)` 之后：
```js
if (process.env.PYRAMID_CAPTURE_MEDIA) {
  mainWindow.webContents.once('did-finish-load', () => {
    require('./capture/captureMedia.cjs')({ win: mainWindow, app })
      .catch((error) => { console.error('capture failed:', error); app.exit(1) })
  })
}
```
- [ ] `electron/window/window.cjs`：
```js
if (app.isPackaged || process.env.PYRAMID_CAPTURE_LOAD_DIST) {
  win.loadFile(path.join(__dirname, "../dist/index.html"));
} else { /* 原 dev server 分支 */ }
```
- [ ] `electron/package.json` 的 `build.files` 数组追加 `"!capture/**"`。
- [ ] 新建 `electron/capture/captureMedia.cjs`（核心实现）：
```js
const fs = require('fs')
const path = require('path')
const { screen } = require('electron')

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const evalJs = (win, code) => win.webContents.executeJavaScript(code, true)

async function waitFor(win, selector, timeoutMs = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const ok = await evalJs(win, `Boolean(document.querySelector(${JSON.stringify(selector)}))`).catch(() => false)
    if (ok) return true
    await wait(200)
  }
  return false
}

async function waitForNodes(win, min = 5, timeoutMs = 20000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const count = await evalJs(win, `document.querySelectorAll('.react-flow__node').length`).catch(() => 0)
    if (count >= min) return count
    await wait(300)
  }
  return 0
}

async function capture(win, outPath) {
  const image = await win.webContents.capturePage()
  fs.writeFileSync(outPath, image.toPNG())
  console.log('captured', outPath)
}

module.exports = async function captureMedia({ win, app }) {
  const outRoot = process.env.PYRAMID_CAPTURE_OUT
  const lang = process.env.PYRAMID_CAPTURE_LANG || 'en'
  const editId = process.env.PYRAMID_CAPTURE_EDIT_ID || 'mem-1'
  const editName = process.env.PYRAMID_CAPTURE_EDIT_NAME || 'Spaced Repetition'
  if (!outRoot) throw new Error('PYRAMID_CAPTURE_OUT required')
  fs.mkdirSync(path.join(outRoot, lang), { recursive: true })

  const { width: availW, height: availH } = screen.getPrimaryDisplay().workAreaSize
  let width = Math.min(2560, availW)
  let height = Math.round(width * 10 / 16)
  if (height > availH) { height = availH; width = Math.round(height * 16 / 10) }
  win.setContentSize(width, height)
  await wait(500)
  console.log('capture size', width, height)

  if (!(await waitForNodes(win, 5))) throw new Error('demo nodes did not load')
  const out = (view, theme) => path.join(outRoot, lang, `${lang}-${view}-${theme}.png`)

  for (const theme of ['dark', 'light']) {
    await evalJs(win, `document.documentElement.classList.toggle('dark', ${theme === 'dark'})`)
    await wait(400)

    await evalJs(win, `location.hash = '#/'`)
    await wait(700); await waitFor(win, '.react-flow__node'); await wait(500)
    await capture(win, out('tree-overview', theme))

    await evalJs(win, `location.hash = '#/note/${encodeURIComponent(editId)}/${encodeURIComponent(editName)}'`)
    await waitFor(win, '.ProseMirror', 20000); await wait(800)
    await capture(win, out('editor-open-note', theme))

    await evalJs(win, `location.hash = '#/?search=1'`)
    await waitFor(win, 'input', 10000)
    await evalJs(win, `(() => { const t = [...document.querySelectorAll('[role="tab"]')].find(x => /全文|full/i.test(x.textContent || '')); t?.click(); return true })()`)
    await wait(300)
    await evalJs(win, `(() => {
      const inputs = [...document.querySelectorAll('input')].filter(i => i.offsetParent !== null)
      const input = inputs[inputs.length - 1]
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, ${JSON.stringify(lang === 'zh' ? '复习' : 'review')})
      input.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    await wait(1200)
    await capture(win, out('search-fulltext', theme))

    await evalJs(win, `location.hash = '#/'`)
    await wait(700); await waitFor(win, '.react-flow__node')
    await evalJs(win, `(() => {
      const node = document.querySelector('.react-flow__node')
      if (!node) return false
      const r = node.getBoundingClientRect()
      node.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }))
      return true
    })()`)
    await waitFor(win, '.context-menu', 5000); await wait(300)
    await capture(win, out('node-operations', theme))
  }

  app.quit()
}
```
- [ ] 提交：`feat(capture): env-gated product media capture harness`

---

## Task 4: 编排脚本

**Files:** 新建 `scripts/capture-product-media.mjs`

- [ ] 实现（要点）：
```js
import { createRequire } from 'node:module'
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const electron = require('electron')
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tmp = path.join(os.tmpdir(), 'pn-capture')
fs.rmSync(tmp, { recursive: true, force: true })

for (const lang of ['zh', 'en']) {
  fs.cpSync(path.join(root, 'demo-data', lang), path.join(tmp, 'vault', lang), { recursive: true })
}

execFileSync('pnpm', ['--filter', 'web', 'exec', 'vite', 'build'], { cwd: root, stdio: 'inherit' })

const langs = [
  { key: 'zh', code: 'zh-CN', editId: 'mem-1', editName: '间隔重复' },
  { key: 'en', code: 'en', editId: 'mem-1', editName: 'Spaced Repetition' },
]

for (const l of langs) {
  const userData = path.join(tmp, 'userdata', l.key)
  fs.mkdirSync(userData, { recursive: true })
  fs.writeFileSync(path.join(userData, 'settings.json'), JSON.stringify({
    storagePath: path.join(tmp, 'vault', l.key),
    language: l.code, theme: 'dark', nodeDisplayMode: 'simple',
    nodeNameTruncate: false, nodeSpacing: 'normal',
  }, null, 2))

  await new Promise((resolve, reject) => {
    const child = spawn(electron, ['.'], {
      cwd: path.join(root, 'electron'),
      env: {
        ...process.env,
        PYRAMID_CAPTURE_USER_DATA: userData,
        PYRAMID_CAPTURE_MEDIA: '1',
        PYRAMID_CAPTURE_LOAD_DIST: '1',
        PYRAMID_CAPTURE_OUT: path.join(root, 'website/assets/product-media'),
        PYRAMID_CAPTURE_LANG: l.key,
        PYRAMID_CAPTURE_EDIT_ID: l.editId,
        PYRAMID_CAPTURE_EDIT_NAME: l.editName,
      },
      stdio: 'inherit',
    })
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`capture exit ${code}`)))
  })
}

const gifBuilder = path.join(root, 'scripts/build-product-story-gif.mjs')
for (const l of langs) {
  for (const theme of ['dark', 'light']) {
    const base = path.join(root, 'website/assets/product-media', l.key)
    const sources = ['tree-overview', 'editor-open-note', 'search-fulltext']
      .map((view) => path.join(base, `${l.key}-${view}-${theme}.png`))
    const resized = sources.map((src) => {
      const out = src.replace(/\.png$/, '.gif-frame.png')
      execFileSync('sips', ['-Z', '1600', src, '--out', out], { stdio: 'ignore' })
      return out
    })
    const manifest = {
      output: path.join(base, `${l.key}-workflow-open-edit-search-${theme}.gif`),
      frames: [
        { path: resized[0], delayMs: 1200 },
        { path: resized[1], delayMs: 1600 },
        { path: resized[2], delayMs: 1600 },
      ],
    }
    const manifestPath = path.join(tmp, `manifest-${l.key}-${theme}.json`)
    fs.writeFileSync(manifestPath, JSON.stringify(manifest))
    execFileSync('node', [gifBuilder, manifestPath], { cwd: root, stdio: 'inherit' })
    for (const f of resized) fs.rmSync(f, { force: true })
  }
}
console.log('product media captured')
```
- [ ] 提交：`feat(capture): orchestrate learning-methods media capture`

---

## Task 5: 生成素材

- [ ] `node scripts/capture-product-media.mjs`（需要 macOS GUI 会话）
- [ ] 检查产出（每语言）：4 视图 × 2 主题 = 8 PNG + 2 GIF；总计 16 PNG + 4 GIF。
- [ ] `sips -g pixelWidth -g pixelHeight` 抽查尺寸；日志确认实际窗口尺寸与 `captured` 输出。
- [ ] 若失败：先只跑树/编辑器（停掉搜索/右键步骤）定位；再逐步恢复。

---

## Task 6: 官网主题感知媒体

**Files:** `website/src/content/siteContent.js`、`website/src/main.js`、`website/src/styles/site.css`；删除旧媒体

- [ ] `siteContent`：
  - `demoSteps[*]` 的 `src` → `srcDark: 'assets/product-media/{lang}/{lang}-{view}-dark.png'`、`srcLight: '...-light.png'`。
  - `media.workflow` 的 `gifSrc` → `gifSrcDark` / `gifSrcLight`。
- [ ] `main.js`：
  - `renderStoryMedia`：
    ```js
    const dark = resolveMediaPath(media.srcDark || media.src)
    const light = resolveMediaPath(media.srcLight || media.src)
    const initial = resolveInitialTheme() === 'dark' ? dark : light
    return `<img src="${initial}" data-media-dark="${dark}" data-media-light="${light}" ... />`
    ```
  - `renderHeroMedia`：用 `media.workflow.gifSrcDark/gifSrcLight`（同样 data 属性 + 初始主题）。
  - `applyTheme(theme, content)` 末尾：
    ```js
    document.querySelectorAll('img[data-media-dark][data-media-light]').forEach((img) => {
      const next = theme === 'dark' ? img.dataset.mediaDark : img.dataset.mediaLight
      if (next && img.getAttribute('src') !== next) img.setAttribute('src', next)
    })
    ```
- [ ] CSS：移除上一轮为旧 GIF 加的 `.hero-media-frame { aspect-ratio: 2040 / 1856 }` 覆盖（恢复 16/10）；必要时移除 `.hero-media-frame img { object-fit: contain }`。
- [ ] 删除旧媒体：`website/assets/product-media/{en,zh}/*-desktop.png`、`*-open-edit-search.gif`（确认新素材已被引用后再删）。
- [ ] 提交：`feat(website): theme-aware product media`

---

## Task 7: 验证

- [ ] `cd website && pnpm test`、`pnpm build` → 通过。
- [ ] `pnpm dev` 手动：
  - 深色默认显示深色图/深色 GIF；切浅色后 4 张演示图与 Hero GIF 同步切换；刷新保持。
  - en/zh 两套页面均正确；图片无裁切/拉伸；Hero 动图比例正常。
  - 学习方法的树与正文截图清晰可读。
- [ ] 提交（修补）：`chore(website): polish themed media`

## Self-Review

- 覆盖 spec：demo 库、依赖、采集模块、编排、素材生成、主题感知、验证均有任务。
- 依赖顺序：1/2 → 3 → 4 → 5 → 6 → 7。
- 命名一致：`PYRAMID_CAPTURE_*`、`{lang}-{view}-{theme}.png`、`gifSrcDark/gifSrcLight`、`srcDark/srcLight`。
- 采集模块从正式包排除（`!capture/**`）。
