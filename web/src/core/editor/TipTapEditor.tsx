// TipTapEditor.tsx
import { useEffect, useCallback, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, RefObject } from "react";
import { Extension, type AnyExtension } from "@tiptap/core";
import { EditorProvider, Editor, useCurrentEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Link } from "@tiptap/extension-link";
import FindAndReplace from "@tiptap/extension-find-and-replace";
import { NodeSelection, Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { Markdown } from "tiptap-markdown";
import { useTranslation } from "react-i18next";
import FindReplaceBar, { type FindReplaceBarHandle } from "./FindReplaceBar";
import "./find-replace.css";
import "../../pages/note/markdown.css";
import "highlight.js/styles/atom-one-dark.css";
import "katex/dist/katex.min.css";
import { EmptyParagraphPreserver } from "./extensions/EmptyParagraphPreserver";
import { InternalNodeEmbed, InternalNodeLink } from "./extensions/InternalNodeLink";
import { InternalImageEmbed } from "./extensions/InternalImageEmbed";
import { EnhancedCodeBlock } from "./extensions/enhancedCodeBlock";
import { MathBlock, MathInline } from "./extensions/mathNodes";
import { createTableExtensions } from "./extensions/tableExtensions";
import { TabIndentation } from "./extensions/tabIndentation";
import { MarkdownBold, MarkdownItalic, PasteMarkReset, MarkdownCode } from "./extensions/inlineMarks";
import type { KeyBinding } from "./extensions/commands";
import { isImageReference, sanitizeFileName } from "./extensions/attachmentUtils";
import {
  parseInternalNodeReference,
  serializeInternalNodeReference,
  type NodeReferenceTarget,
} from "./extensions/internalNodeReference";

const EMPTY_EXTENSIONS: AnyExtension[] = [];

type NodeLookupItem = NodeReferenceTarget;

interface Props {
  content: string;
  onChange: (v: string) => void;
  keyBindings: KeyBinding[];
  nodes?: NodeLookupItem[];
  noteName?: string;
  noteId?: string;
  onCreateChildFromSelection?: (nodeName: string, content: string) => Promise<NodeLookupItem>;
  onOpenNode?: (target: NodeLookupItem) => void;
  onCreateMissingNode?: (reference: { id: string; name: string }) => Promise<NodeLookupItem | undefined>;
  noteFontSize?: number;
  editorWidthMode?: 'constrained' | 'expanded';
  focusRefId?: string;
  externalExtensions?: AnyExtension[];
}

type SuggestionState = {
  open: boolean;
  query: string;
  embed: boolean;
  from: number;
  to: number;
  x: number;
  y: number;
};

type ExtractionDraft = {
  markdown: string;
  beforeMarkdown: string;
  afterMarkdown: string;
  from: number;
  to: number;
};

type ExtractionOpenOptions = {
  allowStoredSelection?: boolean;
  draft?: ExtractionDraft | null;
};

const completionPluginKey = new PluginKey("internalNodeCompletion");
const wikiTokenPluginKey = new PluginKey("internalNodeTokenNormalizer");

function isEditorFloatingUiTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest(
    ".editor-selection-menu, .editor-extraction-dialog-backdrop, .internal-node-suggestions",
  ));
}

function sanitizeExtractionNodeName(rawName: string) {
  return rawName.trim().replace(/\//g, "-");
}

function joinMarkdownParts(parts: string[]) {
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n\n");
}

function sameSuggestion(left: SuggestionState | null, right: SuggestionState | null) {
  if (left === right) return true;
  if (!left || !right) return false;
  return (
    left.open === right.open &&
    left.query === right.query &&
    left.embed === right.embed &&
    left.from === right.from &&
    left.to === right.to &&
    left.x === right.x &&
    left.y === right.y
  );
}

function getSuggestionFromView(view: {
  state: Editor["state"];
  coordsAtPos: (pos: number) => { left: number; bottom: number };
}): SuggestionState | null {
  const { selection, doc } = view.state;
  if (!selection.empty) return null;

  const { from } = selection;
  const lookBehind = doc.textBetween(Math.max(0, from - 80), from, "\n", "\n");
  const match = /(!?\[\[)([^\]\n]{0,80})$/.exec(lookBehind);
  if (!match) return null;

  const coords = view.coordsAtPos(from);
  return {
    open: true,
    query: match[2].toLowerCase(),
    embed: match[1] === "![[" ,
    from: from - match[0].length,
    to: from,
    x: coords.left,
    y: coords.bottom + 6,
  };
}

const InternalNodeCompletion = Extension.create<{
  onChange: (suggestion: SuggestionState | null) => void;
}>({
  name: "internalNodeCompletion",

  addOptions() {
    return {
      onChange: () => {},
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: completionPluginKey,
        view: (view) => {
          const publish = () => this.options.onChange(getSuggestionFromView(view));
          publish();
          return {
            update: publish,
            destroy: () => this.options.onChange(null),
          };
        },
      }),
    ];
  },
});

