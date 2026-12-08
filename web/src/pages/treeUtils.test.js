import { describe, expect, it } from "vitest";
import { computeAncestorChain, collectExpandedChildren, needsSortBump, canSwapNodes, applySwapSorts, filterSiblingsByName, collectVisibleIdsToDepth, collectExpandedFromVisible } from "./treeUtils.js";

function map(nodes) {
  const m = new Map();
  for (const n of nodes) m.set(n.id, n);
  return m;
}

describe("computeAncestorChain", () => {
  const nodeMap = map([
    { id: "1", top: "0" },
    { id: "2", top: "1" },
    { id: "3", top: "2" },
    { id: "4", top: "3" },
  ]);

  it("walks from node up to display root", () => {
    expect(computeAncestorChain("4", "1", nodeMap)).toEqual(["4", "3", "2", "1"]);
  });

  it("stops at focus root when not global", () => {
    expect(computeAncestorChain("4", "2", nodeMap)).toEqual(["4", "3", "2"]);
  });

  it("returns only the node when node is the root", () => {
    expect(computeAncestorChain("2", "2", nodeMap)).toEqual(["2"]);
  });

  it("stops at top=0 when display root missing", () => {
    expect(computeAncestorChain("3", "999", nodeMap)).toEqual(["3", "2", "1"]);
  });
});

describe("collectExpandedChildren", () => {
  const nodeMap = map([
    { id: "1", top: "0", children: [{ id: "2" }, { id: "3" }] },
    { id: "2", top: "1", children: [{ id: "4" }] },
    { id: "3", top: "1", children: [] },
    { id: "4", top: "2", children: [] },
  ]);

  it("returns direct children of expanded nodes", () => {
    expect([...collectExpandedChildren(new Set(["1"]), nodeMap)].sort()).toEqual(["2", "3"]);
  });

  it("merges and de-duplicates across multiple expanded nodes", () => {
    expect([...collectExpandedChildren(new Set(["1", "2"]), nodeMap)].sort()).toEqual(["2", "3", "4"]);
  });

  it("ignores unknown ids", () => {
    expect([...collectExpandedChildren(new Set(["nope"]), nodeMap)]).toEqual([]);
  });

  it("returns empty set for empty expanded set", () => {
    expect(collectExpandedChildren(new Set(), nodeMap).size).toBe(0);
  });

  it("handles nodes without a children array", () => {
    const m = map([{ id: "x", top: "0" }]);
    expect(collectExpandedChildren(new Set(["x"]), m).size).toBe(0);
  });
});

describe("needsSortBump", () => {
  it("bumps when current sort is not greater than sibling max", () => {
    expect(needsSortBump(0, 0)).toBe(true);
    expect(needsSortBump(3, 3)).toBe(true);
    expect(needsSortBump(2, 5)).toBe(true);
  });

  it("keeps when current sort is greater than sibling max", () => {
    expect(needsSortBump(5, 3)).toBe(false);
    expect(needsSortBump(1, 0)).toBe(false);
  });

  it("treats missing values as 0", () => {
    expect(needsSortBump(undefined, undefined)).toBe(true);
    expect(needsSortBump("", "")).toBe(true);
  });
});

describe("canSwapNodes", () => {
  it("allows siblings under the same non-root parent", () => {
    expect(canSwapNodes({ id: "a", top: "p" }, { id: "b", top: "p" })).toBe(true);
  });

  it("rejects nodes under different parents", () => {
    expect(canSwapNodes({ id: "a", top: "p" }, { id: "b", top: "q" })).toBe(false);
  });

  it("rejects the same node", () => {
    expect(canSwapNodes({ id: "a", top: "p" }, { id: "a", top: "p" })).toBe(false);
  });

  it("rejects root-level nodes", () => {
    expect(canSwapNodes({ id: "a", top: "0" }, { id: "b", top: "0" })).toBe(false);
  });

  it("rejects missing nodes or parents", () => {
    expect(canSwapNodes(null, { id: "b", top: "p" })).toBe(false);
    expect(canSwapNodes({ id: "a" }, { id: "b" })).toBe(false);
  });
});

describe("applySwapSorts", () => {
  const notes = () => [
    { id: "a", sort: 1 },
    { id: "b", sort: 5 },
    { id: "c", sort: 3 },
  ];

  it("swaps the sort values and re-sorts", () => {
    const next = applySwapSorts(notes(), { id: "a", sort: 1 }, { id: "b", sort: 5 });
    expect(next.map((n) => n.id)).toEqual(["b", "c", "a"]);
    expect(next.map((n) => n.sort)).toEqual([1, 3, 5]);
  });

  it("keeps stable order when both sorts are equal", () => {
    const list = [
      { id: "a", sort: 0 },
      { id: "b", sort: 0 },
      { id: "c", sort: 2 },
    ];
    const next = applySwapSorts(list, { id: "a", sort: 0 }, { id: "b", sort: 0 });
    expect(next.map((n) => n.id)).toEqual(["a", "b", "c"]);
  });

  it("returns the input unchanged when arguments are missing", () => {
    const list = notes();
    expect(applySwapSorts(list, null, { id: "b", sort: 5 })).toBe(list);
    expect(applySwapSorts(null, { id: "a" }, { id: "b" })).toBeNull();
  });
});

