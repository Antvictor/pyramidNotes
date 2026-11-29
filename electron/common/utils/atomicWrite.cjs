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