const InternalNodeTokenNormalizer = Extension.create({
  name: "internalNodeTokenNormalizer",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: wikiTokenPluginKey,
        appendTransaction: (transactions, _oldState, newState) => {
          if (!transactions.some((transaction) => transaction.docChanged)) return null;

          const replacements: Array<{
            from: number;
            to: number;
            id: string;
            name: string;
            embed: boolean;
          }> = [];
          const tokenPattern = /(!?)\[\[([^\]\n]+?)\]\]/g;

          const linkReplacements: Array<{
            from: number;
            to: number;
            text: string;
            href: string;
          }> = [];
          const linkPattern = /\[([^\]\n]+?)\]\(((?:[a-z][a-z0-9+.-]*:\/\/|www\.|mailto:)[^\s)]+)\)/g;

          newState.doc.descendants((node, pos, parent) => {
            if (!node.isText || !node.text || parent?.type.name === "codeBlock") return;

            // Skip text inside link marks
            const hasLinkMark = node.marks.some((m) => m.type.name === "link");
            if (hasLinkMark) return;

            tokenPattern.lastIndex = 0;
            let match: RegExpExecArray | null;
            while ((match = tokenPattern.exec(node.text)) !== null) {
              const { id, name } = parseInternalNodeReference(match[2]);
              if (!id && !name) continue;
              replacements.push({
                from: pos + match.index,
                to: pos + match.index + match[0].length,
                id,
                name,
                embed: match[1] === "!",
              });
            }

            linkPattern.lastIndex = 0;
            let linkMatch: RegExpExecArray | null;
            while ((linkMatch = linkPattern.exec(node.text)) !== null) {
              let href = linkMatch[2];
              const text = linkMatch[1];
              if (!href || !text) continue;
              if (href.startsWith("www.")) href = "https://" + href;
              linkReplacements.push({
                from: pos + linkMatch.index,
                to: pos + linkMatch.index + linkMatch[0].length,
                text,
                href,
              });
            }
          });

          if (replacements.length === 0 && linkReplacements.length === 0) return null;

          const tr = newState.tr;
          for (const replacement of replacements.reverse()) {
            if (replacement.embed && replacement.id === replacement.name && isImageReference(replacement.name)) {
              const imageType = newState.schema.nodes.internalImageEmbed;
              if (!imageType) continue;
              const imageNode = imageType.create({ src: replacement.name });
              tr.replaceRangeWith(replacement.from, replacement.to, imageNode);
              continue;
            }

            const nodeType = replacement.embed
              ? newState.schema.nodes.internalNodeEmbed
              : newState.schema.nodes.internalNodeLink;
            if (!nodeType) continue;

            const internalNode = nodeType.create({
              id: replacement.id,
              name: replacement.name,
            });
            tr.replaceRangeWith(replacement.from, replacement.to, internalNode);
          }

          const linkMarkType = newState.schema.marks.link;
          if (linkMarkType) {
            for (const lr of linkReplacements.reverse()) {
              const mark = linkMarkType.create({ href: lr.href });
              tr.replaceWith(lr.from, lr.to, newState.schema.text(lr.text, [mark]));
            }
          }

          return tr.docChanged ? tr : null;
        },
      }),
    ];
  },
});

/**
 * 行内代码实时预览：用 appendTransaction 扫描 `text` 模式，
 * 实时给文本加 code mark（保留反引号）。
 * 使用 textBetween 扫描整个段落（解决跨 text node 匹配问题）。
 * Code 扩展的 InputRule 在闭合 ` 时删除反引号并保留 code mark。
 * ``` 不受影响（regex 要求反引号之间有内容）。
 */
const InlineCodePreview = Extension.create({
  name: "inlineCodePreview",
  addProseMirrorPlugins() {
    const codeBacktickRegex = /`([^`\n]+)`/g;
    return [
      new Plugin({
        key: new PluginKey("inlineCodePreview"),
        appendTransaction(transactions, _oldState, newState) {
          if (!transactions.some((t) => t.docChanged)) return null;

          const codeMark = newState.schema.marks.code;
          if (!codeMark) return null;

          const tr = newState.tr;
          let modified = false;

          newState.doc.descendants((node, pos) => {
            if (!node.isInline && node.isLeaf) return;
            if (node.isText) return;
            if (node.type.name === "codeBlock") return;
            if (node.inlineContent === false) return;

            const blockStart = pos + 1;
            const blockEnd = pos + node.content.size + 1;
            if (blockEnd <= blockStart) return;

            const fullText = newState.doc.textBetween(blockStart, blockEnd, "￼", "￼");

            codeBacktickRegex.lastIndex = 0;
            let match;
            while ((match = codeBacktickRegex.exec(fullText)) !== null) {
              const contentStart = blockStart + match.index + 1;
              const contentEnd = contentStart + match[1].length;

              if (!newState.doc.rangeHasMark(contentStart, contentEnd, codeMark)) {
                tr.addMark(contentStart, contentEnd, codeMark.create());
                modified = true;
              }
            }
          });

          return modified ? tr : null;
        },
      }),
    ];
  },
});

// Override prosemirror-markdown's link serializer to always output [text](href).
// The default emits <href> when link text equals the URL (inAutolink), which
// stores pasted bare URLs as <https://...> and breaks downstream markdown parsing.
const LinkExtension = Link.extend({
  // Pasting/typing bare URLs must stay plain text; links are only created from
  // [text](url) syntax (handled by InternalNodeTokenNormalizer and tiptap-markdown).
  addPasteRules() {
    return [];
  },
  addStorage() {
    return {
      markdown: {
        serialize: {
          open: () => "[",
          close: (_state: unknown, mark: { attrs: { href: string; title?: string } }) => {
            const { href, title } = mark.attrs;
            if (!href) return "]";
            let result = "](" + href.replace(/[()"]/g, "\\$&");
            if (title) result += ` "${title.replace(/"/g, '\\"')}"`;
            return result + ")";
          },
          mixable: true,
        },
      },
    };
  },
});

