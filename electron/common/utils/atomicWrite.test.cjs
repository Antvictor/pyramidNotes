const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { writeFileAtomic, writeFileAtomicSync } = require('./atomicWrite.cjs');

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pn-atomic-'));

test('writeFileAtomic writes content and leaves no temp files', async () => {
  const dir = tmpDir();
  const file = path.join(dir, 'note.md');
  await writeFileAtomic(file, '---\nid: 1\n---\nhello');
  assert.equal(fs.readFileSync(file, 'utf-8'), '---\nid: 1\n---\nhello');
  assert.deepEqual(fs.readdirSync(dir), ['note.md']);
});

test('writeFileAtomic overwrites an existing file', async () => {
  const dir = tmpDir();
  const file = path.join(dir, 'note.md');
  fs.writeFileSync(file, 'old', 'utf-8');
  await writeFileAtomic(file, 'new');
  assert.equal(fs.readFileSync(file, 'utf-8'), 'new');
});

test('writeFileAtomicSync writes content and leaves no temp files', () => {
  const dir = tmpDir();
  const file = path.join(dir, 'note.md');
  writeFileAtomicSync(file, 'sync-body');
  assert.equal(fs.readFileSync(file, 'utf-8'), 'sync-body');
  assert.deepEqual(fs.readdirSync(dir), ['note.md']);
});
