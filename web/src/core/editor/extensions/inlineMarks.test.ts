import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Code } from "@tiptap/extension-code";
import { Markdown } from "tiptap-markdown";
import { describe, expect, it } from "vitest";

import { MarkdownBold, MarkdownItalic, MarkdownCode, PasteMarkReset } from "./inlineMarks";

function makeEditor(content) {
  return new Editor({
    extensions: [
      StarterKit.configure({ code: false, codeBlock: false, hardBreak: false, bold: false, italic: false }),
      MarkdownBold,
      MarkdownItalic,
      MarkdownCode,
      PasteMarkReset,
      Markdown.configure({ html: false, tightLists: true, bulletListMarker: "-" }),
    ],
    content: content ?? "",
  });
}

// 逐字模拟真实输入（经过输入规则 handleTextInput）
function typeText(editor: Editor, text: string) {
  for (const char of text) {
    const { from, to } = editor.state.selection;
    const handled = editor.view.someProp("handleTextInput", (handler) =>
      handler(editor.view, from, to, char),
    );
    if (!handled) {
      editor.view.dispatch(editor.state.tr.insertText(char, from, to));
    }
  }
}

function marksOf(editor: Editor) {
  const nodes: { text: string; marks: string[] }[] = [];
  editor.state.doc.descendants((node) => {
    if (node.isText) nodes.push({ text: node.text || "", marks: node.marks.map((m) => m.type.name) });
    return true;
  });
  return nodes;
}

function textNode(editor: Editor, text: string) {
  return marksOf(editor).find((n) => n.text === text);
}

describe("InlineMarkInputRules: 紧贴文本也转换", () => {
  it("紧贴加粗 a**b** → b 加粗、星号消失", () => {
    const editor = makeEditor();
    editor.commands.focus();
    typeText(editor, "a**b**");
    expect(editor.state.doc.textContent).toBe("ab");
    expect(textNode(editor, "b")?.marks).toContain("bold");
    expect(editor.state.doc.textContent).not.toContain("*");
    editor.destroy();
  });

  it("中文紧贴斜体 中文*123* → 123 斜体、星号消失", () => {
    const editor = makeEditor();
    editor.commands.focus();
    typeText(editor, "中文*123*");
    expect(editor.state.doc.textContent).toBe("中文123");
    expect(textNode(editor, "123")?.marks).toContain("italic");
    editor.destroy();
  });
});

describe("InlineMarkInputRules: 加粗/斜体不互相误伤", () => {
  it("**粗** 只出加粗不出斜体", () => {
    const editor = makeEditor();
    editor.commands.focus();
    typeText(editor, "**粗**");
    expect(editor.state.doc.textContent).toBe("粗");
    const node = textNode(editor, "粗");
    expect(node?.marks).toContain("bold");
    expect(node?.marks).not.toContain("italic");
    editor.destroy();
  });

  it("未闭合的 **粗* 不触发斜体、保持原文", () => {
    const editor = makeEditor();
    editor.commands.focus();
    typeText(editor, "**粗*");
    expect(editor.state.doc.textContent).toBe("**粗*");
    expect(marksOf(editor).some((n) => n.marks.includes("italic"))).toBe(false);
    editor.destroy();
  });
});

describe("MarkdownCode: Backspace 不还原反引号", () => {
  it("`123` 成代码后 undoInputRule 不还原反引号", () => {
    const editor = makeEditor();
    editor.commands.focus();
    typeText(editor, "`123`");
    expect(editor.state.doc.textContent).toBe("123");
    expect(textNode(editor, "123")?.marks).toContain("code");

    // Backspace 的首个命令是 undoInputRule：原版 Code 的输入规则 undoable=true 时，
    // 它会把反引号还原（`` `123` ``）。这里应返回 false、文档不变（普通删字交给浏览器）。
    const restored = editor.commands.undoInputRule();
    expect(restored).toBe(false);
    expect(editor.state.doc.textContent).toBe("123");
    expect(editor.state.doc.textContent).not.toContain("`");
    editor.destroy();
  });

  it("对照：原版 Code（undoable=true）undoInputRule 会还原反引号", () => {
    const editor = new Editor({
      extensions: [
        StarterKit.configure({ code: false, codeBlock: false, hardBreak: false }),
        Code,
        Markdown.configure({ html: false, tightLists: true, bulletListMarker: "-" }),
      ],
      content: "",
    });
    editor.commands.focus();
    typeText(editor, "`123`");
    expect(editor.state.doc.textContent).toBe("123");
    const restored = editor.commands.undoInputRule();
    expect(restored).toBe(true);
    expect(editor.state.doc.textContent).toContain("`"); // 反引号被还原（即本次修复前的 bug）
    editor.destroy();
  });
});

describe("MarkdownCode: 右端边界输入不继承 code", () => {
  it("代码后继续输入 x → x 不是 code", () => {
    const editor = makeEditor();
    editor.commands.focus();
    typeText(editor, "`123`");
    typeText(editor, "x");
    expect(editor.state.doc.textContent).toBe("123x");
    expect(textNode(editor, "123")?.marks).toContain("code");
    expect(textNode(editor, "x")?.marks || []).not.toContain("code");
    editor.destroy();
  });
});

describe("MarkdownBold/Italic: 选区加粗后右侧输入不继承（inclusive:false）", () => {
  function doc(text: string) {
    return { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] };
  }

  it("选中加粗后，紧贴其后输入为普通字", () => {
    const editor = makeEditor(doc("abc"));
    editor.commands.selectAll();
    editor.commands.toggleBold();
    editor.commands.setTextSelection(editor.state.selection.to); // 折叠到 abc 之后
    typeText(editor, "d");
    expect(editor.state.doc.textContent).toBe("abcd");
    expect(textNode(editor, "abc")?.marks).toContain("bold");
    expect(textNode(editor, "d")?.marks || []).not.toContain("bold");
    editor.destroy();
  });
});

describe("快捷键加粗 == 手输 **（序列化一致，可移植 markdown）", () => {
  const doc = (text: string) => ({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });

  it("快捷键加粗 与 手输 **abc** 存盘 markdown 都是 **abc**", () => {
    const viaShortcut = makeEditor(doc("abc"));
    viaShortcut.commands.selectAll();
    viaShortcut.commands.toggleBold();
    const mdShortcut = viaShortcut.storage.markdown.getMarkdown();
    viaShortcut.destroy();

    const viaTyping = makeEditor();
    viaTyping.commands.focus();
    typeText(viaTyping, "**abc**");
    const mdTyping = viaTyping.storage.markdown.getMarkdown();
    viaTyping.destroy();

    expect(mdShortcut).toBe("**abc**");
    expect(mdTyping).toBe("**abc**");
    expect(mdShortcut).toBe(mdTyping);
  });
});
