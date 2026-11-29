# 修复：丰富模式图标/问号光标、tasks 插件 Tab、新建节点返回后消失 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修好三个用户反馈问题（丰富模式预览图标/问号光标、任务项 Tab 选中复选框、新建节点 Esc 后消失），并让 DB 写失败不再静默制造「文件在、脑图无」的幽灵节点。

**Architecture:** 前端按现有 `db.notes.*` 抽象增加「写入校验」；创建节点流程改为「校验写库 → 写文件 → 乐观显示」，任一失败即回滚并提示。主进程保持 `dbQuery` 写失败返回 null 的约定，但补齐可观测日志；文件写入改为原子写（临时文件 + rename）。

**Tech Stack:** React 19 / TipTap 3（`@tiptap/extension-list` 3.30）/ zustand / better-sqlite3（Electron 主进程）/ Vitest（web）/ node:test（electron）。

**基线：** 分支 `fix/rich-preview-task-tab-sync`（基于 `origin/main` `59038dd`）。

---

## Task 1: 丰富模式预览图标 + 去掉问号光标

**Files:**
- Modify: `web/src/pages/note/NodeCustom.jsx`（imports + 预览按钮，约 1-6 行、237-249 行）

- [ ] **Step 1: 引入 lucide 图标**

在 `web/src/pages/note/NodeCustom.jsx` 顶部 import 区（`import { CATEGORY_COLORS } ...` 之前）加：
```js
import { AlignLeft } from 'lucide-react'
```

- [ ] **Step 2: 替换按钮内容与光标**

把预览按钮（约 237-249 行）改为：
```jsx
          <button
            type="button"
            aria-label={t('mindMap.preview')}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseEnter={onPreviewEnter}
            onMouseLeave={onPreviewLeave}
            style={{
              border: 'none', background: 'transparent', cursor: 'default',
              padding: 0, lineHeight: 1, color: 'var(--text-secondary)',
            }}
          >
            <AlignLeft size={12} strokeWidth={2} aria-hidden />
          </button>
```
要点：删除 `📄`；`cursor: 'help'` → `'default'`（问号光标消失）；删除 `fontSize: 11`（图标尺寸交给 SVG）。

- [ ] **Step 3: 静态校验**

Run: `grep -n "📄\|cursor: 'help'" web/src/pages/note/NodeCustom.jsx`
Expected: 无输出。

- [ ] **Step 4: 提交**

```bash
git add web/src/pages/note/NodeCustom.jsx
git commit -m "fix(mindmap): use minimal line icon for rich-mode body preview"
```

---

## Task 2: 任务项 Tab 缩进 / Shift-Tab 提升，焦点不再落复选框

**Files:**
- Create: `web/src/core/editor/extensions/tabIndentation.test.ts`
- Modify: `web/src/core/editor/extensions/tabIndentation.ts`

- [ ] **Step 1: 写失败测试**

