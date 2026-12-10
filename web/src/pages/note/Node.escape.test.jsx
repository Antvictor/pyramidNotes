import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  MemoryRouter,
  Routes,
  Route,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

// 尽量隔离出「Esc 导航」这一行为，重量级依赖全部 mock 掉
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k) => k }) }));
vi.mock("@/core/plugins/PluginProvider", () => ({
  usePlugins: () => ({ extensions: [], ready: true }),
}));
vi.mock("@/components/node-search", () => ({ NodeSearchDialog: () => null }));
vi.mock("../commons/OpenPrompt", () => ({ default: () => null }));
vi.mock("../../core/editor/TipTapEditor", () => ({ default: () => null }));
vi.mock("@/stores/mindMapViewStore", () => ({
  useMindMapViewStore: { getState: () => ({ revealNodeIds: () => {} }) },
}));
vi.mock("../db/db", () => ({
  default: { notes: { select: async () => [], findBacklinks: async () => [] } },
}));

import Note from "./Node";

const SHORTCUTS = { global: { backToMap: "Escape" }, note: {}, node: {} };

function LocationDisplay() {
  const loc = useLocation();
  return <div data-testid="path">{loc.pathname}</div>;
}

function Nav() {
  const navigate = useNavigate();
  return (
    <button onClick={() => navigate("/note/B/b", { state: { fromNote: "A" } })}>
      toB
    </button>
  );
}

function renderApp() {
  return render(
    <MemoryRouter
      initialEntries={["/", { pathname: "/note/A/a", state: { fromNote: "/" } }]}
    >
      <LocationDisplay />
      <Nav />
      <Routes>
        <Route path="/note/:id/:name" element={<Note shortcuts={SHORTCUTS} />} />
        <Route path="/" element={<div>home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.api = {
    getSettings: vi.fn().mockResolvedValue({}),
    openFile: vi.fn().mockResolvedValue({ content: "", data: {} }),
    saveFile: vi.fn().mockResolvedValue(true),
    onSettingsChanged: vi.fn(() => () => {}),
  };
});

describe("Note: 笔记间跳转后 Esc 不失效", () => {
  it("引用跳转到 B 后：Esc 回 A，再 Esc 回首页（修复前第二次被卡死）", async () => {
    renderApp();
    expect(screen.getByTestId("path").textContent).toBe("/note/A/a");

    // 模拟点引用跳到 B
    fireEvent.click(screen.getByText("toB"));
    await waitFor(() =>
      expect(screen.getByTestId("path").textContent).toBe("/note/B/b"),
    );

    // 第一次 Esc：navigate(-1) 回 A
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(screen.getByTestId("path").textContent).toBe("/note/A/a"),
    );

    // 第二次 Esc：必须继续离开 A 回首页；修复前 leavingRef 卡死、无反应
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.getByTestId("path").textContent).toBe("/"));
  });
});
