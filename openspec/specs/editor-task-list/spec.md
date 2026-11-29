# editor-task-list Specification

## Purpose

定义编辑器任务列表（`taskList` / `taskItem`）的 Tab 缩进与 Shift-Tab 提升行为，并保证既有 Tab 行为不变。

## Requirements

### Requirement: 任务项 Tab 缩进

光标位于任务项（`taskItem`）内时，按 Tab SHALL 执行缩进；若无法缩进，SHALL 消费按键且焦点 SHALL NOT 移到复选框。

#### Scenario: 有上一项可缩进
- **WHEN** 光标在任务项内且其上方存在同级任务项，按 Tab
- **THEN** 该任务项 SHALL 下沉为上一项的子任务

#### Scenario: 无法缩进（如第一项）
- **WHEN** 光标在任务项内但无法缩进，按 Tab
- **THEN** SHALL 消费按键（不把焦点交给复选框）
- **AND** 按段落惯例插入两个空格

### Requirement: 任务项 Shift-Tab 提升

光标位于嵌套任务项内时，按 Shift-Tab SHALL 将其提升一级。

#### Scenario: 提升嵌套任务项
- **WHEN** 光标在嵌套子任务内，按 Shift-Tab
- **THEN** 该任务项 SHALL 提升为上一级的同级任务

### Requirement: 保留既有 Tab 行为

表格单元格、普通列表项、段落与代码块的 Tab 行为 SHALL 保持不变。

#### Scenario: 表格与普通列表
- **WHEN** 光标在表格单元格或普通 `listItem` 内按 Tab
- **THEN** 行为与改动前一致（表格移到下一格；列表缩进由 ListKeymap 处理）
