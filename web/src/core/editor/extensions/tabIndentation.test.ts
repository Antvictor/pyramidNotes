import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { describe, expect, it } from "vitest";

import { TabIndentation } from "./tabIndentation";

function taskDoc() {
  return {
    type: "doc",
    content: [
      {
        type: "taskList",
        content: ["a", "b"].map((text) => ({
          type: "taskItem",
          attrs: { checked: false },
          content: [{ type: "paragraph", content: [{ type: "text", text }] }],
        })),
      },
    ],
  };
}

function makeEditor() {
  return new Editor({
    extensions: [
      StarterKit.configure({ code: false, codeBlock: false, hardBreak: false }),
      TaskList,
      // 必须与 tasks 插件一致：nested 才会注册 Tab 快捷方式并允许子任务
      TaskItem.configure({ nested: true }),
      TabIndentation,
    ],
    content: taskDoc(),
  });
}

function bulletDoc() {
  return {
    type: "doc",
    content: [
      {
        type: "bulletList",
        content: ["a", "b"].map((text) => ({
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text }] }],
        })),
      },
    ],
  };
}

function makeBulletEditor() {
  return new Editor({
    extensions: [
      StarterKit.configure({ code: false, codeBlock: false, hardBreak: false }),
      TabIndentation,
    ],
    content: bulletDoc(),
  });
}

function placeInText(editor: Editor, text: string) {
  let pos = -1;
  editor.state.doc.descendants((node, p) => {
    if (pos >= 0) return false;
    if (node.isText && node.text === text) pos = p + 1;
    return true;
  });
  editor.commands.setTextSelection(pos);
}

function pressKey(editor: Editor, key: string, shiftKey = false) {
  const event = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
  return Boolean(editor.view.someProp("handleKeyDown", (h) => h(editor.view, event)));
}

describe("tabIndentation inside task items", () => {
  it("sinks the second task item under the first", () => {
    const editor = makeEditor();
    placeInText(editor, "b");
    expect(pressKey(editor, "Tab")).toBe(true);

    const list = editor.state.doc.firstChild!;
    expect(list.type.name).toBe("taskList");
    expect(list.childCount).toBe(1);
    const first = list.firstChild!;
    expect(first.type.name).toBe("taskItem");
    const nested = first.child(1);
    expect(nested.type.name).toBe("taskList");
    expect(nested.firstChild!.firstChild!.textContent).toBe("b");
    editor.destroy();
  });

  it("consumes Tab on the first item and never bubbles (no checkbox focus)", () => {
    const editor = makeEditor();
    placeInText(editor, "a");
    expect(pressKey(editor, "Tab")).toBe(true);
    // 缩不进时按段落惯例插入两个空格，结构仍是两个同级任务
    expect(editor.state.doc.textContent).toContain("a  ");
    expect(editor.state.doc.firstChild!.childCount).toBe(2);
    editor.destroy();
  });

  it("lifts a nested task item back with Shift-Tab", () => {
    const editor = makeEditor();
    placeInText(editor, "b");
    pressKey(editor, "Tab"); // 先下沉
    placeInText(editor, "b");
    expect(pressKey(editor, "Tab", true)).toBe(true);
    expect(editor.state.doc.firstChild!.childCount).toBe(2);
    editor.destroy();
  });
});

describe("tabIndentation inside plain lists", () => {
  it("sinks the second list item under the first", () => {
    const editor = makeBulletEditor();
    placeInText(editor, "b");
    expect(pressKey(editor, "Tab")).toBe(true);

    const list = editor.state.doc.firstChild!;
    expect(list.type.name).toBe("bulletList");
    expect(list.childCount).toBe(1);
    const first = list.firstChild!;
    expect(first.type.name).toBe("listItem");
    const nested = first.child(1);
    expect(nested.type.name).toBe("bulletList");
    expect(nested.firstChild!.firstChild!.textContent).toBe("b");
    editor.destroy();
  });

  it("consumes Tab on the first item without changing structure (focus stays)", () => {
    const editor = makeBulletEditor();
    placeInText(editor, "a");
    // 首项无法缩进：仍须被消费，否则焦点会落到浏览器/侧边栏
    expect(pressKey(editor, "Tab")).toBe(true);

    const list = editor.state.doc.firstChild!;
    expect(list.childCount).toBe(2); // 仍是两个同级项
    expect(editor.state.doc.textContent).toBe("ab"); // 未插入多余空格
    editor.destroy();
  });
});
