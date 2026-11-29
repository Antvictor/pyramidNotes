# note-file-db-sync Specification

## Purpose

保证笔记的 SQLite 行与 `.md` 文件保持一致：新建/保存节点时写失败可感知、可回滚，不产生「文件在、DB 无」的幽灵节点。

## Requirements

### Requirement: 节点创建必须校验写库结果

新建节点时，渲染端 SHALL 校验写库结果；写库失败 SHALL NOT 乐观显示该节点，并 SHALL 向用户提示创建失败。

#### Scenario: 写库失败不产生幽灵节点
- **WHEN** 新建节点时数据库写入失败（`dbQuery` 返回 null）
- **THEN** 界面 SHALL NOT 显示该节点
- **AND** SHALL 提示「创建节点失败」

#### Scenario: 重试与复核
- **WHEN** 首次写库失败
- **THEN** SHALL 重试一次
- **AND** 若仍失败，SHALL 按 id 查询确认行是否已存在（并发对账可能已插入）

### Requirement: 文件写失败回滚数据库行

节点数据库行插入成功但 `.md` 文件写入失败时，系统 SHALL 回滚该数据库行，避免「库里有、文件无」的脏行。

#### Scenario: 文件写失败
- **WHEN** 新建节点时文件写入返回错误
- **THEN** 系统 SHALL 删除刚插入的数据库行
- **AND** SHALL 提示创建失败

### Requirement: 笔记文件原子写入

笔记文件写入 SHALL 采用原子写（写同目录临时文件后 rename 覆盖），临时文件 SHALL NOT 以 `.md` 结尾。

#### Scenario: 并发对账读取
- **WHEN** 后台对账在笔记保存期间扫描目录
- **THEN** 读取端 SHALL 只看到完整文件或旧文件，不出现半截内容
- **AND** 临时文件 SHALL NOT 被当作笔记

### Requirement: 打开失败时禁止覆盖

打开笔记文件失败（缺失 / 不可用）时，编辑器 SHALL 禁止保存，避免用空 YAML 覆盖原文件。

#### Scenario: openFile 失败
- **WHEN** 笔记文件打不开
- **THEN** 编辑器 SHALL 显示错误提示
- **AND** SHALL NOT 写入文件