describe("filterSiblingsByName", () => {
  const list = [
    { id: "a", name: "Alpha" },
    { id: "b", name: "beta" },
    { id: "c", name: "Gamma" },
  ];

  it("returns all siblings for an empty keyword", () => {
    expect(filterSiblingsByName(list, "")).toBe(list);
    expect(filterSiblingsByName(list, "   ")).toBe(list);
    expect(filterSiblingsByName(list, undefined)).toBe(list);
  });

  it("filters case-insensitively by name substring", () => {
    expect(filterSiblingsByName(list, "ALP").map((s) => s.id)).toEqual(["a"]);
    expect(filterSiblingsByName(list, "a").map((s) => s.id)).toEqual(["a", "b", "c"]);
  });

  it("returns an empty array when nothing matches", () => {
    expect(filterSiblingsByName(list, "zzz")).toEqual([]);
  });
});

describe("collectVisibleIdsToDepth", () => {
  const nodes = [
    { id: "r", top: "0" },
    { id: "a", top: "r" },
    { id: "b", top: "r" },
    { id: "a1", top: "a" },
    { id: "a2", top: "a" },
    { id: "a11", top: "a1" },
    { id: "orphan", top: "missing" },
  ];

  it("includes root and two levels of descendants by default", () => {
    expect([...collectVisibleIdsToDepth(nodes, "r")].sort()).toEqual(
      ["a", "a1", "a2", "b", "r"],
    );
  });

  it("respects an explicit maxDepth", () => {
    expect([...collectVisibleIdsToDepth(nodes, "r", 0)]).toEqual(["r"]);
    expect([...collectVisibleIdsToDepth(nodes, "r", 1)].sort()).toEqual(["a", "b", "r"]);
  });

  it("works for a focused subtree", () => {
    expect([...collectVisibleIdsToDepth(nodes, "a", 1)].sort()).toEqual(["a", "a1", "a2"]);
  });

  it("excludes unreachable nodes when the root is missing", () => {
    expect(collectVisibleIdsToDepth(nodes, "nope").size).toBe(0);
  });

  it("does not include nodes whose parent is absent from the input", () => {
    expect(collectVisibleIdsToDepth(nodes, "r").has("orphan")).toBe(false);
  });

  it("handles empty inputs and cycles", () => {
    expect(collectVisibleIdsToDepth([], "r").size).toBe(0);
    expect(collectVisibleIdsToDepth(null, "r").size).toBe(0);
    expect(collectVisibleIdsToDepth([{ id: "x", top: "y" }, { id: "y", top: "x" }], "x", 5))
      .toEqual(new Set(["x", "y"]));
  });
});

describe("collectExpandedFromVisible", () => {
  // 构建带 children 的 nodeMap（collectExpandedFromVisible 依赖 children）
  function buildMap(nodes) {
    const m = new Map();
    for (const n of nodes) m.set(n.id, { ...n, children: [] });
    for (const n of nodes) {
      if (n.top && n.top !== "0" && m.has(n.top)) m.get(n.top).children.push(m.get(n.id));
    }
    return m;
  }

  const tree = [
    { id: "r", top: "0" },
    { id: "a", top: "r" },
    { id: "b", top: "r" },
    { id: "a1", top: "a" },
    { id: "a2", top: "a" },
    { id: "a11", top: "a1" },
  ];

  it("marks a node expanded when at least one child is visible", () => {
    const map = buildMap(tree);
    expect([...collectExpandedFromVisible(new Set(["r", "a", "b"]), map)].sort())
      .toEqual(["r"]);
  });

  it("does not mark leaf nodes", () => {
    const map = buildMap(tree);
    expect(collectExpandedFromVisible(new Set(["r", "a", "b", "a1", "a2"]), map).has("a1")).toBe(false);
  });

  it("does not mark a node whose children are not visible", () => {
    const map = buildMap(tree);
    // a1 可见但其子 a11 不可见 → a1 不展开
    const set = new Set(["r", "a", "b", "a1", "a2"]);
    expect(collectExpandedFromVisible(set, map).has("a1")).toBe(false);
  });

  it("merges across multiple parents without duplicates", () => {
    const map = buildMap(tree);
    const expanded = collectExpandedFromVisible(new Set(["r", "a", "b", "a1", "a2"]), map);
    expect(expanded.size).toBe(2); // 只有 r、a
  });

  it("handles null / empty inputs", () => {
    expect(collectExpandedFromVisible(null, new Map()).size).toBe(0);
    expect(collectExpandedFromVisible(new Set(), new Map()).size).toBe(0);
    expect(collectExpandedFromVisible(new Set(["x"]), null).size).toBe(0);
  });

  it("regression: two visible levels mark layer-2 parents expanded", () => {
    // 可见集 = 根 + 根下 2 层（共 3 层，对应默认展开层数 3）
    const map = buildMap(tree);
    const visible = collectVisibleIdsToDepth(tree, "r", 2); // {r,a,b,a1,a2}
    const expanded = collectExpandedFromVisible(visible, map);
    // r 与 a（第二层）都有可见子节点 → 展开；a1 的子 a11 在第 4 层不可见 → 不展开
    expect([...expanded].sort()).toEqual(["a", "r"]);
  });
});
