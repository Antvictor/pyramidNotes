import { Extension, type Editor } from "@tiptap/core";

// 表格 / 普通列表之外（段落、标题、代码块）没有 Tab 处理器时，Tab 会落到浏览器默认行为，
// 把焦点移出 contentEditable（光标消失）。这里兜底插入两个空格；Shift-Tab 仅阻止默认。
// priority 50 低于默认 100，让表格/列表的 Tab 先处理。
//
// 普通列表：ListKeymap 的 Tab→sinkListItem 只在成功时消费；首个列表项或已无法更深时
// sink 失败返回 false，若不兜底，Tab 会落到浏览器默认把焦点移到侧边栏按钮（光标消失）。
// 故普通 listItem 的 Tab 无论成败都 consume（能缩进时 ListKeymap 已先处理）。
//
// taskItem 特殊：TaskItem(nested:true) 自带 Tab→sinkListItem，但只在「有上一项可缩进」时
// 返回 true；缩不进时焦点会跳到 NodeView 里的 checkbox。因此在 taskItem 内显式兜底，
// 无论 sink/lift 成败都 consume，保证焦点不丢。
function outsideTableOrList(editor: Editor) {
  return (
    !editor.isActive("tableCell") &&
    !editor.isActive("tableHeader") &&
    !editor.isActive("listItem")
  );
}

const inTaskItem = (editor: Editor) => editor.isActive("taskItem");

export const TabIndentation = Extension.create({
  name: "tabIndentation",
  priority: 50,
  addKeyboardShortcuts() {
    return {
      // 直接插字面文本：insertContent 会把纯空白内容当空串丢掉
      // （Tiptap CodeBlock 的 enableTabIndentation 正是因此失效）。
      Tab: ({ editor }: { editor: Editor }) => {
        if (inTaskItem(editor)) {
          const sunk = editor.chain().focus().sinkListItem("taskItem").run();
          if (!sunk) editor.view.dispatch(editor.state.tr.insertText("  "));
          return true;
        }
        // 普通列表：能缩进时 ListKeymap 已先处理并消费；走到这里说明缩不进
        //（首个项 / 已无法更深）→ 仍消费，避免焦点被浏览器移出编辑器。
        if (editor.isActive("listItem")) return true;
        if (!outsideTableOrList(editor)) return false; // 表格：保持内置表格 Tab
        editor.view.dispatch(editor.state.tr.insertText("  "));
        return true;
      },
      "Shift-Tab": ({ editor }: { editor: Editor }) => {
        if (inTaskItem(editor)) {
          editor.chain().focus().liftListItem("taskItem").run();
          return true;
        }
        return outsideTableOrList(editor) ? true : false;
      },
    };
  },
});
