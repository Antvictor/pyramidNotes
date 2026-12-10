import { useParams, useNavigate, useLocation } from "react-router-dom";
import { lazy, Suspense, useEffect, useCallback, useRef, useState } from "react";
import BacklinkPanel from "./BacklinkPanel";
import { useTranslation } from "react-i18next";
import { nanoid } from "nanoid";
import db from "../db/db";
import { buildChildNodeRecord } from "./extractionUtils";
import { NodeSearchDialog } from "@/components/node-search";
import { isOverlayEscClaimed } from "@/components/ui/overlayEsc";
import OpenPrompt from "../commons/OpenPrompt";
import { matchShortcut, useShortcutActions } from "../../hooks/useShortcuts";
import { computeAncestorChain } from "../treeUtils";
import { useMindMapViewStore } from "@/stores/mindMapViewStore";
import { usePlugins } from "@/core/plugins/PluginProvider";
import { EDITOR_ENTER_MS, EDITOR_EXIT_MS, prefersReducedMotion } from "@/lib/routeTransition";

// 编辑器栈（tiptap/katex/highlight）按需加载：不进入启动包。
// 脑图挂载后空闲时会预取同一模块，正常首次打开命中缓存。
const TipTapEditor = lazy(() => import("../../core/editor/TipTapEditor"));