创建 `web/src/core/editor/extensions/tabIndentation.test.ts`：
```ts
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { describe, expect, it } from "vitest";

import { TabIndentation } from "./tabIndentation";

function taskDoc() {
  return {
    type: "doc",
    content: [
      {
        type: "taskList",
        content: ["a", "b"].map((text) => ({
          type: "taskItem",
          attrs: { checked: false },
          content: [{ type: "paragraph", content: [{ type: "text", text }] }],
        })),
      },
    ],
  };
}

function makeEditor() {
  return new Editor({
    extensions: [
      StarterKit.configure({ code: false, codeBlock: false, hardBreak: false }),
      TaskList,
      // 必须与 tasks 插件一致：nested 才会注册 Tab 快捷方式并允许子任务
      TaskItem.configure({ nested: true }),
      TabIndentation,
    ],
    content: taskDoc(),
  });
}

function placeInText(editor: Editor, text: string) {
  let pos = -1;
  editor.state.doc.descendants((node, p) => {
    if (pos >= 0) return false;
    if (node.isText && node.text === text) pos = p + 1;
    return true;
  });
  editor.commands.setTextSelection(pos);
}

function pressKey(editor: Editor, key: string, shiftKey = false) {
  const event = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
  return Boolean(editor.view.someProp("handleKeyDown", (h) => h(editor.view, event)));
}

describe("tabIndentation inside task items", () => {
  it("sinks the second task item under the first", () => {
    const editor = makeEditor();
    placeInText(editor, "b");
    expect(pressKey(editor, "Tab")).toBe(true);

    const list = editor.state.doc.firstChild!;
    expect(list.type.name).toBe("taskList");
    expect(list.childCount).toBe(1);
    const first = list.firstChild!;
    expect(first.type.name).toBe("taskItem");
    const nested = first.child(1);
    expect(nested.type.name).toBe("taskList");
    expect(nested.firstChild!.firstChild!.textContent).toBe("b");
    editor.destroy();
  });

  it("consumes Tab on the first item and never bubbles (no checkbox focus)", () => {
    const editor = makeEditor();
    placeInText(editor, "a");
    expect(pressKey(editor, "Tab")).toBe(true);
    // 缩不进时按段落惯例插入两个空格，结构仍是两个同级任务
    expect(editor.state.doc.textContent).toContain("a  ");
    expect(editor.state.doc.firstChild!.childCount).toBe(2);
    editor.destroy();
  });

  it("lifts a nested task item back with Shift-Tab", () => {
    const editor = makeEditor();
    placeInText(editor, "b");
    pressKey(editor, "Tab"); // 先下沉
    placeInText(editor, "b");
    expect(pressKey(editor, "Tab", true)).toBe(true);
    expect(editor.state.doc.firstChild!.childCount).toBe(2);
    editor.destroy();
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `pnpm --filter web exec vitest run src/core/editor/extensions/tabIndentation.test.ts`
Expected: FAIL（当前 `taskItem` 被排除，第一项 Tab 不被消费 / 第二项可能仍能 sink，但第一项用例失败）。

- [ ] **Step 3: 修改扩展**

把 `web/src/core/editor/extensions/tabIndentation.ts` 全文替换为：
```ts
import { Extension, type Editor } from "@tiptap/core";

// 表格 / 普通列表之外（段落、标题、代码块）没有 Tab 处理器时，Tab 会落到浏览器默认行为，
// 把焦点移出 contentEditable（光标消失）。这里兜底插入两个空格；Shift-Tab 仅阻止默认。
// priority 50 低于默认 100，让表格/列表的 Tab 先处理。
//
// taskItem 特殊：TaskItem(nested:true) 自带 Tab→sinkListItem，但只在「有上一项可缩进」时
// 返回 true；缩不进时焦点会跳到 NodeView 里的 checkbox。因此在 taskItem 内显式兜底，
// 无论 sink/lift 成败都 consume，保证焦点不丢。
function outsideTableOrList(editor: Editor) {
  return (
    !editor.isActive("tableCell") &&
    !editor.isActive("tableHeader") &&
    !editor.isActive("listItem")
  );
}

const inTaskItem = (editor: Editor) => editor.isActive("taskItem");

export const TabIndentation = Extension.create({
  name: "tabIndentation",
  priority: 50,
  addKeyboardShortcuts() {
    return {
      // 直接插字面文本：insertContent 会把纯空白内容当空串丢掉
      // （Tiptap CodeBlock 的 enableTabIndentation 正是因此失效）。
      Tab: ({ editor }: { editor: Editor }) => {
        if (inTaskItem(editor)) {
          const sunk = editor.chain().focus().sinkListItem("taskItem").run();
          if (!sunk) editor.view.dispatch(editor.state.tr.insertText("  "));
          return true;
        }
        if (!outsideTableOrList(editor)) return false;
        editor.view.dispatch(editor.state.tr.insertText("  "));
        return true;
      },
      "Shift-Tab": ({ editor }: { editor: Editor }) => {
        if (inTaskItem(editor)) {
          editor.chain().focus().liftListItem("taskItem").run();
          return true;
        }
        return outsideTableOrList(editor) ? true : false;
      },
    };
  },
});
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `pnpm --filter web exec vitest run src/core/editor/extensions/tabIndentation.test.ts`
Expected: PASS（3 tests）。

