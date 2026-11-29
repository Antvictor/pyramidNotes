## Why

用户反馈三个问题：

1. 丰富（rich）模式下节点的「正文预览」按钮是 emoji `📄`，且悬停时 `cursor: help` 显示带问号的指针，不符合简约设计。
2. tasks 插件中，任务项按 Tab 想缩进，结果焦点跳到复选框。
3. 脑图右键/Ctrl+N 新建节点 → 输入内容 → Esc 返回后新节点**彻底消失**，重启后由对账回灌文件才恢复（偶发）。

## What Changes

- 丰富模式节点预览按钮改用 lucide `AlignLeft` 细线图标；光标改为默认指针（去掉问号帮助光标）。
- 编辑器 Tab 在 `taskItem` 内显式接管：能缩进则 `sinkListItem`，否则插入两个空格；Shift-Tab `liftListItem`；**始终消费按键**，焦点不再落到复选框。
- 新建节点写库改为 `insertVerified`（校验 + 重试 + 按 id 复核）；失败不乐观显示并提示；文件写失败回滚 DB 行。
- 笔记文件写入改原子写（临时文件 + rename），避免后台对账读到半截文件。
- `openFile` 失败时禁止编辑，避免用空 YAML 覆盖原文件。
- 主进程 DB 写失败日志带 SQL 摘要，便于定位。

## Capabilities

### New Capabilities
- `note-file-db-sync`：新建/保存节点时保证文件与 DB 一致；写失败可感知、可回滚、不产生「文件在、DB 无」的幽灵节点。
- `mindmap-node-preview`：丰富模式节点的正文预览入口图标与光标。
- `editor-task-list`：任务列表的 Tab 缩进 / Shift-Tab 提升行为。

### Modified Capabilities
- 无

## Impact

- 前端：`web/src/pages/note/NodeCustom.jsx`、`web/src/core/editor/extensions/tabIndentation.ts`、`web/src/pages/db/db.js`、`web/src/pages/MindMap.jsx`、`web/src/pages/note/Node.jsx`、`web/src/components/ui/confirm-dialog.tsx`、i18n。
- 主进程：`electron/db/db.cjs`、`electron/source/noteRepository.cjs`、`electron/nodes/noteSync.cjs`、新增 `electron/common/utils/atomicWrite.cjs`。
- 文档：`web/src/pages/MINDMAP_VIEW.md`。
