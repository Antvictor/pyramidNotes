## Context

脑图**以 SQLite 为显示源**，`.md` 文件才是真源，两者由对账 `initNode → planReconcile` 同步。因此「新建节点 Esc 后消失、重启才出现」意味着 **DB 里没有这条（或读不出来），文件还在**。

排查确认的代码缺陷：

- `electron/db/db.cjs` 的 `dbQuery` 写失败时 `catch → return null`（静默）。
- `web/src/pages/db/db.js` 的 `db.notes.insert` 原样返回 null；`MindMap.insertNode` 不校验结果，继续 `saveNode`（写文件）+ `addNote`（乐观显示）。
- 结果「界面有、DB 无」：Esc 返回从 DB 重读 → 节点消失；`statusPoller`/重启对账扫到文件才补回。
- 旁因：`Node.jsx` 未处理 `openFile` 失败，`yamlValue` 为空时输入会以 `{}` frontmatter 覆盖文件；`noteRepository.writeNote` 非原子，后台对账可能读到半截内容。

## Goals / Non-Goals

**Goals:**
- 新建节点在写库失败时**不产生幽灵节点**，且用户能感知失败。
- 文件与 DB 写入保持一致；失败可回滚。
- 任务项 Tab 缩进不再把焦点交给复选框。
- 丰富模式预览入口的图标与光标符合简约风格。

**Non-Goals:**
- 不改变对账「不硬删」策略与 availability 状态机。
- 不新增自愈机制（依赖现有 `statusPoller` 发现「文件匹配不到行」后触发增量对账）。
- 不改表格、普通列表、段落/代码块的既有 Tab 行为。

## Decisions

### Decision 1: `insertVerified` 校验写库结果

`dbQuery` 写失败返回 null 是既有约定。新增 `Table.insertVerified(data)`：首次失败重试一次；仍失败则按 `id` 复核（并发对账可能已插入同 id）；全失败返回 `false`。`insertNode` / `createChildFromSelection` 使用它，失败则提示并**不**乐观显示。

### Decision 2: 文件写失败回滚 DB

`saveNode` 返回 boolean；文件写失败时 `db.notes.delete({ id })` 回滚刚插入的行，避免「库里有、文件无」。

### Decision 3: 原子写

新增 `electron/common/utils/atomicWrite.cjs`（async + sync）。先写同目录唯一临时文件（`${filePath}.tmp-${pid}-${counter}`，不以 `.md` 结尾），再 `rename` 覆盖。`writeNote` 与 `writeNoteTop` 统一使用。

### Decision 4: taskItem Tab 兜底

`TaskItem(nested:true)` 自带 `Tab → sinkListItem`，但只在「有上一项可缩进」时返回 true；缩不进时焦点会跳到 NodeView 的 `<input type=checkbox>`。`TabIndentation` 在 `taskItem` 内显式兜底，logical attempt sink/lift 后**始终返回 true**，缩不进时用 `tr.insertText("  ")`（不用会丢空白的 `insertContent`）。

## Risks / Trade-offs

- 写失败从静默改为可感知，可能暴露此前被掩盖的其它写失败 → 预期收益；所有 fire-and-forget 写补 `.catch`。
- 原子写需保证临时文件不被 `listFiles/scanNotes` 当作笔记 → 临时名不以 `.md` 结尾。
- `sinkListItem('taskItem')` 依赖 `nested: true`（tasks 插件已如此配置）。