- [ ] **Step 5: 回归表格/段落 Tab**

Run: `pnpm --filter web exec vitest run src/core/editor/extensions/tableExtensions.test.ts`
Expected: PASS（原有「段落 Tab 插两空格 / 表格 Tab 移到下一格」不变）。

- [ ] **Step 6: 提交**

```bash
git add web/src/core/editor/extensions/tabIndentation.ts web/src/core/editor/extensions/tabIndentation.test.ts
git commit -m "fix(editor): indent task items on Tab and keep focus off the checkbox"
```

---

## Task 3: `db.notes.insertVerified`（写库校验 + 重试 + 按 id 复核）

**Files:**
- Modify: `web/src/pages/db/db.js`（`Table` 类，`insert` 之后）
- Test: `web/src/pages/db/db.test.js`

- [ ] **Step 1: 写失败测试**

在 `web/src/pages/db/db.test.js` 末尾追加：
```js
describe("db.notes.insertVerified", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns true when the first insert succeeds", async () => {
    const dbQuery = vi.fn().mockResolvedValue({ changes: 1 });
    vi.stubGlobal("window", { api: { dbQuery } });
    await expect(db.notes.insertVerified({ id: "x", name: "n" })).resolves.toBe(true);
    expect(dbQuery).toHaveBeenCalledTimes(1);
  });

  it("retries once and succeeds", async () => {
    const dbQuery = vi.fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ changes: 1 });
    vi.stubGlobal("window", { api: { dbQuery } });
    await expect(db.notes.insertVerified({ id: "x" })).resolves.toBe(true);
    expect(dbQuery).toHaveBeenCalledTimes(2);
  });

  it("treats an existing row as success after failed inserts", async () => {
    const dbQuery = vi.fn()
      .mockResolvedValueOnce(null)          // insert #1
      .mockResolvedValueOnce(null)          // insert #2
      .mockResolvedValueOnce([{ id: "x" }]); // select 复核
    vi.stubGlobal("window", { api: { dbQuery } });
    await expect(db.notes.insertVerified({ id: "x" })).resolves.toBe(true);
  });

  it("returns false when insert and verification both fail", async () => {
    const dbQuery = vi.fn().mockResolvedValue(null);
    vi.stubGlobal("window", { api: { dbQuery } });
    await expect(db.notes.insertVerified({ id: "x" })).resolves.toBe(false);
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `pnpm --filter web exec vitest run src/pages/db/db.test.js`
Expected: FAIL（`insertVerified is not a function`）。

- [ ] **Step 3: 实现**

在 `web/src/pages/db/db.js` 的 `Table` 类中，`async insert(data) { ... }` 之后加：
```js
    // 写库校验：dbQuery 写失败会返回 null（主进程 catch 后 return null）。
    // 失败重试一次；仍失败则按 id 复核（并发对账可能已插入同 id），都失败才返回 false。
    async insertVerified(data) {
        const res = await this.insert(data);
        if (res) return true;
        await new Promise((resolve) => setTimeout(resolve, 150));
        const retry = await this.insert(data);
        if (retry) return true;
        const rows = await this.select({ id: data.id });
        return Array.isArray(rows) && rows.length > 0;
    }
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `pnpm --filter web exec vitest run src/pages/db/db.test.js`
Expected: PASS（含新增 4 条）。

- [ ] **Step 5: 提交**

```bash
git add web/src/pages/db/db.js web/src/pages/db/db.test.js
git commit -m "feat(db): add insertVerified to detect silent write failures"
```

---

## Task 4: 脑图创建节点校验写库 + 失败提示 + i18n

