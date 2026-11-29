import test from 'node:test'
import assert from 'node:assert/strict'

import { joinBasePath, localizedPath, resolveBasePath } from './basePath.js'

globalThis.window = { location: { pathname: '/' } }

test('joinBasePath supports root and project paths', () => {
  assert.equal(joinBasePath('/', 'zh/'), '/zh/')
  assert.equal(joinBasePath('/pyramidNotes/', 'zh/'), '/pyramidNotes/zh/')
})

test('localizedPath builds root and localized URLs', () => {
  assert.equal(localizedPath('/pyramidNotes/', 'root'), '/pyramidNotes/')
  assert.equal(localizedPath('/pyramidNotes/', 'en'), '/pyramidNotes/en/')
  assert.equal(localizedPath('/pyramidNotes/', 'zh'), '/pyramidNotes/zh/')
  assert.equal(localizedPath('/pyramidNotes/', 'zh', 'use-cases'), '/pyramidNotes/zh/use-cases/')
})

test('resolveBasePath detects root and project-path hosting', () => {
  assert.equal(resolveBasePath('/pyramidNotes/'), '/pyramidNotes/')
  assert.equal(resolveBasePath('/zh/'), '/')
})

test('resolveBasePath derives base from locale segment on subpages', () => {
  assert.equal(resolveBasePath('/pyramidNotes/en/features/'), '/pyramidNotes/')
  assert.equal(resolveBasePath('/pyramidNotes/zh/use-cases/'), '/pyramidNotes/')
  assert.equal(resolveBasePath('/pyramidNotes/en/features/index.html'), '/pyramidNotes/')
})

test('resolveBasePath ignores the legacy second argument', () => {
  assert.equal(resolveBasePath('/pyramidNotes/', 'root'), '/pyramidNotes/')
  assert.equal(resolveBasePath('/pyramidNotes/en/', 'en'), '/pyramidNotes/')
  assert.equal(resolveBasePath('/zh/', 'zh'), '/')
})
