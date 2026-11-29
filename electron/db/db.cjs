const { app, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { getBasePath } = require('../window/window.cjs');
const { search, reset } = require('./search.cjs');
const { migrateNotes } = require('./schema.cjs');
const { openDatabaseWithRecovery } = require('./recovery.cjs');
const { shouldRebuildFts } = require('./ftsSync.cjs');
const { waitForWriteGate } = require('./writeGate.cjs');

let db = null;
let isInitialized = false;
let currentDbPath = null;
let currentExtensionPath = null;

function getDb() {
    return db;
}

function closeDatabase() {
    if (db) {
        try {
            db.close();
            console.log('Database closed successfully');
        } catch (e) {
            console.error('Error closing database:', e);
        }
        db = null;
    }
    isInitialized = false;
    currentDbPath = null;
    currentExtensionPath = null;
    reset();
}

function initializeDatabase(storagePath) {
    // If already initialized, close first
    if (isInitialized && db) {
        closeDatabase();
    }

    // Use storagePath/.data as the database file location
    const dbDir = storagePath;
    const dbPath = path.join(dbDir, '.data');
    currentDbPath = dbPath;
    console.log('Database path:', dbPath);

    // Ensure storage path exists
    if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
    }

    const setupDatabase = (conn) => {
        // 加载插件（WAL + libsimple 扩展）：扩展需在健康检查前就位，
        // 否则 quick_check 触碰 FTS 表时会因缺少 simple 分词器报错
        loadPlugins(conn);

        // 健康检查：损坏页在这里显式抛出，不依赖后续某条 SQL 恰好命中
        const check = conn.pragma('quick_check', { simple: true });
        if (String(check).toLowerCase() !== 'ok') {
            const error = new Error(`database quick_check failed: ${check}`);
            error.code = 'SQLITE_CORRUPT';
            throw error;
        }

        conn.exec(`
            create table if not exists notes(
                id TEXT primary key not null,
                name TEXT,
                content TEXT,
                alias TEXT,
                top TEXT,
                left TEXT,
                sort INTEGER DEFAULT 0
            );
        `);

        // 迁移：新增 delete / last_up_time 列，清理历史软删除表
        migrateNotes(conn);

        // 创建 FTS5 全文搜索虚拟表（使用 simple_tokenizer 支持中文分词）
        // id 列使用 UNINDEXED 表示不参与搜索，只存储用于关联
        const hadFts = Boolean(conn.prepare(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'notes_fts'",
        ).get());
        conn.exec(`
            CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
                id UNINDEXED,
                content,
                tokenize='simple'
            );
        `);

        // 创建触发器：插入时同步到 FTS 表
        conn.exec(`
            CREATE TRIGGER IF NOT EXISTS notes_ai AFTER INSERT ON notes BEGIN
                INSERT INTO notes_fts(rowid, id, content) VALUES (NEW.rowid, NEW.id, COALESCE(NEW.content, ''));
            END;
        `);

        // 创建触发器：更新时同步到 FTS 表（只更新 content，id 不变）
        conn.exec(`
            CREATE TRIGGER IF NOT EXISTS notes_au AFTER UPDATE ON notes BEGIN
                UPDATE notes_fts SET content = COALESCE(NEW.content, '') WHERE id = NEW.id;
            END;
        `);

        // 创建触发器：删除时同步到 FTS 表
        conn.exec(`
            CREATE TRIGGER IF NOT EXISTS notes_ad AFTER DELETE ON notes BEGIN
                DELETE FROM notes_fts WHERE rowid = OLD.rowid;
            END;
        `);

        // 仅在索引新建或与 notes 行数不一致时全量回填；日常同步由上方触发器完成。
        // 无条件重建会让每次启动都付出 O(正文总量) 的索引成本。
        const notesCount = conn.prepare('SELECT COUNT(*) AS c FROM notes').get().c;
        const ftsCount = conn.prepare('SELECT COUNT(*) AS c FROM notes_fts').get().c;
        if (shouldRebuildFts({ hadFts, notesCount, ftsCount })) {
            conn.exec(`
                DELETE FROM notes_fts;
                INSERT INTO notes_fts(rowid, id, content)
                SELECT rowid, id, COALESCE(content, '') FROM notes;
            `);
        }
    };

    // 损坏库自动隔离重建：setup 抛 SQLITE_CORRUPT/NOTADB 时备份原文件并重来
    const { db: connection, recovered, backupPaths } = openDatabaseWithRecovery(dbPath, setupDatabase);
    db = connection;

    // Mark as initialized
    isInitialized = true;

    if (recovered) {
        console.warn('[db] 数据库损坏，已隔离并重建:', backupPaths);
    }

    // Set hidden attribute on Windows
    if (process.platform === 'win32') {
        try {
            const { execSync } = require('child_process');
            // Use attrib command to set hidden attribute on the .data file
            execSync(`attrib +H "${dbPath}"`, { windowsHide: true });
        } catch (e) {
            console.log('Could not set hidden attribute:', e);
        }
    }

    // Register dbQuery handler only once
    if (!initializeDatabase.handlersRegistered) {
        ipcMain.handle('dbQuery', async (event, sql, params = []) => {
            const isSelect = typeof sql === 'string' && sql.trim().toUpperCase().startsWith('SELECT');
            try {
                // 对账期间挂起写入：避免「先写库、后写文件」的新节点被对账当作孤儿删除
                if (!isSelect) await waitForWriteGate();
                const stmt = db.prepare(sql);
                if (isSelect) {
                    return stmt.all(...params);
                } else {
                    return stmt.run(...params);
                }
            } catch (err) {
                if (isSelect) {
                    console.error('DB Error (read):', err);
                } else {
                    const preview = String(sql).replace(/\s+/g, ' ').slice(0, 160);
                    console.error('DB Error (write):', preview, err);
                }
                return null;
            }
        });
        ipcMain.handle('searchNotes', (event, keyword) => {
            if (!currentDbPath || !currentExtensionPath) return [];
            return search(keyword, currentDbPath, currentExtensionPath);
        });
        initializeDatabase.handlersRegistered = true;
    }

    function loadPlugins(db) {
        db.pragma('journal_mode = WAL');

        // 允许加载扩展
        db.loadExtension = db.loadExtension || db.loadExtension;
        // 加载插件
        loadFts5(db);
    };

    function getRealArch() {
        if (process.platform === 'darwin') {
            try {
                return execSync('uname -m').toString().trim();
            } catch { }
        }

        if (process.platform === 'win32') {
            return (
                process.env.PROCESSOR_ARCHITEW6432 ||
                process.env.PROCESSOR_ARCHITECTURE
            );
        }

        return process.arch;
    }

    function resolveExt() {
        const map = {
            win32: 'dll',
            darwin: 'dylib',
            linux: 'so',
        };
        return map[process.platform];
    }

    function normalizeArch(arch) {
        if (arch === 'x86_64' || arch === 'AMD64') return 'x64';
        if (arch === 'arm64') return 'arm64';
        return 'x86';
    }

    function loadFts5(db) {
        const arch = normalizeArch(getRealArch());
        const ext = resolveExt();

        const basePath = getBasePath();
        // 打包后资源目录（关键）

        const filePath = path.join(
            basePath,
            'sqlite-plugins',
            `${process.platform}-${arch}`,
            `libsimple.${ext}`
        );

        console.log('Load extension:', filePath);

        currentExtensionPath = filePath;
        db.loadExtension(filePath);

        // 打印 libsimple 提供的所有函数
        const functions = db.prepare(`
            SELECT name, type
            FROM pragma_function_list
            WHERE name LIKE 'simple%' OR name LIKE 'jieba%'
        `).all();
        console.log('libsimple functions:', JSON.stringify(functions, null, 2));
    }

    return { recovered, backupPaths };
}

module.exports = { initializeDatabase, getDb, closeDatabase, isInitialized: () => isInitialized }



