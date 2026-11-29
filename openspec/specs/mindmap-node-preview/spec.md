# mindmap-node-preview Specification

## Purpose

定义丰富（rich）显示模式下节点「正文预览」入口的图标与悬停光标。

## Requirements

### Requirement: 丰富模式正文预览入口使用矢量细线图标

节点处于丰富（rich）显示模式时，顶栏「正文预览」入口 SHALL 使用细线矢量图标，SHALL NOT 使用 emoji。

#### Scenario: 丰富模式渲染
- **WHEN** 节点以丰富模式渲染
- **THEN** 预览入口 SHALL 显示 `AlignLeft` 细线图标（12px）
- **AND** SHALL NOT 显示 `📄` emoji

### Requirement: 预览入口悬停光标不使用问号

鼠标悬停在正文预览入口时，光标 SHALL 为默认指针，SHALL NOT 显示问号（help）光标。

#### Scenario: 悬停预览入口
- **WHEN** 鼠标移到正文预览入口上
- **THEN** 光标 SHALL 为默认指针
- **AND** 停留约 1.2s SHALL 显示正文预览浮窗（行为不变）