function matchEditorShortcut(event: KeyboardEvent, shortcut: string) {
  if (!shortcut) return false;

  const parts = shortcut.split(/[-+]/).filter(Boolean);
  const key = parts[parts.length - 1]?.toLowerCase();
  const modifiers = parts.slice(0, -1).map((part) => part.toLowerCase());
  const needsMod = modifiers.includes("mod");
  const needsCtrl = modifiers.includes("ctrl");
  const needsShift = modifiers.includes("shift");
  const needsAlt = modifiers.includes("alt");
  const modPressed = event.ctrlKey || event.metaKey;

  const modifierMatch =
    (needsMod || needsCtrl ? modPressed : !modPressed) &&
    (needsShift === event.shiftKey) &&
    (needsAlt === event.altKey);

  const keyMatch =
    key === "space" ? event.key === " " :
    key === "escape" ? event.key === "Escape" :
    key === "enter" ? event.key === "Enter" :
    key === "delete" ? event.key === "Delete" :
    key === "backspace" ? event.key === "Backspace" :
    event.key.toLowerCase() === key;

  return modifierMatch && keyMatch;
}

function restoreInternalNodeLinkToken(view: EditorView, event: KeyboardEvent) {
  if (event.key !== "Backspace" && event.key !== "Delete") return false;

  const { state } = view;
  const { selection, schema } = state;
  const linkType = schema.nodes.internalNodeLink;
  if (!linkType) return false;

  const replaceLink = (from: number, to: number, node: { attrs: { id?: string; name?: string } }) => {
    const fallbackText = serializeInternalNodeReference({
      id: node.attrs.id || "",
      name: node.attrs.name || "",
    }).slice(0, -1);
    const tr = state.tr.replaceWith(from, to, schema.text(fallbackText));
    tr.setSelection(TextSelection.create(tr.doc, from + fallbackText.length));
    view.dispatch(tr);
    event.preventDefault();
    event.stopPropagation();
    return true;
  };

  if (selection instanceof NodeSelection && selection.node.type === linkType) {
    return replaceLink(selection.from, selection.to, selection.node);
  }

  if (!selection.empty) {
    let restored = false;
    state.doc.nodesBetween(selection.from, selection.to, (node, pos) => {
      if (restored || node.type !== linkType) return false;
      const nodeEnd = pos + node.nodeSize;
      if (selection.from <= pos && selection.to >= nodeEnd) {
        restored = replaceLink(pos, nodeEnd, node);
        return false;
      }
      return undefined;
    });
    return restored;
  }

  const { $from } = selection;
  if (event.key === "Backspace") {
    const nodeBefore = $from.nodeBefore;
    if (nodeBefore?.type === linkType) {
      return replaceLink($from.pos - nodeBefore.nodeSize, $from.pos, nodeBefore);
    }
  }

  const nodeAfter = $from.nodeAfter;
  if (event.key === "Delete" && nodeAfter?.type === linkType) {
    return replaceLink($from.pos, $from.pos + nodeAfter.nodeSize, nodeAfter);
  }

  return false;
}

// Deleting an external link mark restores the [text](url markdown source instead
// of removing the text. The closing ')' is omitted so the normalizer doesn't
// immediately re-link it; typing ')' completes the link again.
function restoreExternalLinkMarkToken(view: EditorView, event: KeyboardEvent) {
  if (event.key !== "Backspace" && event.key !== "Delete") return false;

  const { state } = view;
  const { selection, schema, doc } = state;
  const linkType = schema.marks.link;
  if (!linkType) return false;

  const restoreLink = (from: number, to: number, text: string, href: string) => {
    const restored = `[${text}](${href}`;
    const tr = state.tr.replaceWith(from, to, schema.text(restored));
    tr.setSelection(TextSelection.create(tr.doc, from + restored.length));
    view.dispatch(tr);
    event.preventDefault();
    event.stopPropagation();
    return true;
  };

  const findLinkAt = (pos: number): { from: number; to: number; text: string; href: string } | null => {
    let found: { from: number; to: number; text: string; href: string } | null = null;
    doc.descendants((node, nodePos) => {
      if (found) return false;
      if (!node.isText || !node.text) return undefined;
      const mark = node.marks.find((m) => m.type === linkType);
      if (!mark) return undefined;
      const from = nodePos;
      const to = nodePos + node.nodeSize;
      if (pos >= from && pos < to) {
        found = { from, to, text: node.text, href: mark.attrs.href as string };
        return false;
      }
      return undefined;
    });
    return found;
  };

  if (!selection.empty) {
    let restored = false;
    doc.nodesBetween(selection.from, selection.to, (node, pos) => {
      if (restored) return false;
      if (!node.isText || !node.text) return undefined;
      const mark = node.marks.find((m) => m.type === linkType);
      if (!mark) return undefined;
      const nodeEnd = pos + node.nodeSize;
      if (selection.from <= pos && selection.to >= nodeEnd) {
        restored = restoreLink(pos, nodeEnd, node.text, mark.attrs.href as string);
        return false;
      }
      return undefined;
    });
    return restored;
  }

  const { $from } = selection;
  if (event.key === "Backspace") {
    const link = findLinkAt($from.pos - 1);
    if (link && link.to === $from.pos) return restoreLink(link.from, link.to, link.text, link.href);
  }
  if (event.key === "Delete") {
    const link = findLinkAt($from.pos);
    if (link && link.from === $from.pos) return restoreLink(link.from, link.to, link.text, link.href);
  }

  return false;
}