**Files:**
- Modify: `web/src/pages/MindMap.jsx`（state、`insertNode`、`saveNode`、root 创建、渲染区）
- Modify: `web/src/components/ui/confirm-dialog.tsx`（新增 `hideCancel`）
- Modify: `web/src/i18n/resources/zh-CN.ts`、`web/src/i18n/resources/en.ts`（新增 `errors.nodeCreateFailed`）

- [ ] **Step 1: `ConfirmDialog` 支持仅提示**

`web/src/components/ui/confirm-dialog.tsx`：函数签名加 `hideCancel = false`，并把 `DialogFooter` 里的取消按钮包在条件里：
```jsx
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  message,
  confirmText,
  cancelText,
  onConfirm,
  onCancel,
  destructive = false,
  hideCancel = false,
}) {
```
```jsx
        <DialogFooter>
          {!hideCancel && (
            <Button variant="outline" onClick={onCancel}>
              {cancelText || t("common.cancel")}
            </Button>
          )}
          <Button
            variant={destructive ? "destructive" : "default"}
            onClick={onConfirm}
          >
            {confirmText || t("common.confirm")}
          </Button>
        </DialogFooter>
```

- [ ] **Step 2: i18n**

`web/src/i18n/resources/zh-CN.ts`：在 `common: { ... },` 之后新增：
```ts
  errors: {
    nodeCreateFailed: '创建节点失败，请重试。',
  },
```
`web/src/i18n/resources/en.ts`：在 `common: { ... },` 之后新增：
```ts
  errors: {
    nodeCreateFailed: 'Failed to create the node. Please try again.',
  },
```

- [ ] **Step 3: `MindMap.jsx` 状态**

在 `const [recoverTarget, setRecoverTarget] = useState(null);` 之后加：
```js
  const [createError, setCreateError] = useState(false);
```

- [ ] **Step 4: `insertNode` / `saveNode` 校验与回滚**

把 `insertNode` 中「写库 + 写文件 + addNote」这一段替换为（其余 reveal/center 逻辑保留原样）：
```js
      const inserted = await db.notes.insertVerified(newNodeDb);
      if (!inserted) {
        setCreateError(true);
        return;
      }
      const fileOk = await saveNode(newNodeDb);
      if (!fileOk) {
        // 文件写失败：回滚 DB 行，避免「库里有、文件无」的脏行
        await db.notes.delete({ id });
        setCreateError(true);
        return;
      }
      addNote(newNodeDb);
```
并把 `saveNode` 改为返回 boolean：
```js
  const saveNode = async (node) => {
    const yamlStr = { id: node.id, alias: "", title: node.name, left: node.left, top: node.top, sort: node.sort };
    const result = await window.api.saveFile(`${node.id}-${node.name}.md`, yamlStr, "", node.id);
    if (handleFileError(result)) return false;
    return true;
  }
```
说明：`insertNode` 里 `setVisible(false)`、`id/sort/newNodeDb` 构造、以及 `setSelectedNode/centerWhenRendered/reveal` 保持原顺序；只有「insert → saveNode → addNote」这段按上面改。

- [ ] **Step 5: root 创建等 fire-and-forget 写补 `.catch`**

在 `applyRows` 的建根分支（约 878 行）与 `displayedNotes` 的建根分支（约 1074/1080 行），把裸调用改为：
```js
        db.notes.insert(rootNode).catch(() => {});
```
```js
      db.notes.insert(newRoot).catch(() => {});
```
```js
          db.notes.update({ id: n.id }, { top: "1" }).catch(() => {});
```
（`promoteChildren` 里的 `db.notes.update` 同样补 `.catch(() => {})`。）

- [ ] **Step 6: 渲染错误提示**

在渲染区（`<ConfirmDialog open={!!recoverTarget} .../>` 之后）加：
```jsx
        <ConfirmDialog
          open={createError}
          title={t("errors.nodeCreateFailed")}
          message=""
          hideCancel
          confirmText={t("common.close")}
          onConfirm={() => setCreateError(false)}
          onCancel={() => setCreateError(false)}
          onOpenChange={(open) => { if (!open) setCreateError(false); }}
        />
```

- [ ] **Step 7: 校验**

