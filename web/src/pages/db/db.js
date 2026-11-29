export function escapeLike(keyword) {
    return keyword.replace(/[\\%_]/g, (c) => '\\' + c);
}

// 脑图列表只需要结构字段，不传输正文（正文按笔记单独读取）。
// 内部常量，禁止把外部输入拼进 SELECT 列表。
export const NOTE_LIST_COLUMNS = 'id, name, alias, top, "left", sort, category, availability, availability_reason';

class Table {
    constructor(tableName) {
        this.tableName = tableName;
    }


    async insert(data) {
        const payload = { ...data, last_up_time: data.last_up_time ?? new Date().toISOString() };
        const keys = Object.keys(payload).join(", ");
        const placeholders = Object.keys(payload).map(() => "?").join(", ");
        const values = Object.values(payload);
        const sql = `INSERT INTO ${this.tableName} (${keys}) VALUES (${placeholders})`;
        return await window.api.dbQuery(sql, values);
    }

    // 写库校验：dbQuery 写失败会返回 null（主进程 catch 后 return null）。
    // 失败重试一次；仍失败则按 id 复核（并发对账可能已插入同 id），都失败才返回 false。
    async insertVerified(data) {
        const res = await this.insert(data);
        if (res) return true;
        await new Promise((resolve) => setTimeout(resolve, 150));
        const retry = await this.insert(data);
        if (retry) return true;
        const rows = await this.select({ id: data.id });
        return Array.isArray(rows) && rows.length > 0;
    }

    async select(whereClause = "", orderBy = "", limit = "", options = {}) {
        const { includeDeleted = false, columns = "*" } = options;
        const values = [];
        const conditions = [];
        if (whereClause) {
            for (const k of Object.keys(whereClause)) {
                conditions.push(`${k} = ?`);
                values.push(whereClause[k]);
            }
        }
        if (!includeDeleted) conditions.push(`"delete" = 0`);
        let sql = `SELECT ${columns} FROM ${this.tableName}`;
        if (conditions.length) sql += ` WHERE ${conditions.join(" AND ")}`;
        const order = orderBy || '"sort" ASC, rowid ASC';
        if (order) sql += ` ORDER BY ${order}`;
        if (limit) sql += ` LIMIT ${limit}`;
        return await window.api.dbQuery(sql, values);
    }

    async nextSort() {
        const rows = await window.api.dbQuery(`SELECT MAX(sort) AS m FROM ${this.tableName}`);
        return (Number(rows?.[0]?.m) || 0) + 1;
    }

    async count(whereClause = {}) {
        const results = await this.select(whereClause);
        return results.length;
    }

    async update(where, data) {
        const payload = { ...data, last_up_time: new Date().toISOString() };
        const setKeys = Object.keys(payload).map(k => `${k} = ?`).join(',');
        const setValues = Object.values(payload);

        const whereKeys = Object.keys(where).map(k => `${k} = ?`).join(' AND ');
        const whereValues = Object.values(where);

        const sql = `UPDATE ${this.tableName} SET ${setKeys} WHERE ${whereKeys}`;
        return await window.api.dbQuery(sql, [...setValues, ...whereValues]);
    }

    async delete(where) {
        const whereKeys = Object.keys(where).map(k => `${k} = ?`).join(' AND ');
        const whereValues = Object.values(where);
        const sql = `DELETE FROM ${this.tableName} WHERE ${whereKeys}`;
        return await window.api.dbQuery(sql, whereValues);
    }


    /**
     * 从带 <mark> 标签的内容中提取多个匹配片段
     * @param {string} content - 带<mark>标签的内容
     * @param {number} radius - 每个匹配点前后保留的字符数
     * @param {number} maxSnippetLength - 最大 snippet 长度
     * @returns {Array} snippet 数组
     */
    generateSnippets(html, options = {}) {
        const {
            context = 20,
            maxLength = 200,
            ellipsis = '...'
        } = options;

        if (!html) return '';

        // 1️⃣ 找所有 <mark>...</mark>
        const regex = /<mark>(.*?)<\/mark>/g;
        let match;
        const ranges = [];

        while ((match = regex.exec(html)) !== null) {
            ranges.push({
                start: match.index,
                end: match.index + match[0].length
            });
        }

        if (ranges.length === 0) {
            return html.slice(0, maxLength);
        }

        // 2️⃣ 扩展范围（前后 context）
        const expanded = ranges.map(r => ({
            start: Math.max(0, r.start - context),
            end: Math.min(html.length, r.end + context)
        }));

        // 3️⃣ 合并重叠区间
        expanded.sort((a, b) => a.start - b.start);

        const merged = [];
        for (const cur of expanded) {
            if (!merged.length) {
                merged.push(cur);
            } else {
                const last = merged[merged.length - 1];
                if (cur.start <= last.end) {
                    last.end = Math.max(last.end, cur.end);
                } else {
                    merged.push(cur);
                }
            }
        }

        // 4️⃣ 截取片段并拼接
        let result = '';
        for (const r of merged) {
            let part = html.slice(r.start, r.end);

            if (result.length > 0) {
                result += ellipsis;
            }

            result += part;

            if (result.length >= maxLength) break;
        }

        // 5️⃣ 最终长度裁剪
        if (result.length > maxLength) {
            result = result.slice(0, maxLength);
        }
        console.log('length:', result.length, 'content:', result);
        result = this.fixHtml(result);
        return result;
    }
    fixHtml(html) {
        // 1️⃣ 修复未闭合 <mark>
        const openMarks = (html.match(/<mark>/g) || []).length;
        const closeMarks = (html.match(/<\/mark>/g) || []).length;

        if (openMarks > closeMarks) {
            html += '</mark>';
        }

        // 2️⃣ 去掉被截断的标签（比如 <br / 被截断）
        html = html.replace(/<[^>]*$/, '');

        return html;
    }
    /**
     * 全文搜索 - 基于 FTS5 虚拟表和 libsimple 中文分词
     * @param {string} keyword - 搜索关键词
     * @returns {Promise<Array>} 搜索结果，包含 id、name、snippets、firstSnippet
     */
    async search(keyword) {
        const rows = await window.api.searchNotes(keyword);
        return (rows || []).map((item) => ({
            ...item,
            snippets: this.generateSnippets(item.content, { maxLength: 100 }),
        }));
    }

    async searchByName(keyword) {
        const escaped = escapeLike(keyword);
        const sql = `SELECT id, name FROM notes WHERE name LIKE ? ESCAPE '\\' AND "delete" = 0 LIMIT 100`;
        return await window.api.dbQuery(sql, [`%${escaped}%`]);
    }

    async findBacklinks(noteId) {
        const escaped = escapeLike(noteId);
        const sql = `SELECT id, name FROM notes WHERE id != ? AND (content LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\') AND "delete" = 0`;
        return await window.api.dbQuery(sql, [noteId, `%[[${escaped}|%`, `%[[${escaped}]]%`]);
    }
}
class Database {
    constructor(tables = []) {
        for (const tableName of tables) {
            this[tableName] = new Table(tableName);
        }
    }
}

const db = new Database(['notes']);

export default db;