# Demo Data for Arborweft

Bilingual demo workspaces for Arborweft, used for screenshots and manual testing.

## Contents

| Directory | Language | Theme | Nodes |
|-----------|----------|-------|-------|
| `zh/` | 简体中文 | 学习方法 | 13 |
| `en/` | English | Learning Methods | 13 |

## Use in Arborweft

1. Copy the dataset you want to a folder outside the repo (the app creates `.data` in the storage folder):
   ```bash
   cp -R demo-data/zh /tmp/arborweft-demo-zh
   cp -R demo-data/en /tmp/arborweft-demo-en
   ```
2. Open Arborweft → **Settings → Data storage → Change**, and choose that folder.
3. The app reloads and imports the Markdown notes.

The screenshot pipeline (`scripts/capture-product-media.mjs`) copies these datasets to a temp folder automatically.

## Structure

### 中文（学习方法）

```
学习方法
├── 记忆
│   ├── 间隔重复
│   └── 主动回忆
├── 练习
│   ├── 刻意练习
│   └── 交错练习
├── 输入
│   ├── 阅读理解
│   └── 笔记方法
└── 复习
    ├── 周复习
    └── 考试准备
```

### English (Learning Methods)

```
Learning Methods
├── Memory
│   ├── Spaced Repetition
│   └── Active Recall
├── Practice
│   ├── Deliberate Practice
│   └── Interleaving
├── Input
│   ├── Reading
│   └── Note-taking
└── Review
    ├── Weekly Review
    └── Exam Prep
```

## Editor target for media capture

`mem-1` (`间隔重复` / `Spaced Repetition`) contains headings, a bullet list, a blockquote and a table, and is used for the editor screenshot.

## Verification

- [ ] App loads all 13 nodes and the parent-child relationships are correct
- [ ] Full-text search finds `复习` / `review` with snippets
- [ ] Node context menu works (right-click a node)
- [ ] Double-clicking `mem-1` opens the Markdown editor with headings, list, quote and table