Run: `pnpm --filter web exec vitest run src/i18n/resourceParity.test.ts`
Expected: PASS（zh/en 键集一致）。

- [ ] **Step 8: 提交**

```bash
git add web/src/pages/MindMap.jsx web/src/components/ui/confirm-dialog.tsx web/src/i18n/resources/zh-CN.ts web/src/i18n/resources/en.ts
git commit -m "fix(mindmap): verify node DB insert and surface failures"
```

---

## Task 5: 编辑器创建子节点校验 + `openFile` 错误守卫

**Files:**
- Modify: `web/src/pages/note/Node.jsx`
- Modify: `web/src/i18n/resources/zh-CN.ts`、`en.ts`（`editor.loadFailed`）

- [ ] **Step 1: i18n**

`zh-CN.ts` 的 `editor` 块加：
```ts
    loadFailed: '笔记文件打不开（可能被移动或暂不可用），已停止编辑以免覆盖原文件。',
```
`en.ts` 的 `editor` 块加：
```ts
    loadFailed: 'Could not open the note file (moved or temporarily unavailable). Editing is disabled to avoid overwriting it.',
```

- [ ] **Step 2: `Node.jsx` 增加 `loadError` 状态**

在 `const [showBacklinks, setShowBacklinks] = useState(true);` 之后加：
```js
  const [loadError, setLoadError] = useState(false);
```

- [ ] **Step 3: `loadFile` 处理 openFile 错误**

把 `loadFile` 里这一段：
```js
      // 2. 打开文件
      const { data: yamlData, content: markdownContent } = await window.api.openFile(fileName);
      if (cancelled) return;
      // const { data, content: markdownContent } = matter(content);
      setValue(markdownContent);
      setYamlValue(yamlData);
```
替换为：
```js
      // 2. 打开文件（失败时禁止编辑，避免用空 YAML 覆盖原文件）
      const res = await window.api.openFile(fileName);
      if (cancelled) return;
      if (!res || res.error || res.unavailable || res.data == null) {
        setLoadError(true);
        setReady(false);
        return;
      }
      setLoadError(false);
      setValue(res.content ?? "");
      setYamlValue(res.data);
```
并在 `loadFile` 开头 `setReady(false);` 之后加 `setLoadError(false);`。

- [ ] **Step 4: `saveFile` 守卫**

```js
  const saveFile = async (content) => {
    if (!fileName || loadError) return;
    setValue(content);
    await window.api.saveFile(fileName, yamlValue, content, id);
    setAllNodes((nodes) => nodes.map((node) => (
      node.id === id ? { ...node, content } : node
    )));
  }
```

- [ ] **Step 5: `createChildFromSelection` 校验**

把 `createChildFromSelection` 中：
```js
    await db.notes.insert(newNode);
    await window.api.saveFile(`${childId}-${safeName}.md`, yamlStr, content, childId);
    setAllNodes((nodes) => [...nodes, newNode]);
```
替换为：
```js
    const inserted = await db.notes.insertVerified(newNode);
    if (!inserted) {
      throw new Error("failed to insert child node");
    }
    const saveResult = await window.api.saveFile(`${childId}-${safeName}.md`, yamlStr, content, childId);
    if (saveResult && saveResult.error) {
      await db.notes.delete({ id: childId });
      throw new Error("failed to write child node file");
    }
    setAllNodes((nodes) => [...nodes, newNode]);
```

- [ ] **Step 6: 渲染错误面板**

把渲染处的：
```jsx
      {!ready || !pluginsReady ? loadingPane : (
```
改为：
```jsx
      {loadError ? (
        <div style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          textAlign: "center",
          color: "var(--text-secondary)",
        }}>
          {t("editor.loadFailed")}
        </div>
      ) : !ready || !pluginsReady ? loadingPane : (
```

- [ ] **Step 7: 校验**

Run: `pnpm --filter web exec vitest run src/i18n/resourceParity.test.ts`
Expected: PASS。

- [ ] **Step 8: 提交**

