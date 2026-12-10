import { Extension, markInputRule } from "@tiptap/core";
import { Bold } from "@tiptap/extension-bold";
import { Code } from "@tiptap/extension-code";
import { Italic } from "@tiptap/extension-italic";
import { Plugin, PluginKey } from "@tiptap/pm/state";

// —— A. 加粗/斜体：紧贴文本也转换 + 右边界输入不继承（inclusive:false）——
// 星号规则放宽：任意位置出现闭合 **…** / *…* 即转换（默认要求前导空白，导致
// 「a**b**、中文*123*」不转换）。斜体用 (?<!\*)…*(?!\*) 守卫避免吃掉加粗的 **。
// 下划线沿用默认（要求前导空白，避免 snake_case 误判）。
// inclusive:false → 选区加粗/斜体后，紧贴其右侧继续输入不再继承该 mark
//（等价 markdown：**粗**后面输入是普通字；也修掉「选中-加粗-后面继续输入仍粗」）。
const boldStar = /(\*\*(?!\s+\*\*)((?:[^*]+))\*\*(?!\s+\*\*))$/;
const italicStar = /(?<!\*)\*(?!\s+\*)((?:[^*]+))\*(?!\*)$/;
const boldUnderscore = /(?:^|\s)(__(?!\s+__)((?:[^_]+))__(?!\s+__))$/;
const italicUnderscore = /(?:^|\s)(_(?!\s+_)((?:[^_]+))_(?!\s+_))$/;

export const MarkdownBold = Bold.extend({
  inclusive: false,
  addInputRules() {
    return [
      markInputRule({ find: boldStar, type: this.type }),
      markInputRule({ find: boldUnderscore, type: this.type }),
    ];
  },
});

export const MarkdownItalic = Italic.extend({
  inclusive: false,
  addInputRules() {
    return [
      markInputRule({ find: italicStar, type: this.type }),
      markInputRule({ find: italicUnderscore, type: this.type }),
    ];
  },
});

// —— B. 粘贴后清除加粗/斜体/代码的「活动 mark」 ——
// 复制带 bold/italic/code 的内容粘贴后，光标停在 mark 末尾，继续输入会继承该 mark。
// 粘贴事务后把继承到的这三种 mark 从 storedMarks 剔除，使后续输入恢复普通字。
const pasteMarkResetKey = new PluginKey("pasteMarkReset");

export const PasteMarkReset = Extension.create({
  name: "pasteMarkReset",
  addProseMirrorPlugins() {
    let pasting = false;
    return [
      new Plugin({
        key: pasteMarkResetKey,
        props: {
          handleDOMEvents: {
            paste: () => {
              pasting = true;
              // 只覆盖本次同步粘贴：默认粘贴同步派发事务，setTimeout(0) 在其之后复位，
              // 不影响异步插入（如图片需 FileReader）。
              setTimeout(() => {
                pasting = false;
              }, 0);
              return false; // 不拦截，交给 ProseMirror 默认粘贴
            },
          },
        },
        appendTransaction: (transactions, _oldState, newState) => {
          if (!pasting) return null;
          if (!transactions.some((tr) => tr.docChanged)) return null;
          pasting = false;
          const { bold, italic, code } = newState.schema.marks;
          const kept = newState.selection.$from.marks().filter(
            (mark) => mark.type !== bold && mark.type !== italic && mark.type !== code,
          );
          const tr = newState.tr;
          tr.setStoredMarks(kept);
          return tr;
        },
      }),
    ];
  },
});

// —— C. 行内代码：Backspace 不再还原反引号 + 右端边界输入不继承 code ——
// 原版 Code 的输入规则在 Backspace 时会被 tiptap 的 undoInputRule 还原成反引号原文；
// 这里 undoable:false，Backspace 正常删字。inclusive:false 让光标紧贴行内代码右端时
// 输入不再继承 code（现象 B：删完再输入变代码）。
const codeInput = (text: string) => {
  const match = /`([^`]+)`(?!`)$/.exec(text);
  if (!match) return null;
  if (match.index > 0 && text[match.index - 1] === "`") return null;
  return { index: match.index, text: match[0], replaceWith: match[1] };
};

export const MarkdownCode = Code.extend({
  inclusive: false,
  addInputRules() {
    return [markInputRule({ find: codeInput, type: this.type, undoable: false })];
  },
});