// 删除行内公式时还原 $latex$ 源文本(模式同 restoreInternalNodeLinkToken)。
function restoreMathInlineToken(view: EditorView, event: KeyboardEvent) {
  if (event.key !== "Backspace" && event.key !== "Delete") return false;

  const { state } = view;
  const { selection, schema } = state;
  const mathType = schema.nodes.mathInline;
  if (!mathType) return false;

  const restore = (from: number, to: number, latex: string) => {
    const text = `$${latex}$`;
    const tr = state.tr.replaceWith(from, to, schema.text(text));
    tr.setSelection(TextSelection.create(tr.doc, from + text.length));
    view.dispatch(tr);
    event.preventDefault();
    event.stopPropagation();
    return true;
  };

  if (selection instanceof NodeSelection && selection.node.type === mathType) {
    return restore(selection.from, selection.to, (selection.node.attrs.latex as string) || "");
  }

  const { $from } = selection;
  if (!selection.empty) return false;

  if (event.key === "Backspace") {
    const nodeBefore = $from.nodeBefore;
    if (nodeBefore?.type === mathType) {
      return restore($from.pos - nodeBefore.nodeSize, $from.pos, (nodeBefore.attrs.latex as string) || "");
    }
  }
  if (event.key === "Delete") {
    const nodeAfter = $from.nodeAfter;
    if (nodeAfter?.type === mathType) {
      return restore($from.pos, $from.pos + nodeAfter.nodeSize, (nodeAfter.attrs.latex as string) || "");
    }
  }
  return false;
}

// 删除块级公式时还原 $$…$$ 段落文本(含 \n,重载后会被 markdown-it 块规则重新解析)。
function restoreMathBlockToken(view: EditorView, event: KeyboardEvent) {
  if (event.key !== "Backspace" && event.key !== "Delete") return false;

  const { state } = view;
  const { selection, schema } = state;
  const mathType = schema.nodes.mathBlock;
  if (!mathType) return false;
  if (!(selection instanceof NodeSelection) || selection.node.type !== mathType) return false;

  const latex = (selection.node.attrs.latex as string) || "";
  const text = `$$\n${latex}\n$$`;
  const paragraphType = schema.nodes.paragraph;
  if (!paragraphType) return false;

  const tr = state.tr.replaceWith(selection.from, selection.to, paragraphType.create(null, schema.text(text)));
  tr.setSelection(TextSelection.create(tr.doc, selection.from + 1 + text.length));
  view.dispatch(tr);
  event.preventDefault();
  event.stopPropagation();
  return true;
}

function insertCompletedInternalNode(view: EditorView, target: NodeLookupItem, suggestion: SuggestionState) {
  const { state } = view;
  const nodeType = suggestion.embed
    ? state.schema.nodes.internalNodeEmbed
    : state.schema.nodes.internalNodeLink;
  if (!nodeType) return false;

  const node = nodeType.create({ id: target.id, name: "" });
  const tr = state.tr.replaceRangeWith(suggestion.from, suggestion.to, node);
  view.dispatch(tr.scrollIntoView());
  return true;
}

function focusInternalReference(editor: Editor, refId: string) {
  let target: { pos: number; size: number } | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (target !== null) return false;
    if (
      (node.type.name === "internalNodeLink" || node.type.name === "internalNodeEmbed") &&
      node.attrs.id === refId
    ) {
      target = { pos, size: node.nodeSize };
      return false;
    }
    return true;
  });
  if (target === null) return false;
  // Cursor right after the reference (not a NodeSelection), scrolling it into view.
  const { pos, size } = target;
  const $after = editor.state.doc.resolve(pos + size);
  const tr = editor.state.tr.setSelection(TextSelection.near($after));
  tr.scrollIntoView();
  editor.view.dispatch(tr);
  // The synchronous tr.scrollIntoView() above no-ops before initial layout;
  // the focus command defers DOM focus + scroll to a rAF (with an
  // isDestroyed guard), so the cursor actually scrolls into view.
  editor.commands.focus();
  return true;
}

// 让 editorRef 始终指向「当前」editor。
// 只靠 EditorProvider 的 onCreate 不够：main.jsx 用了 <StrictMode>，
// 开发模式下 editor 会创建/销毁两轮，editorRef 可能停在已被 destroy 的实例上
// （它的 commandManager 为 null → editor.chain() 抛
//   "Cannot read properties of null (reading 'chain')"，且所有编辑器快捷键失效）。
// 从 context 读「当前 editor」才能拿到真正持有当前 view 的那个实例。
function SyncEditorRef({ editorRef }: { editorRef: RefObject<Editor | null> }) {
  const { editor } = useCurrentEditor();
  // 每次渲染都同步，而不是放在 effect 里靠依赖数组：
  // 「抽成子节点」那条路径会显式把 editorRef 置 null 再重置编辑器，
  // 若 editor 实例身份没变，effect 不会重跑，ref 就会一直停在 null → 编辑器快捷键全失效。
  editorRef.current = editor ?? null;
  return null;
}