```bash
git add web/src/pages/note/Node.jsx web/src/i18n/resources/zh-CN.ts web/src/i18n/resources/en.ts
git commit -m "fix(editor): guard openFile failures and verify child-node writes"
```

---

## Task 6: 主进程写失败可观测

**Files:**
- Modify: `electron/db/db.cjs`（`dbQuery` handler，约 153-168 行）

- [ ] **Step 1: 调整 `dbQuery` 的日志**

把 handler 替换为：
```js
        ipcMain.handle('dbQuery', async (event, sql, params = []) => {
            const isSelect = typeof sql === 'string' && sql.trim().toUpperCase().startsWith('SELECT');
            try {
                // 对账期间挂起写入：避免「先写库、后写文件」的新节点被对账当作孤儿删除
                if (!isSelect) await waitForWriteGate();
                const stmt = db.prepare(sql);
                if (isSelect) {
                    return stmt.all(...params);
                } else {
                    return stmt.run(...params);
                }
            } catch (err) {
                if (isSelect) {
                    console.error('DB Error (read):', err);
                } else {
                    const preview = String(sql).replace(/\s+/g, ' ').slice(0, 160);
                    console.error('DB Error (write):', preview, err);
                }
                return null;
            }
        });
```
要点：`isSelect` 移到 try 外（原实现 catch 里引用它会 TDZ）；写失败日志带 SQL 摘要（不含参数/正文）。

- [ ] **Step 2: 语法校验**

Run: `node --check electron/db/db.cjs`
Expected: 无输出（通过）。

- [ ] **Step 3: 提交**

```bash
git add electron/db/db.cjs
git commit -m "chore(db): log write failures with SQL context"
```

---

## Task 7: 原子写（临时文件 + rename）

**Files:**
- Create: `electron/common/utils/atomicWrite.cjs`
- Create: `electron/common/utils/atomicWrite.test.cjs`
- Modify: `electron/source/noteRepository.cjs`（`writeNote`）
- Modify: `electron/nodes/noteSync.cjs`（`writeNoteTop`）

- [ ] **Step 1: 写测试**

创建 `electron/common/utils/atomicWrite.test.cjs`：
```cjs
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
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test electron/common/utils/atomicWrite.test.cjs`
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现工具**

创建 `electron/common/utils/atomicWrite.cjs`：
```cjs
'use strict';

// 原子写：先写同目录唯一临时文件，再 rename 覆盖目标。
// 目的：后台对账 scanNotes 与本进程写文件并发时，读端永远看不到半截内容。
// 临时文件名不以 .md 结尾，listFiles/scanNotes 不会把它当成笔记。
const fs = require('fs');

let counter = 0;
function nextTmp(filePath) {
  counter += 1;
  return `${filePath}.tmp-${process.pid}-${counter}`;
}

async function writeFileAtomic(filePath, data, encoding = 'utf-8') {
  const tmp = nextTmp(filePath);
  try {
    await fs.promises.writeFile(tmp, data, encoding);
    await fs.promises.rename(tmp, filePath);
  } catch (err) {
    try { await fs.promises.unlink(tmp); } catch { /* ignore */ }
    throw err;
  }
}

function writeFileAtomicSync(filePath, data, encoding = 'utf-8') {
  const tmp = nextTmp(filePath);
  try {
    fs.writeFileSync(tmp, data, encoding);
    fs.renameSync(tmp, filePath);
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    throw err;
  }
}

module.exports = { writeFileAtomic, writeFileAtomicSync };
```

- [ ] **Step 4: 接入 `writeNote`**

`electron/source/noteRepository.cjs`：顶部加
```js
const { writeFileAtomic } = require('../common/utils/atomicWrite.cjs');
```
把 `writeNote` 改为：
```js
async function writeNote(filePath, { yaml: yamlData, content }) {
  await writeFileAtomic(filePath, buildMarkdown(yamlData, content));
}
```

- [ ] **Step 5: 接入 `writeNoteTop`**

