// 采集模式（dev-only）：由 PYRAMID_CAPTURE_MEDIA 触发，窗口加载后驱动截图。
// 不在正式运行路径上；electron-builder 的 files 已排除 capture/**。
const fs = require('fs')
const path = require('path')
const { screen } = require('electron')

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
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
  win.show()
  win.focus()
  await wait(120)
  const image = await win.webContents.capturePage()
  fs.writeFileSync(outPath, image.toPNG())
  console.log('captured', outPath)
}

module.exports = async function captureMedia({ win, app }) {
  const outRoot = process.env.PYRAMID_CAPTURE_OUT
  const lang = process.env.PYRAMID_CAPTURE_LANG || 'en'
  const editId = process.env.PYRAMID_CAPTURE_EDIT_ID || 'mem-1'
  const editName = process.env.PYRAMID_CAPTURE_EDIT_NAME || 'Spaced Repetition'
  if (!outRoot) throw new Error('PYRAMID_CAPTURE_OUT is required')
  fs.mkdirSync(path.join(outRoot, lang), { recursive: true })

  const { width: availW, height: availH } = screen.getPrimaryDisplay().workAreaSize
  let width = Math.min(2560, availW)
  let height = Math.round((width * 10) / 16)
  if (height > availH) {
    height = availH
    width = Math.round((height * 16) / 10)
  }
  win.setContentSize(width, height)
  await wait(500)
  console.log('capture size', width, height)

  const out = (view, theme) => path.join(outRoot, lang, `${lang}-${view}-${theme}.png`)
  const editorHash = `#/note/${encodeURIComponent(editId)}/${encodeURIComponent(editName)}`
  const query = lang === 'zh' ? '复习' : 'review'

  for (const theme of ['dark', 'light']) {
    // 每个主题先回首页并 reload：重置路由/搜索/右键浮层，并让地图在新尺寸下 fitView
    await evalJs(win, `location.hash = '#/'`).catch(() => {})
    await evalJs(win, 'location.reload()').catch(() => {})
    await wait(1500)
    const nodeCount = await waitForNodes(win, 5)
    if (!nodeCount) throw new Error(`demo nodes did not load (${theme})`)
    await evalJs(win, `document.documentElement.classList.toggle('dark', ${theme === 'dark'})`)
    await wait(400)

    // 1. Tree overview
    await evalJs(win, `location.hash = '#/'`)
    await wait(700)
    await waitFor(win, '.react-flow__node')
    await wait(400)
    await evalJs(win, `document.querySelector('.react-flow__controls-fitview')?.click() || true`)
    await wait(600)
    await capture(win, out('tree-overview', theme))

    // 2. Editor
    await evalJs(win, `location.hash = ${JSON.stringify(editorHash)}`)
    await waitFor(win, '.ProseMirror', 20000)
    await wait(800)
    await capture(win, out('editor-open-note', theme))

    // 3. Node operations (context menu)
    await evalJs(win, `location.hash = '#/'`)
    await wait(700)
    await waitFor(win, '.react-flow__node')
    await evalJs(win, `document.querySelector('.react-flow__controls-fitview')?.click() || true`)
    await wait(500)
    await evalJs(win, `(() => {
      const node = document.querySelector('.react-flow__node')
      if (!node) return false
      const rect = node.getBoundingClientRect()
      node.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
      }))
      return true
    })()`)
    await waitFor(win, '.context-menu', 5000)
    await wait(300)
    await capture(win, out('node-operations', theme))

    // 关闭右键菜单遮罩，再打开搜索
    await evalJs(win, `document.querySelector('.context-menu-mask')?.click() || true`)
    await wait(300)

    // 4. Full-text search
    await evalJs(win, `location.hash = '#/?search=1'`)
    await waitFor(win, 'input', 10000)
    await evalJs(win, `(() => {
      const tab = [...document.querySelectorAll('[role="tab"]')].find((el) => /全文|full/i.test(el.textContent || ''))
      if (!tab) return false
      const rect = tab.getBoundingClientRect()
      const opts = { bubbles: true, cancelable: true, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, button: 0 }
      tab.dispatchEvent(new PointerEvent('pointerdown', { ...opts, pointerId: 1, isPrimary: true }))
      tab.dispatchEvent(new MouseEvent('mousedown', opts))
      tab.dispatchEvent(new PointerEvent('pointerup', { ...opts, pointerId: 1, isPrimary: true }))
      tab.dispatchEvent(new MouseEvent('mouseup', opts))
      tab.dispatchEvent(new MouseEvent('click', opts))
      return true
    })()`)
    await wait(400)
    await evalJs(win, `(() => {
      const inputs = [...document.querySelectorAll('input')].filter((el) => el.offsetParent !== null)
      const input = inputs[inputs.length - 1]
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, ${JSON.stringify(query)})
      input.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    await wait(1500)
    await capture(win, out('search-fulltext', theme))
  }

  app.quit()
}
