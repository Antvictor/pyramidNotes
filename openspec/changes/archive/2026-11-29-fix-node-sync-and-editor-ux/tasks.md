## 1. 丰富模式预览图标与光标

- [x] 1.1 `NodeCustom.jsx` 预览按钮用 `<AlignLeft size={12} strokeWidth={2} />` 替换 `📄`
- [x] 1.2 光标 `cursor: 'help'` 改为 `'default'`（去掉问号光标）

## 2. tasks 插件 Tab 缩进

- [x] 2.1 移除 `outsideTableOrList` 对 `taskItem` 的排除
- [x] 2.2 `taskItem` 内 Tab：`sinkListItem`，失败则 `tr.insertText("  ")`，始终 consume
- [x] 2.3 `taskItem` 内 Shift-Tab：`liftListItem`，始终 consume
- [x] 2.4 新增 `tabIndentation.test.ts`（嵌套 / 第一项 / 提升）

## 3. 新建节点写库一致性

- [x] 3.1 `db.js` 新增 `Table.insertVerified`（校验 + 重试 + 按 id 复核）+ 单测
- [x] 3.2 `MindMap.insertNode` 使用 `insertVerified`，失败提示且不乐观显示
- [x] 3.3 `saveNode` 返回 boolean；文件写失败回滚 DB 行
- [x] 3.4 `Node.createChildFromSelection` 同样校验并回滚
- [x] 3.5 root 创建等 fire-and-forget 写补 `.catch`
- [x] 3.6 错误提示 `ConfirmDialog(hideCancel)` + i18n `errors.nodeCreateFailed`

## 4. 原子写与 openFile 守卫

- [x] 4.1 新增 `electron/common/utils/atomicWrite.cjs`（async + sync）+ 单测
- [x] 4.2 `noteRepository.writeNote` 改用原子写
- [x] 4.3 `noteSync.writeNoteTop` 改用原子写
- [x] 4.4 `Node.jsx` 处理 `openFile` 失败，禁止保存覆盖；i18n `editor.loadFailed`
- [x] 4.5 `dbQuery` 写失败日志带 SQL 摘要

## 5. 验证与文档

- [x] 5.1 `pnpm --filter web test`（227 passed）
- [x] 5.2 electron `node --test`（35 passed）
- [x] 5.3 `vite build` 通过
- [x] 5.4 `MINDMAP_VIEW.md` 补修复历史与禁忌 12/13；harness 记录根因
- [x] 5.5 用户手动测试通过