const Note = ({ shortcuts }) => {
  const { t } = useTranslation();
  const { id, name } = useParams(); // 路由传入的文件名
  const [value, setValue] = useState("");
  const [yamlValue, setYamlValue] = useState("");
  const [fileName, setFileName] = useState("");
  const [ready, setReady] = useState(false);
  const [allNodes, setAllNodes] = useState([]);
  const [backlinks, setBacklinks] = useState([]);
  const [noteFontSize, setNoteFontSize] = useState(16);
  const [editorWidthMode, setEditorWidthMode] = useState('constrained');
  const [showBacklinks, setShowBacklinks] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const { extensions: pluginExtensions, ready: pluginsReady } = usePlugins();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTab, setSearchTab] = useState("node");
  const [newNodePromptVisible, setNewNodePromptVisible] = useState(false);
  // 路由过渡：内容就绪后展开；退出回脑图前先收缩
  const [editorAnim, setEditorAnim] = useState("enter");
  const leavingRef = useRef(false);
  const leaveTimerRef = useRef(null);

  // 进入编辑器立即展开（loading 也在同一容器内），不再等文件加载完成
  useEffect(() => {
    // Note 在 /note/:id/:name 间切换时组件实例被复用（不重新挂载）。离开过一次后
    // leavingRef 会永久为 true，导致后续 Esc 被离场守卫挡掉（引用/搜索跳转后 Esc 失效）。
    // 进入（新建或切换）笔记时复位守卫，并照常播放入场动画。
    leavingRef.current = false;
    setEditorAnim("enter");
    const timer = setTimeout(() => setEditorAnim(""), EDITOR_ENTER_MS);
    return () => clearTimeout(timer);
  }, [id]);

  useEffect(() => () => clearTimeout(leaveTimerRef.current), []);

  const startLeave = useCallback((go) => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    if (prefersReducedMotion()) {
      go();
      return;
    }
    setEditorAnim("leave");
    leaveTimerRef.current = setTimeout(go, EDITOR_EXIT_MS);
  }, []);

  // Build keyBindings from shortcuts
  const keyBindings = shortcuts?.note ? [
    { key: shortcuts.note.bold, action: "bold" },
    { key: shortcuts.note.italic, action: "italic" },
    { key: shortcuts.note.heading1, action: "heading1" },
    { key: shortcuts.note.heading2, action: "heading2" },
    { key: shortcuts.note.extractNode, action: "extractNode" },
    { key: shortcuts.note.find, action: "find" },
    { key: shortcuts.note.replace, action: "replace" },
  ] : [
    { key: "Ctrl+B", action: "bold" },
    { key: "Ctrl+I", action: "italic" },
    { key: "Ctrl+1", action: "heading1" },
    { key: "Ctrl+2", action: "heading2" },
    { key: "Ctrl+Shift+M", action: "extractNode" },
    { key: "Ctrl+F", action: "find" },
    { key: "Ctrl+R", action: "replace" },
  ];

  useEffect(() => {
    if (!id) return;

    let cancelled = false;

    const loadFile = async () => {
      setReady(false);
      setLoadError(false);
      // 切换笔记时先清空，避免上一篇的反链残留
      setBacklinks([]);
      // Load settings for font config
      const s = await window.api.getSettings();
      if (s.noteFontSize) {
        setNoteFontSize(s.noteFontSize);
      }
      if (s.editorWidthMode) {
        setEditorWidthMode(s.editorWidthMode);
      }
      if (s.showBacklinks !== undefined) {
        setShowBacklinks(s.showBacklinks);
      }
      // 1. 获取 Electron userData 路径
      const fileName = `${id}-${name}.md`;
      setFileName(fileName);

      // 2. 打开文件（失败时禁止编辑，避免用空 YAML 覆盖原文件）
      const res = await window.api.openFile(fileName);
      if (cancelled) return;
      if (!res || res.error || res.unavailable || res.data == null) {
        setLoadError(true);
        setReady(false);
        return;
      }
      setLoadError(false);
      setValue(res.content ?? "");
      setYamlValue(res.data);
      // 这里必须带 content：编辑器里 ![[节点]] 的嵌入预览直接渲染 target.content
      const nodes = await db.notes.select();
      if (cancelled) return;
      setAllNodes(nodes || []);
      setReady(true);

      // 反链是正文全表 LIKE 扫描，放到正文可交互之后再算，不阻塞打开
      db.notes.findBacklinks(id)
        .then((rows) => { if (!cancelled) setBacklinks(rows || []); })
        .catch(() => {});
    }

    loadFile();
    return () => { cancelled = true; };
  }, [id, name]);

  // Listen for settings changes (e.g., note font size)
  useEffect(() => {
    if (!window.api?.onSettingsChanged) return;
    return window.api.onSettingsChanged((newSettings) => {
      if (newSettings.noteFontSize) {
        setNoteFontSize(newSettings.noteFontSize);
      }
      if (newSettings.editorWidthMode) {
        setEditorWidthMode(newSettings.editorWidthMode);
      }
      if (newSettings.showBacklinks !== undefined) {
        setShowBacklinks(newSettings.showBacklinks);
      }
    });
  }, []);

  const saveFile = async (content) => {
    if (!fileName || loadError) return;
    setValue(content);
    await window.api.saveFile(fileName, yamlValue, content, id);
    setAllNodes((nodes) => nodes.map((node) => (
      node.id === id ? { ...node, content } : node
    )));
  }

  const createChildFromSelection = async (nodeName, content) => {
    const { safeName, childId, newNode, yamlStr } = buildChildNodeRecord({
      allNodes,
      parentId: id,
      nodeName,
      content,
      createId: () => nanoid(12),
      sort: await db.notes.nextSort(),
    });
    const inserted = await db.notes.insertVerified(newNode);
    if (!inserted) {
      throw new Error("failed to insert child node");
    }
    const saveResult = await window.api.saveFile(`${childId}-${safeName}.md`, yamlStr, content, childId);
    if (saveResult && saveResult.error) {
      await db.notes.delete({ id: childId });
      throw new Error("failed to write child node file");
    }
    setAllNodes((nodes) => [...nodes, newNode]);
    // 揭示新节点：展开其父链，返回脑图时立即可见
    // （此处 allNodes 是插入前快照，只用来算父节点 id 的祖先链，父节点必在其中）
    const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
    const displayRootId = allNodes.find((n) => n.top === '0')?.id;
    if (displayRootId) {
      const parentChain = computeAncestorChain(id, displayRootId, nodeMap);
      useMindMapViewStore.getState().revealNodeIds(newNode.id, parentChain);
    }
    return newNode;
  };

  // 缺失引用（[[不存在]]）创建：以引用显示名在当前笔记下建子节点
  const createChildFromReference = async (reference) => {
    const nodeName = reference?.name || reference?.id || "";
    if (!nodeName) return undefined;
    const newNode = await createChildFromSelection(nodeName, "");
    return { id: newNode.id, name: newNode.name };
  };

  const openNode = (target, focusRefId) => {
    navigate(
      `/note/${encodeURIComponent(target.id)}/${encodeURIComponent(target.name)}`,
      { state: { fromNote: id, ...(focusRefId ? { focusRef: focusRefId } : {}) } },
    );
  };

  const handleSelectSearchResult = ({ id: targetId, name: targetName }) => {
    // 带上来源笔记（与引用跳转一致），这样 ESC 是返回来源笔记而不是 MindMap
    navigate(
      `/note/${encodeURIComponent(targetId)}/${encodeURIComponent(targetName)}`,
      { state: { fromNote: id } },
    );
  };

  const handleNewChild = async (nodeName) => {
    setNewNodePromptVisible(false);
    const newNode = await createChildFromSelection(nodeName, "");
    // reveal 已由 createChildFromSelection 统一负责
    navigate(
      `/note/${encodeURIComponent(newNode.id)}/${encodeURIComponent(newNode.name)}`,
      { state: { fromNote: id } },
    );
  };

  useEffect(() => {
    if (!shortcuts) return;
    const handler = (e) => {
      if (matchShortcut(e, shortcuts.global?.backToMap)) {
        // 有弹窗/浮层打开 → 让路，交给它自己处理 Esc。
        // ⚠️ 这里**不能** preventDefault：Radix 的 DismissableLayer 会跳过
        //    「已 defaultPrevented」的 Escape，导致通用弹窗关不掉。
        if (isOverlayEscClaimed()) return;
        e.preventDefault();
        if (leavingRef.current) return;
        // 兜底：不带 role=dialog / 未认领 Esc 的旧弹窗，按各自 state 关闭
        if (searchOpen) { setSearchOpen(false); return; }
        if (newNodePromptVisible) { setNewNodePromptVisible(false); return; }
        if (location.state?.fromNote) {
          leavingRef.current = true;
          navigate(-1);
          return;
        }
        if (!ready || !pluginsReady) {
          leavingRef.current = true;
          navigate('/');
          return;
        }
        startLeave(() => navigate('/'));
        return;
      }
    };
    // 用捕获阶段注册：必须在弹窗（Radix）自己处理 Esc 并关闭**之前**观察到"确实有弹窗打开"。
    // 若用冒泡阶段，弹窗会先关闭并触发重渲染，这里读到的两个 state 都是 false →
    // 误判为"没有弹窗"从而直接回退到上一层（实测日志证实）。
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [shortcuts, searchOpen, newNodePromptVisible, location.state, navigate, ready, pluginsReady, startLeave]);

  // 快捷键分发：分类即作用域。newNode 绑定在 node 分类，笔记页不激活——
  // 编辑器内 Ctrl+N/Tab 不会再被截走（Tab 恢复缩进）。处理器保留注册，
  // 将来把该绑定移到 global 分类发版后，笔记页会自动生效。
  useShortcutActions({
    shortcuts,
    scope: "note",
    blocked: Boolean(searchOpen || newNodePromptVisible),
    handlers: {
      search: (e) => {
        e.preventDefault();
        setSearchOpen(true);
        setSearchTab("node");
      },
      searchFullText: (e) => {
        e.preventDefault();
        setSearchOpen(true);
        setSearchTab("fulltext");
      },
      newNode: (e) => {
        e.preventDefault();
        setNewNodePromptVisible(true);
      },
    },
  });

  const loadingPane = (
    <div style={{
      flex: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--text-secondary)",
    }}>
      {t("editor.loading")}
    </div>
  );

  return (
    <div
      key={id}
      className={
        editorAnim === "leave"
          ? "route-anim-editor-out"
          : editorAnim === "enter"
            ? "route-anim-editor-in"
            : undefined
      }
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        overflow: "hidden" }}>
      {loadError ? (
        <div style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          textAlign: "center",
          color: "var(--text-secondary)",
        }}>
          {t("editor.loadFailed")}
        </div>
      ) : !ready || !pluginsReady ? loadingPane : (
        <>
          <div style={{
            flex: 1,
            minHeight: 0,
            width: "100%",
            display: "flex",
            justifyContent: "center",
            overflow: "hidden" }}>
            <Suspense fallback={loadingPane}>
              <TipTapEditor
                content={value}
                onChange={saveFile}
                keyBindings={keyBindings}
                nodes={allNodes}
                noteName={name}
                noteId={id}
                noteFontSize={noteFontSize}
                editorWidthMode={editorWidthMode}
                externalExtensions={pluginExtensions}
                onCreateChildFromSelection={createChildFromSelection}
                onOpenNode={openNode}
                onCreateMissingNode={createChildFromReference}
                focusRefId={location.state?.focusRef}
              />
            </Suspense>
          </div>
          {showBacklinks && (
            <BacklinkPanel backlinks={backlinks} onOpenNode={(note) => openNode(note, id)} />
          )}
          <NodeSearchDialog
            open={searchOpen}
            onOpenChange={setSearchOpen}
            activeTab={searchTab}
            onActiveTabChange={setSearchTab}
            onSelectNode={handleSelectSearchResult}
          />
          <OpenPrompt
            visible={newNodePromptVisible}
            id={id}
            title=""
            onOk={(parentId, nodeName) => handleNewChild(nodeName)}
            onCancel={() => setNewNodePromptVisible(false)}
          />
        </>
      )}
    </div>
  );
};

export default Note;
