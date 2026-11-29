import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import db, { escapeLike, NOTE_LIST_COLUMNS } from "./db.js";

describe("escapeLike", () => {
  it("escapes LIKE wildcards and backslash", () => {
    expect(escapeLike("100%_ok")).toBe("100\\%\\_ok");
    expect(escapeLike("a\\b")).toBe("a\\\\b");
    expect(escapeLike("plain")).toBe("plain");
  });
});

describe("db.notes.select", () => {
  beforeEach(() => {
    vi.stubGlobal("window", {
      api: { dbQuery: vi.fn().mockResolvedValue([]) },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("orders by sort then rowid when orderBy omitted", async () => {
    await db.notes.select();
    expect(window.api.dbQuery).toHaveBeenCalledWith(
      'SELECT * FROM notes WHERE "delete" = 0 ORDER BY "sort" ASC, rowid ASC',
      [],
    );
  });

  it("projects only the requested columns (no content)", async () => {
    await db.notes.select("", "", "", { columns: NOTE_LIST_COLUMNS });
    expect(window.api.dbQuery).toHaveBeenCalledWith(
      'SELECT id, name, alias, top, "left", sort, category, availability, availability_reason FROM notes WHERE "delete" = 0 ORDER BY "sort" ASC, rowid ASC',
      [],
    );
  });
});

describe("db.notes.nextSort", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns MAX(sort)+1", async () => {
    vi.stubGlobal("window", {
      api: { dbQuery: vi.fn().mockResolvedValue([{ m: 7 }]) },
    });
    await expect(db.notes.nextSort()).resolves.toBe(8);
    expect(window.api.dbQuery).toHaveBeenCalledWith("SELECT MAX(sort) AS m FROM notes");
  });

  it("treats null MAX as 0", async () => {
    vi.stubGlobal("window", {
      api: { dbQuery: vi.fn().mockResolvedValue([{ m: null }]) },
    });
    await expect(db.notes.nextSort()).resolves.toBe(1);
  });
});

describe("db.notes.searchByName", () => {
  beforeEach(() => {
    vi.stubGlobal("window", {
      api: { dbQuery: vi.fn().mockResolvedValue([{ id: "1", name: "root" }]) },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("queries name with escaped wildcards and LIMIT 100", async () => {
    const result = await db.notes.searchByName("x%");
    expect(window.api.dbQuery).toHaveBeenCalledWith(
      "SELECT id, name FROM notes WHERE name LIKE ? ESCAPE '\\' AND \"delete\" = 0 LIMIT 100",
      ["%x\\%%"],
    );
    expect(result).toEqual([{ id: "1", name: "root" }]);
  });
});

describe("db.notes.findBacklinks", () => {
  beforeEach(() => {
    vi.stubGlobal("window", {
      api: { dbQuery: vi.fn().mockResolvedValue([{ id: "2", name: "ref" }]) },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("matches both reference formats and excludes the note itself", async () => {
    const result = await db.notes.findBacklinks("abc123");
    expect(window.api.dbQuery).toHaveBeenCalledWith(
      "SELECT id, name FROM notes WHERE id != ? AND (content LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\') AND \"delete\" = 0",
      ["abc123", "%[[abc123|%", "%[[abc123]]%"],
    );
    expect(result).toEqual([{ id: "2", name: "ref" }]);
  });
});

describe("db.notes.search", () => {
  beforeEach(() => {
    vi.stubGlobal("window", {
      api: {
        searchNotes: vi.fn().mockResolvedValue([
          { id: "1", name: "root", content: "hello <mark>world</mark> end" },
        ]),
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("calls searchNotes and adds snippets", async () => {
    const result = await db.notes.search("world");
    expect(window.api.searchNotes).toHaveBeenCalledWith("world");
    expect(result[0]).toHaveProperty("snippets");
    expect(result[0].snippets).toContain("<mark>world</mark>");
  });
});

describe("db.notes.insertVerified", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns true when the first insert succeeds", async () => {
    const dbQuery = vi.fn().mockResolvedValue({ changes: 1 });
    vi.stubGlobal("window", { api: { dbQuery } });
    await expect(db.notes.insertVerified({ id: "x", name: "n" })).resolves.toBe(true);
    expect(dbQuery).toHaveBeenCalledTimes(1);
  });

  it("retries once and succeeds", async () => {
    const dbQuery = vi.fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ changes: 1 });
    vi.stubGlobal("window", { api: { dbQuery } });
    await expect(db.notes.insertVerified({ id: "x" })).resolves.toBe(true);
    expect(dbQuery).toHaveBeenCalledTimes(2);
  });

  it("treats an existing row as success after failed inserts", async () => {
    const dbQuery = vi.fn()
      .mockResolvedValueOnce(null)          // insert #1
      .mockResolvedValueOnce(null)          // insert #2
      .mockResolvedValueOnce([{ id: "x" }]); // select 复核
    vi.stubGlobal("window", { api: { dbQuery } });
    await expect(db.notes.insertVerified({ id: "x" })).resolves.toBe(true);
  });

  it("returns false when insert and verification both fail", async () => {
    const dbQuery = vi.fn().mockResolvedValue(null);
    vi.stubGlobal("window", { api: { dbQuery } });
    await expect(db.notes.insertVerified({ id: "x" })).resolves.toBe(false);
  });
});