export default function TipTapEditor({
  content,
  onChange,
  keyBindings,
  nodes = [],
  noteName,
  noteId,
  onCreateChildFromSelection,
  onOpenNode,
  onCreateMissingNode,
  noteFontSize = 16,
  editorWidthMode = 'constrained',
  focusRefId,
  externalExtensions,
}: Props) {
  const { t } = useTranslation();
  const editorRef = useRef<Editor | null>(null);
  const editorRootRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef(content);
  const selectionDraftRef = useRef<ExtractionDraft | null>(null);
  const suggestionRef = useRef<SuggestionState | null>(null);
  const suggestedNodesRef = useRef<NodeLookupItem[]>([]);
  const activeSuggestionIndexRef = useRef(0);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [suggestion, setSuggestion] = useState<SuggestionState | null>(null);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(0);
  const [extractionDraft, setExtractionDraft] = useState<ExtractionDraft | null>(null);
  const [extractionName, setExtractionName] = useState("");
  const [isSubmittingExtraction, setIsSubmittingExtraction] = useState(false);
  const [editorResetKey, setEditorResetKey] = useState(0);
  const findBarRef = useRef<FindReplaceBarHandle | null>(null);
  const keyBindingsRef = useRef(keyBindings);
  keyBindingsRef.current = keyBindings;

  // Update contentRef when content prop changes
  useEffect(() => {
    contentRef.current = content;
  }, [content]);

  const safeNoteName = useMemo(() => sanitizeFileName(noteName || 'untitled'), [noteName]);

  const markdownExtension = useMemo(() => Markdown.configure({
    html: false,
    tightLists: true,
    tightListClass: "tight",
    bulletListMarker: "-",
    linkify: false,
    breaks: false,
    transformPastedText: true,
    transformCopiedText: false,
  }), []);

  const starterKit = useMemo(() => StarterKit.configure({ code: false, codeBlock: false, hardBreak: false, bold: false, italic: false }), []);
  const tableExtensions = useMemo(() => createTableExtensions(), []);
  const findAndReplace = useMemo(() => FindAndReplace.configure({
    searchDebounceMs: 0,
    injectCSS: false,
  }), []);
  const completionExtension = useMemo(() => InternalNodeCompletion.configure({
    onChange: (nextSuggestion) => {
      if (sameSuggestion(suggestionRef.current, nextSuggestion)) return;
      suggestionRef.current = nextSuggestion;
      setSuggestion(nextSuggestion);
      activeSuggestionIndexRef.current = 0;
      setActiveSuggestionIndex(0);
    },
  }), []);
  const openNode = useMemo(() => onOpenNode || (() => {}), [onOpenNode]);
  const createMissingNode = useMemo(
    () => onCreateMissingNode || (async () => undefined),
    [onCreateMissingNode],
  );
  const internalNodeLink = useMemo(
    () => InternalNodeLink.configure({ nodes, onOpenNode: openNode, onCreateMissingNode: createMissingNode }),
    [nodes, openNode, createMissingNode],
  );
  const internalNodeEmbed = useMemo(
    () => InternalNodeEmbed.configure({ nodes, onOpenNode: openNode, onCreateMissingNode: createMissingNode }),
    [nodes, openNode, createMissingNode],
  );
  const tiptapImage = useMemo(() => Image.configure({ allowBase64: false, inline: false }), []);
  const internalImageEmbed = useMemo(() => InternalImageEmbed.configure({ noteName: safeNoteName }), [safeNoteName]);
  const link = useMemo(() => LinkExtension.configure({
    openOnClick: true,
    autolink: false,
    linkOnPaste: false,
    HTMLAttributes: { target: "_blank", rel: "noopener noreferrer" },
  }), []);

  const pluginExtensions = useMemo(
    () => externalExtensions ?? EMPTY_EXTENSIONS,
    [externalExtensions],
  );

  const extensions = useMemo(
    () => [starterKit, ...tableExtensions, ...pluginExtensions, TabIndentation, MarkdownBold, MarkdownItalic, MarkdownCode, PasteMarkReset, InlineCodePreview, EnhancedCodeBlock, MathInline, MathBlock, EmptyParagraphPreserver, link, internalNodeLink, internalNodeEmbed, internalImageEmbed, tiptapImage, completionExtension, InternalNodeTokenNormalizer, markdownExtension, findAndReplace],
    [starterKit, tableExtensions, pluginExtensions, EmptyParagraphPreserver, link, internalNodeLink, internalNodeEmbed, internalImageEmbed, tiptapImage, completionExtension, markdownExtension, findAndReplace],
  );

  const handleUpdate = useCallback(({ editor }: { editor: Editor }) => {
    const markdown = editor.storage.markdown.getMarkdown();
    contentRef.current = markdown;
    onChange(markdown);
  }, [onChange]);

  const buildExtractionDraft = useCallback((editor: Editor, from: number, to: number) => {
    try {
      const serializer = editor.storage.markdown?.serializer;
      if (!serializer) return null;
      const { doc } = editor.state;
      const selectedMarkdown = serializer.serialize(doc.slice(from, to).content).trim();
      if (!selectedMarkdown) return null;

      return {
        markdown: selectedMarkdown,
        beforeMarkdown: serializer.serialize(doc.slice(0, from).content).trim(),
        afterMarkdown: serializer.serialize(doc.slice(to, doc.content.size).content).trim(),
        from,
        to,
      };
    } catch {
      return null;
    }
  }, []);

  const readSelectionDraft = useCallback((editor: Editor) => {
    const { from, to } = editor.state.selection;
    return buildExtractionDraft(editor, from, to);
  }, [buildExtractionDraft]);

  const readDomSelectionDraft = useCallback((editor: Editor) => {
    try {
      if (editor.isDestroyed) return null;
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;

      const { view } = editor;
      if (!view.dom.contains(selection.anchorNode) || !view.dom.contains(selection.focusNode)) return null;

      const anchor = view.posAtDOM(selection.anchorNode, selection.anchorOffset);
      const focus = view.posAtDOM(selection.focusNode, selection.focusOffset);
      const from = Math.min(anchor, focus);
      const to = Math.max(anchor, focus);
      if (from === to) return null;

      return buildExtractionDraft(editor, from, to);
    } catch {
      return null;
    }
  }, [buildExtractionDraft]);

  const captureSelectionDraft = useCallback((editor: Editor) => {
    const draft = readDomSelectionDraft(editor) || readSelectionDraft(editor);
    if (!draft) return null;

    selectionDraftRef.current = draft;
    return draft;
  }, [readDomSelectionDraft, readSelectionDraft]);

  const getExtractionDraft = useCallback((allowStoredSelection = false) => {
    const editor = editorRef.current;
    if (!editor || !onCreateChildFromSelection) return null;

    const draft = readDomSelectionDraft(editor) || readSelectionDraft(editor) || (allowStoredSelection ? selectionDraftRef.current : null);
    if (draft) selectionDraftRef.current = draft;
    return draft;
  }, [onCreateChildFromSelection, readDomSelectionDraft, readSelectionDraft]);

  const openExtractionDialog = useCallback((options: ExtractionOpenOptions = {}) => {
    const draft = options.draft || getExtractionDraft(Boolean(options.allowStoredSelection));
    if (!draft) return false;

    selectionDraftRef.current = draft;
    setExtractionDraft(draft);
    setExtractionName("");
    setIsSubmittingExtraction(false);
    setContextMenu(null);
    return true;
  }, [getExtractionDraft]);

  const closeExtractionDialog = useCallback(() => {
    setExtractionDraft(null);
    setExtractionName("");
    setIsSubmittingExtraction(false);
  }, []);

  const updateActiveSuggestionIndex = useCallback((nextIndex: number | ((currentIndex: number) => number)) => {
    setActiveSuggestionIndex((currentIndex) => {
      const rawIndex = typeof nextIndex === "function" ? nextIndex(currentIndex) : nextIndex;
      if (rawIndex === currentIndex) return currentIndex;
      activeSuggestionIndexRef.current = rawIndex;
      return rawIndex;
    });
  }, []);

  const submitExtraction = useCallback(async () => {
    const safeNodeName = sanitizeExtractionNodeName(extractionName);
    if (!onCreateChildFromSelection || !extractionDraft || !safeNodeName || isSubmittingExtraction) return;

    setIsSubmittingExtraction(true);
    try {
      const createdNode = await onCreateChildFromSelection(safeNodeName, extractionDraft.markdown);
      const nextContent = joinMarkdownParts([
        extractionDraft.beforeMarkdown,
        serializeInternalNodeReference(createdNode),
        extractionDraft.afterMarkdown,
      ]);

      contentRef.current = nextContent;
      onChange(nextContent);
      closeExtractionDialog();
      editorRef.current = null;
      setSuggestion(null);
      suggestionRef.current = null;
      setEditorResetKey((key) => key + 1);
    } catch (error) {
      console.error("Failed to create extracted child node", error);
      setIsSubmittingExtraction(false);
    }
  }, [closeExtractionDialog, extractionDraft, extractionName, isSubmittingExtraction, onChange, onCreateChildFromSelection]);

  const completeNode = useCallback((target: NodeLookupItem, explicitSuggestion?: SuggestionState | null) => {
    const editor = editorRef.current;
    const currentSuggestion = explicitSuggestion || suggestionRef.current;
    if (!editor || !currentSuggestion) return;
    if (!insertCompletedInternalNode(editor.view, target, currentSuggestion)) return;
    suggestionRef.current = null;
    setSuggestion(null);
  }, []);

  const suggestedNodes = useMemo(() => {
    if (!suggestion?.open) return [];
    return nodes
      .filter((node) => node.name.toLowerCase().includes(suggestion.query))
      .slice(0, 8);
  }, [nodes, suggestion]);

  useEffect(() => {
    suggestionRef.current = suggestion;
  }, [suggestion]);

  useEffect(() => {
    suggestedNodesRef.current = suggestedNodes;
    updateActiveSuggestionIndex((index) => Math.min(index, Math.max(0, suggestedNodes.length - 1)));
  }, [suggestedNodes, updateActiveSuggestionIndex]);

  const handleEditorKeyDown = useCallback((view: EditorView, event: KeyboardEvent) => {
    const editor = editorRef.current;

    if (restoreExternalLinkMarkToken(view, event)) return true;
    if (restoreInternalNodeLinkToken(view, event)) return true;
    if (restoreMathInlineToken(view, event)) return true;
    if (restoreMathBlockToken(view, event)) return true;

    const currentSuggestion = suggestionRef.current;
    const currentSuggestedNodes = suggestedNodesRef.current;
    const currentActiveIndex = activeSuggestionIndexRef.current;

    if (event.key === "Escape" && currentSuggestion?.open) {
      event.preventDefault();
      event.stopPropagation();
      suggestionRef.current = null;
      setSuggestion(null);
      return true;
    }

    if (currentSuggestion?.open && currentSuggestedNodes.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        event.stopPropagation();
        updateActiveSuggestionIndex((index) => (index + 1) % currentSuggestedNodes.length);
        return true;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        updateActiveSuggestionIndex((index) => (index - 1 + currentSuggestedNodes.length) % currentSuggestedNodes.length);
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        const target = currentSuggestedNodes[currentActiveIndex] || currentSuggestedNodes[0];
        if (!insertCompletedInternalNode(view, target, currentSuggestion)) return false;
        suggestionRef.current = null;
        setSuggestion(null);
        return true;
      }
    }

    for (const binding of keyBindingsRef.current) {
      if (matchEditorShortcut(event, binding.key)) {
        event.preventDefault();
        // destroy() 会把 commandManager 置 null（@tiptap/core），此时 editor.chain() 会崩：
        //   chain() { return this.commandManager.chain() }  → 读 null 的 .chain
        // ⚠️ 不要改用 editor.isDestroyed：它读 editorView.isDestroyed，
        //    而 prosemirror 的实现是 `docView == null`，对存活编辑器也可能为真 → 会把所有编辑器快捷键挡死。
        if (!editor || !editor.commandManager) return true;
        switch (binding.action) {
          // 加粗/斜体/行内代码只对「选中内容」生效：空光标按快捷键不进入切换模式，
          // 继续输入仍为普通字（markdown 增强：选中后用快捷键，等价于加 **/*/`）。
          case "bold":
            if (!editor.state.selection.empty) editor.chain().focus().toggleBold().run();
            return true;
          case "italic":
            if (!editor.state.selection.empty) editor.chain().focus().toggleItalic().run();
            return true;
          case "code":
            if (!editor.state.selection.empty) editor.chain().focus().toggleCode().run();
            return true;
          case "heading1":
            editor.chain().focus().toggleHeading({ level: 1 }).run();
            return true;
          case "heading2":
            editor.chain().focus().toggleHeading({ level: 2 }).run();
            return true;
          case "extractNode":
            openExtractionDialog({ draft: getExtractionDraft(true) });
            return true;
          case "find":
            findBarRef.current?.open("find");
            return true;
          case "replace":
            findBarRef.current?.open("replace");
            return true;
        }
      }
    }

    return false;
  }, [completeNode, getExtractionDraft, openExtractionDialog, updateActiveSuggestionIndex]);

  const handleEditorWrapperKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    const extractBinding = keyBindings.find((binding) => binding.action === "extractNode");
    if (!extractBinding || !matchEditorShortcut(event.nativeEvent, extractBinding.key)) return;

    const draft = getExtractionDraft(true);
    if (!draft) return;

    event.preventDefault();
    event.stopPropagation();
    openExtractionDialog({ draft });
  }, [getExtractionDraft, keyBindings, openExtractionDialog]);

  const handleEditorWrapperContextMenu = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    const draft = getExtractionDraft(true);
    if (!draft) return;

    event.preventDefault();
    event.stopPropagation();
    setContextMenu({ x: event.clientX, y: event.clientY });
  }, [getExtractionDraft]);

  useEffect(() => {
    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (extractionDraft) return;

      const root = editorRootRef.current;
      const extractBinding = keyBindings.find((binding) => binding.action === "extractNode");
      if (!root || !extractBinding || !matchEditorShortcut(event, extractBinding.key)) return;

      const activeElement = document.activeElement;
      const browserSelection = window.getSelection();
      const focusInsideEditor = activeElement ? root.contains(activeElement) : false;
      const selectionInsideEditor = browserSelection?.anchorNode ? root.contains(browserSelection.anchorNode) : false;
      if (!focusInsideEditor && !selectionInsideEditor) return;

      const draft = getExtractionDraft(true);
      if (!draft) return;

      event.preventDefault();
      event.stopPropagation();
      openExtractionDialog({ draft });
    };

    window.addEventListener("keydown", handleWindowKeyDown, true);
    return () => window.removeEventListener("keydown", handleWindowKeyDown, true);
  }, [extractionDraft, getExtractionDraft, keyBindings, openExtractionDialog]);

  return (
    <div
      ref={editorRootRef}
      className={editorWidthMode === 'constrained' ? 'editor-width-constrained' : undefined}
      style={{
        width: "100%",
        height: "100%",
        overflowY: "auto",
        overflowX: "hidden",
        position: "relative",
        "--note-font-size": noteFontSize + "px",
      } as React.CSSProperties}
      onClick={() => setContextMenu(null)}
      onMouseDownCapture={(event) => {
        if (isEditorFloatingUiTarget(event.target)) return;
        if (event.button === 0) selectionDraftRef.current = null;
      }}
      onContextMenuCapture={handleEditorWrapperContextMenu}
      onKeyDownCapture={handleEditorWrapperKeyDown}
    >
      <EditorProvider
        key={editorResetKey}
        extensions={extensions}
        onUpdate={handleUpdate}
        onSelectionUpdate={({ editor }) => {
          captureSelectionDraft(editor);
        }}
        onCreate={({ editor }) => {
          editorRef.current = editor;
          // Set markdown content after editor is created using tiptap-markdown's setContent command
          if (contentRef.current) {
            editor.chain().setContent(contentRef.current).run();
          }
          // Cursor at document end on entry; focus('end') also scrolls it into view.
          // A backlink jump takes precedence: select and scroll to the referenced node.
          if (!(focusRefId && focusInternalReference(editor, focusRefId))) {
            editor.commands.focus('end');
          }
        }}
        editorProps={{
          attributes: {
            class: "outline-none min-h-full p-4 prose prose-sm max-w-none dark:prose-invert",
            style: `font-size: var(--note-font-size)`,
          },
          handleDOMEvents: {
            contextmenu: (_view, event) => {
              const draft = getExtractionDraft(true);
              if (!draft) return false;
              event.preventDefault();
              event.stopPropagation();
              setContextMenu({ x: event.clientX, y: event.clientY });
              return true;
            },
          },
          handleKeyDown: (view, event) => handleEditorKeyDown(view, event),
          handlePaste: (view, event) => {
            const files = event.clipboardData?.files;
            const hasImageFiles = files && files.length > 0 && Array.from(files).some((f) => f.type.startsWith("image/"));

            if (hasImageFiles) {
              const imageFiles = Array.from(files!).filter((f) => f.type.startsWith("image/"));

              event.preventDefault();

              (async () => {
                for (const file of imageFiles) {
                  const ext = (file.name.split(".").pop() || "png").toLowerCase();
                  try {
                    const base64 = await new Promise<string>((resolve, reject) => {
                      const reader = new FileReader();
                      reader.onload = () => {
                        const dataUrl = reader.result as string;
                        resolve(dataUrl.replace(/^data:[^;]+;base64,/, ""));
                      };
                      reader.onerror = () => reject(reader.error);
                      reader.readAsDataURL(file);
                    });

                    const result = await window.api.saveAttachmentFromBase64(base64, safeNoteName, ext);
                    if ("error" in result) continue;

                    const { state, dispatch } = view;
                    const imageType = state.schema.nodes.internalImageEmbed;
                    if (!imageType) continue;

                    const imageNode = imageType.create({ src: result.fileName });
                    const tr = state.tr.replaceSelectionWith(imageNode);
                    dispatch(tr);
                  } catch (err) {
                    console.error("Failed to paste image:", err);
                  }
                }
              })();

              return true;
            }

            // Check for image URL paste
            const text = event.clipboardData?.getData("text/plain")?.trim();
            if (text && /^https?:\/\/\S+\.(png|jpg|jpeg|gif|webp|bmp|svg)(\?\S*)?$/i.test(text)) {
              event.preventDefault();
              const { state, dispatch } = view;
              const imageType = state.schema.nodes.image;
              if (imageType) {
                const imageNode = imageType.create({ src: text });
                const tr = state.tr.replaceSelectionWith(imageNode);
                dispatch(tr);
              }
              return true;
            }

            // Pasting a bare URL must stay plain text. The browser clipboard also
            // carries an <a> HTML version which ProseMirror would parse into a link
            // mark, so bypass it and insert the URL as text.
            if (text && /^(?:https?:\/\/|www\.)\S+$/i.test(text)) {
              event.preventDefault();
              view.dispatch(view.state.tr.insertText(text));
              return true;
            }

            return false;
          },
        }}
      >
        <div className="min-h-full" />
        <SyncEditorRef editorRef={editorRef} />
        <FindReplaceBar ref={findBarRef} />
      </EditorProvider>
      {contextMenu && (
        <button
          type="button"
          className="editor-selection-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseDown={(event) => {
            event.preventDefault();
            openExtractionDialog({ allowStoredSelection: true });
          }}
        >
          抽取为子节点
        </button>
      )}
      {suggestion?.open && suggestedNodes.length > 0 && (
        <div className="internal-node-suggestions" style={{ left: suggestion.x, top: suggestion.y }}>
          {suggestedNodes.map((node, index) => (
            <button
              type="button"
              key={node.id}
              className={suggestedNodes[activeSuggestionIndex]?.id === node.id ? "is-active" : undefined}
              onMouseEnter={() => updateActiveSuggestionIndex(index)}
              onMouseDown={(event) => {
                event.preventDefault();
                completeNode(node, suggestion);
              }}
            >
              {node.name}
            </button>
          ))}
        </div>
      )}
      {extractionDraft && (
        <div
          className="editor-extraction-dialog-backdrop"
          role="dialog"
          data-state="open"
          data-esc-claim="true"
          aria-modal="true"
          onKeyDownCapture={(event) => {
            // 焦点不在输入框时也能关（原先只有输入框自己处理 Esc）
            if (event.key === "Escape") closeExtractionDialog();
          }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeExtractionDialog();
          }}
        >
          <form
            className="editor-extraction-dialog"
            onSubmit={(event) => {
              event.preventDefault();
              void submitExtraction();
            }}
          >
            <label htmlFor="extract-node-name">节点名称</label>
            <input
              id="extract-node-name"
              autoFocus
              value={extractionName}
              onChange={(event) => setExtractionName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  if (!isSubmittingExtraction) closeExtractionDialog();
                }
              }}
              disabled={isSubmittingExtraction}
            />
            <div className="editor-extraction-dialog-actions">
              <button type="button" onClick={closeExtractionDialog} disabled={isSubmittingExtraction}>取消</button>
              <button type="submit" disabled={!extractionName.trim() || isSubmittingExtraction}>
                {isSubmittingExtraction ? "创建中..." : "创建"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
