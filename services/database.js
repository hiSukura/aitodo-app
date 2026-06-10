// 数据库服务封装
const Database = require('better-sqlite3');
const path = require('path');
const { log } = require('../middleware/logger');

const DB_PATH = path.join(__dirname, '..', 'tasks.db');

function createDatabase() {
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      time TEXT,
      status TEXT DEFAULT 'pending',
      priority TEXT DEFAULT 'normal',
      remind INTEGER DEFAULT 0,
      remind_at TEXT,
      source TEXT DEFAULT 'manual',
      tags TEXT,
      ai_confidence REAL,
      owner TEXT DEFAULT '黄裕',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS uploads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER,
      file_path TEXT,
      file_type TEXT,
      ocr_text TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
    CREATE INDEX IF NOT EXISTS idx_tasks_remind ON tasks(remind, remind_at);
    CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks(priority);
    CREATE INDEX IF NOT EXISTS idx_tasks_created ON tasks(created_at);
  `);

  log('INFO', '数据库初始化完成');
  return db;
}

const db = createDatabase();

// 获取所有任务
function getAllTasks(search = '', filter = {}, sort = 'priority') {
  let sql = 'SELECT * FROM tasks WHERE 1=1';
  const params = [];

  // 搜索
  if (search) {
    sql += ' AND (title LIKE ? OR tags LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }

  // 状态筛选
  if (filter.status) {
    sql += ' AND status = ?';
    params.push(filter.status);
  }

  // 优先级筛选
  if (filter.priority) {
    sql += ' AND priority = ?';
    params.push(filter.priority);
  }

  // 日期范围筛选
  if (filter.dateFrom) {
    sql += ' AND time >= ?';
    params.push(filter.dateFrom);
  }
  if (filter.dateTo) {
    sql += ' AND time <= ?';
    params.push(filter.dateTo);
  }

  // 排序
  if (sort === 'priority') {
    sql += ` ORDER BY
      CASE status
        WHEN 'urgent' THEN 1
        WHEN 'today' THEN 2
        WHEN 'follow' THEN 3
        WHEN 'pending' THEN 4
        WHEN 'done' THEN 5
        ELSE 6
      END,
      CASE priority
        WHEN 'high' THEN 1
        WHEN 'normal' THEN 2
        WHEN 'low' THEN 3
        ELSE 4
      END,
      updated_at DESC`;
  } else if (sort === 'date') {
    sql += ' ORDER BY time ASC NULLS LAST, updated_at DESC';
  } else if (sort === 'recent') {
    sql += ' ORDER BY updated_at DESC';
  }

  return db.prepare(sql).all(...params);
}

// 获取任务统计
function getTaskStats() {
  const stats = db.prepare('SELECT status, COUNT(*) as count FROM tasks GROUP BY status').all();

  const result = { urgent: 0, today: 0, follow: 0, pending: 0, done: 0, total: 0 };
  stats.forEach(s => {
    if (result.hasOwnProperty(s.status)) {
      result[s.status] = s.count;
    }
    result.total += s.count;
  });
  return result;
}

// 获取趋势数据（按天统计新增/完成）
function getTaskTrends(days = 30) {
  const created = db.prepare(`
    SELECT substr(created_at, 1, 10) as date, COUNT(*) as count
    FROM tasks
    WHERE created_at >= datetime('now', '-' || ? || ' days', 'localtime')
    GROUP BY date ORDER BY date
  `).all(days);

  const completed = db.prepare(`
    SELECT substr(updated_at, 1, 10) as date, COUNT(*) as count
    FROM tasks
    WHERE status = 'done' AND updated_at >= datetime('now', '-' || ? || ' days', 'localtime')
    GROUP BY date ORDER BY date
  `).all(days);

  return { created, completed };
}

// 新增任务
function addTask(data) {
  const stmt = db.prepare(`
    INSERT INTO tasks (title, time, status, priority, remind, remind_at, source, tags, ai_confidence)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    data.title,
    data.time || null,
    data.status || 'pending',
    data.priority || 'normal',
    data.remind ? 1 : 0,
    data.remind_at || null,
    data.source || 'manual',
    data.tags || null,
    data.ai_confidence || null
  );
  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(info.lastInsertRowid);
}

// 批量新增任务
function addTasks(taskList) {
  const stmt = db.prepare(`
    INSERT INTO tasks (title, time, status, priority, source, tags, ai_confidence)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMany = db.transaction((items) => {
    const results = [];
    for (const item of items) {
      const info = stmt.run(
        item.title,
        item.time || null,
        item.status || 'pending',
        item.priority || 'normal',
        item.source || 'ai',
        item.tags || null,
        item.ai_confidence || null
      );
      results.push(db.prepare('SELECT * FROM tasks WHERE id = ?').get(info.lastInsertRowid));
    }
    return results;
  });

  return insertMany(taskList);
}

// 更新任务
function updateTask(id, updates) {
  const allowedFields = ['title', 'time', 'status', 'priority', 'remind', 'remind_at', 'tags', 'ai_confidence'];
  const fields = [];
  const values = [];

  for (const [key, value] of Object.entries(updates)) {
    if (allowedFields.includes(key)) {
      fields.push(`${key} = ?`);
      values.push(value);
    }
  }

  if (fields.length === 0) return null;

  fields.push("updated_at = datetime('now','localtime')");
  values.push(id);

  const stmt = db.prepare(`UPDATE tasks SET ${fields.join(', ')} WHERE id = ?`);
  const info = stmt.run(...values);

  if (info.changes === 0) return null;

  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
}

// 批量更新任务状态
function batchUpdateStatus(ids, status) {
  const stmt = db.prepare(`
    UPDATE tasks SET status = ?, updated_at = datetime('now','localtime') WHERE id = ?
  `);
  const batch = db.transaction(() => {
    let count = 0;
    for (const id of ids) {
      const info = stmt.run(status, id);
      count += info.changes;
    }
    return count;
  });
  return batch();
}

// 批量删除任务
function batchDelete(ids) {
  const stmt = db.prepare('DELETE FROM tasks WHERE id = ?');
  const batch = db.transaction(() => {
    let count = 0;
    for (const id of ids) {
      const info = stmt.run(id);
      count += info.changes;
    }
    return count;
  });
  return batch();
}

// 删除单条任务
function deleteTask(id) {
  const info = db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  return info.changes > 0;
}

// 获取单条任务
function getTaskById(id) {
  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
}

// 导出所有任务
function exportTasks(format = 'json') {
  const tasks = db.prepare('SELECT * FROM tasks ORDER BY updated_at DESC').all();
  return tasks;
}

module.exports = {
  getAllTasks,
  getTaskStats,
  getTaskTrends,
  addTask,
  addTasks,
  updateTask,
  batchUpdateStatus,
  batchDelete,
  deleteTask,
  getTaskById,
  exportTasks
};
