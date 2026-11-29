#!/usr/bin/env node
// 生成官网产品媒体：学习方法 demo × 深/浅主题 × 中英文。
// 需要 macOS GUI 会话；使用独立 userData 与临时 vault，不触碰真实设置/笔记。
import { createRequire } from 'node:module'
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const electronRequire = createRequire(path.join(root, 'electron', 'package.json'))
const electron = electronRequire('electron')
const tmp = path.join(os.tmpdir(), 'pn-capture')
const outRoot = path.join(root, 'website', 'assets', 'product-media')

fs.rmSync(tmp, { recursive: true, force: true })
for (const lang of ['zh', 'en']) {
  fs.cpSync(path.join(root, 'demo-data', lang), path.join(tmp, 'vault', lang), { recursive: true })
}

console.log('building web app…')
execFileSync('pnpm', ['--filter', 'web', 'exec', 'vite', 'build'], { cwd: root, stdio: 'inherit' })

const langs = [
  { key: 'zh', code: 'zh-CN', editId: 'mem-1', editName: '间隔重复' },
  { key: 'en', code: 'en', editId: 'mem-1', editName: 'Spaced Repetition' },
]

for (const lang of langs) {
  const userData = path.join(tmp, 'userdata', lang.key)
  fs.mkdirSync(userData, { recursive: true })
  fs.writeFileSync(path.join(userData, 'settings.json'), JSON.stringify({
    storagePath: path.join(tmp, 'vault', lang.key),
    language: lang.code,
    theme: 'dark',
    nodeDisplayMode: 'simple',
    nodeNameTruncate: false,
    nodeSpacing: 'normal',
    editorWidthMode: 'expanded',
    tutorialVersion: 999999,
  }, null, 2))

  console.log(`capturing ${lang.key}…`)
  await new Promise((resolve, reject) => {
    const child = spawn(electron, ['.'], {
      cwd: path.join(root, 'electron'),
      env: {
        ...process.env,
        PYRAMID_CAPTURE_USER_DATA: userData,
        PYRAMID_CAPTURE_MEDIA: '1',
        PYRAMID_CAPTURE_MODE: '1',
        PYRAMID_CAPTURE_LOAD_DIST: '1',
        PYRAMID_CAPTURE_OUT: outRoot,
        PYRAMID_CAPTURE_LANG: lang.key,
        PYRAMID_CAPTURE_EDIT_ID: lang.editId,
        PYRAMID_CAPTURE_EDIT_NAME: lang.editName,
      },
      stdio: 'inherit',
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`capture exit ${code}`))))
  })
}

const gifBuilder = path.join(root, 'scripts', 'build-product-story-gif.mjs')
for (const lang of langs) {
  for (const theme of ['dark', 'light']) {
    const base = path.join(outRoot, lang.key)
    const sources = ['tree-overview', 'editor-open-note', 'search-fulltext']
      .map((view) => path.join(base, `${lang.key}-${view}-${theme}.png`))
    const resized = sources.map((src) => {
      const out = src.replace(/\.png$/, '.gif-frame.png')
      execFileSync('sips', ['-Z', '1600', src, '--out', out], { stdio: 'ignore' })
      return out
    })
    const manifest = {
      output: path.join(base, `${lang.key}-workflow-open-edit-search-${theme}.gif`),
      frames: [
        { path: resized[0], delayMs: 1200 },
        { path: resized[1], delayMs: 1600 },
        { path: resized[2], delayMs: 1600 },
      ],
    }
    const manifestPath = path.join(tmp, `manifest-${lang.key}-${theme}.json`)
    fs.writeFileSync(manifestPath, JSON.stringify(manifest))
    execFileSync('node', [gifBuilder, manifestPath], { cwd: root, stdio: 'inherit' })
    for (const file of resized) fs.rmSync(file, { force: true })
  }
}

console.log('product media captured')