`electron/nodes/noteSync.cjs`：顶部加
```js
const { writeFileAtomicSync } = require('../common/utils/atomicWrite.cjs');
```
把 `writeNoteTop` 里的 `fs.writeFileSync(...)` 改为：
```js
  writeFileAtomicSync(filePath, `---\n${yaml.stringify(merged).trim()}\n---\n${parsed.content}`, 'utf-8');
```

- [ ] **Step 6: 运行测试**

Run: `node --test electron/common/utils/atomicWrite.test.cjs electron/nodes/source.test.cjs electron/nodes/noteSync.test.cjs`
Expected: PASS（含原有 source/noteSync 用例）。

- [ ] **Step 7: 提交**

```bash
git add electron/common/utils/atomicWrite.cjs electron/common/utils/atomicWrite.test.cjs electron/source/noteRepository.cjs electron/nodes/noteSync.cjs
git commit -m "fix(notes): write note files atomically to avoid partial reads"
```

---

## Task 8: 文档同步

**Files:**
- Modify: `web/src/pages/MINDMAP_VIEW.md`
- （按 harness-docs）新增/更新 `harness/` 子文档（gitignored）

- [ ] **Step 1: MINDMAP_VIEW.md 修复历史**

在「修复历史」顶部追加：
```md
- **2026-11-29**：新建节点「Esc 后消失、重启才回来」。
  根因：`dbQuery` 写失败静默返回 null，`insertNode` 不校验就乐观显示，导致「界面有、DB 无」；
  Esc 返回从 DB 重读即消失，重启由对账回灌文件才恢复。
  修复：`db.notes.insertVerified`（校验 + 重试 + 按 id 复核）+ 失败提示与回滚；文件写改原子写；
  `openFile` 失败禁止编辑，避免空 YAML 覆盖。**新增约束：写库必须校验结果，不能只看乐观 state。**
```

- [ ] **Step 2: 「禁忌」补一条**

在第 4 条附近追加：
```md
10. **不要「先 setState 乐观显示、再假设写库成功」**：`dbQuery` 写失败返回 null。
    新建/修改节点必须 `await db.notes.insertVerified(...)` 并处理 false；文件写失败要回滚 DB 行。
```

- [ ] **Step 3: harness（gitignored）**

按 harness-docs 新建/更新一个子文档，记录：`dbQuery` 写失败返回 null 的约定、`insertVerified` 的用途、原子写约定与临时文件命名规则；并在 `harness/0.总览.md` 索引登记。验证 `git check-ignore -v harness/0.总览.md` 命中。

- [ ] **Step 4: 提交（harness 不入库）**

```bash
git add web/src/pages/MINDMAP_VIEW.md
git commit -m "docs(mindmap): record node create write-failure fix"
```

---

## 最终验证

- [ ] Run: `pnpm --filter web test` — 期望全绿（含新增 tabIndentation、db.insertVerified、i18n parity）。
- [ ] Run: `node --test electron/common/utils/atomicWrite.test.cjs electron/nodes/source.test.cjs electron/nodes/noteSync.test.cjs` — 期望全绿。
- [ ] 手动 1：设置→「丰富」；节点右上角为细线 `AlignLeft`，hover 无问号光标，1.2s 出正文预览。
- [ ] 手动 2：输入 `- [ ] a`、`- [ ] b`；第二项 Tab 变子任务、Shift-Tab 提升；第一项 Tab 不选中复选框、光标不丢失。
- [ ] 手动 3：连续 10+ 次「右键新建 → 输入 → Esc」，节点均在。
- [ ] 手动 4：临时把 `dbQuery` 写分支改为直接 `return null`（或把存储目录设只读），新建节点应弹「创建节点失败」，且**不**出现 Esc 后消失的幽灵节点。
- [ ] 手动 5：只读目录/文件缺失时打开笔记，应显示「笔记文件打不开…」且原文件不被覆盖。

## 提交汇总

按 Task 顺序共 8 次提交，全部在 `fix/rich-preview-task-tab-sync` 分支。
