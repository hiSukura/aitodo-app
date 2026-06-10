// AI 智能待办中心 - 后端服务（智谱 AI 驱动）
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

// 加载环境变量
require('dotenv').config();
const { normalizeTaskTime, normalizeTasksTimes } = require('./api/time');

const app = express();
const PORT = process.env.PORT || 3001;

// ========== 中间件 ==========
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// 文件上传配置
const upload = multer({
  dest: path.join(__dirname, 'uploads'),
  limits: { fileSize: 20 * 1024 * 1024 } // 20MB
});

// ========== 数据库初始化 ==========
const dbPath = path.join(__dirname, 'tasks.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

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
`);
console.log('✅ 数据库初始化完成');

// ========== 智谱 AI 服务封装 ==========
const ZHIPU_API_KEY = process.env.ZHIPU_API_KEY || '';
const ZHIPU_BASE_URL = 'https://open.bigmodel.cn/api/paas/v4';

function callZhipuAI(messages, model = 'glm-4-flash-250414') {
  return new Promise((resolve, reject) => {
    if (!ZHIPU_API_KEY) {
      return reject(new Error('未配置 ZHIPU_API_KEY，请在 .env 文件中设置'));
    }
    const body = JSON.stringify({
      model: model,
      messages: messages,
      temperature: 0.7,
      max_tokens: 2048
    });
    const options = {
      hostname: 'open.bigmodel.cn', port: 443,
      path: '/api/paas/v4/chat/completions', method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${ZHIPU_API_KEY}`,
        'Content-Length': Buffer.byteLength(body)
      }
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.error) {
            reject(new Error(parsed.error.message || '智谱AI调用失败'));
          } else {
            resolve(parsed.choices[0].message.content);
          }
        } catch (e) {
          reject(new Error(`解析AI响应失败: ${data.substring(0, 200)}`));
        }
      });
    });
    req.on('error', (e) => reject(e));
    req.write(body);
    req.end();
  });
}

async function extractTasksFromText(text) {
  const today = new Date().toISOString().split('T')[0];
  const weekday = ['周日','周一','周二','周三','周四','周五','周六'][new Date().getDay()];

  const prompt = `你是一个待办提取助手。请逐句分析以下消息，找出所有安排给"黄裕"的任务。

【今日】${today}（${weekday}）

【核心要求】
1. 逐句扫描原文，凡是"@黄裕"或"黄裕"被要求做的事，都提取为一条待办。
2. 标题(title)：只写动作，如"汇总复盘每日问题""盘点部门待办进度"，不超过20字。
3. 时间(time)：原文怎么说就怎么写，如"本周前""周三前""下周"。没提到就写null。
4. 状态(status)：urgent(紧急/逾期/截止日<=今天), today(今天要做), follow(跟进/复盘/持续), pending(普通)
5. 优先级(priority)：high(领导安排/考核相关), normal(常规), low(长期)
6. 标签(tags)：1-2个关键词，逗号分隔

【重要】不要合并任务，不要漏掉任务。每条@黄裕的安排都要单独一条。

【输出格式】只输出JSON数组，字段名必须是title/time/status/priority/tags：`;

  const fullPrompt = `${prompt}\n\n【消息内容】\n"""\n${text}\n"""\n\n【黄裕的待办列表】`;

  const result = await callZhipuAI([
    { role: 'system', content: '你是一个专业的待办事项提取助手，只输出JSON格式结果，不要输出其他任何文字。' },
    { role: 'user', content: fullPrompt }
  ], 'glm-4-flash-250414');

  const jsonMatch = result.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    return normalizeTasksTimes(JSON.parse(jsonMatch[0]));
  }
  throw new Error('AI返回格式异常，无法解析为JSON');
}

async function extractTasksFromImage(imageBase64, mimeType = 'image/png') {
  const today = new Date().toISOString().split('T')[0];
  const weekday = ['周日','周一','周二','周三','周四','周五','周六'][new Date().getDay()];

  const prompt = `分析这张截图，提取所有属于"黄裕"的待办事项。今天是${today}（${weekday}）。

规则：
1. 只提取黄裕的任务，忽略其他人的。
2. 标题精简，只写"做什么"，15字以内，不写细节。
3. 时间直接写原文描述，如"本周五""周三前""6月5日"，不要换算。
4. 没提到时间的写null。
5. 同一件事只保留一条。

状态：urgent(紧急/逾期), today(今天), follow(跟进), pending(普通), done(已完成)
优先级：high(考核/领导安排), normal(常规), low(长期)

输出JSON数组，仅输出JSON：
[
  {"title":"示例","time":"本周五","status":"today","priority":"high","tags":"标签"}
]`;

  const result = await callZhipuAI([
    {
      role: 'user',
      content: [
        { type: 'text', text: prompt },
        {
          type: 'image_url',
          image_url: { url: `data:${mimeType};base64,${imageBase64}` }
        }
      ]
    }
  ], 'glm-4.6v-flash');

  const jsonMatch = result.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    return normalizeTasksTimes(JSON.parse(jsonMatch[0]));
  }
  throw new Error('AI图片识别返回格式异常');
}

async function generateAISummary(tasks) {
  const taskList = tasks.map(t =>
    `[${t.status}] ${t.title} | 截止: ${t.time || '无'} | 来源: ${t.source}`
  ).join('\n');

  const statusCount = {
    urgent: tasks.filter(t => t.status === 'urgent').length,
    today: tasks.filter(t => t.status === 'today').length,
    follow: tasks.filter(t => t.status === 'follow').length,
    pending: tasks.filter(t => t.status === 'pending').length,
    done: tasks.filter(t => t.status === 'done').length,
  };

  const prompt = `你是一个专业的工作助手，请基于以下待办事项数据，生成一份工作周报总结。

当前任务统计：
- 紧急/逾期: ${statusCount.urgent} 项
- 今日待办: ${statusCount.today} 项
- 跟进中: ${statusCount.follow} 项
- 待执行: ${statusCount.pending} 项
- 已完成: ${statusCount.done} 项

详细任务列表：
${taskList}

请输出以下内容（JSON格式）：
{
  "overview": "整体工作概况（2-3句话）",
  "highlights": ["本周重点事项1", "本周重点事项2"],
  "risks": ["风险预警1", "风险预警2"],
  "suggestions": ["优先级建议1", "优先级建议2"],
  "nextWeek": ["下周计划1", "下周计划2"],
  "completionRate": "完成率评估（百分比）"
}`;

  const result = await callZhipuAI([
    { role: 'system', content: '你是一个专业的工作助手，擅长总结分析和风险预警。只输出JSON格式结果。' },
    { role: 'user', content: prompt }
  ], 'glm-4-flash-250414');

  const jsonMatch = result.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    return JSON.parse(jsonMatch[0]);
  }
  throw new Error('AI周报生成格式异常');
}

// ========== API 路由 ==========
app.get('/api/tasks', (req, res) => {
  try {
    const tasks = db.prepare(`
      SELECT * FROM tasks ORDER BY
        CASE status
          WHEN 'urgent' THEN 1 WHEN 'today' THEN 2
          WHEN 'follow' THEN 3 WHEN 'pending' THEN 4
          WHEN 'done' THEN 5 ELSE 6
        END, updated_at DESC
    `).all();
    res.json({ success: true, tasks });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/tasks/stats', (req, res) => {
  try {
    const stats = db.prepare(`SELECT status, COUNT(*) as count FROM tasks GROUP BY status`).all();
    const result = { urgent: 0, today: 0, follow: 0, pending: 0, done: 0, total: 0 };
    stats.forEach(s => {
      if (result.hasOwnProperty(s.status)) result[s.status] = s.count;
      result.total += s.count;
    });
    res.json({ success: true, stats: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/tasks', (req, res) => {
  try {
    const { title, time, status, priority, remind, remind_at, source, tags, ai_confidence } = req.body;
    if (!title) return res.status(400).json({ success: false, error: '标题不能为空' });
    const stmt = db.prepare(`INSERT INTO tasks (title, time, status, priority, remind, remind_at, source, tags, ai_confidence) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const info = stmt.run(title, time ? normalizeTaskTime(time) : null, status || 'pending', priority || 'normal', remind ? 1 : 0, remind_at || null, source || 'manual', tags || null, ai_confidence || null);
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(info.lastInsertRowid);
    res.json({ success: true, task });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/tasks/batch', (req, res) => {
  try {
    const { tasks } = req.body;
    if (!Array.isArray(tasks) || tasks.length === 0) return res.status(400).json({ success: false, error: '任务列表不能为空' });
    const stmt = db.prepare(`INSERT INTO tasks (title, time, status, priority, source, tags, ai_confidence) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const insertMany = db.transaction((items) => {
      const results = [];
      for (const item of items) {
        const info = stmt.run(item.title, item.time ? normalizeTaskTime(item.time) : null, item.status || 'pending', item.priority || 'normal', item.source || 'ai', item.tags || null, item.ai_confidence || null);
        results.push(db.prepare('SELECT * FROM tasks WHERE id = ?').get(info.lastInsertRowid));
      }
      return results;
    });
    const inserted = insertMany(tasks);
    res.json({ success: true, tasks: inserted, count: inserted.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/tasks/:id', (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    const fields = [];
    const values = [];
    const allowedFields = ['title', 'time', 'status', 'priority', 'remind', 'remind_at', 'tags', 'ai_confidence'];
    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        fields.push(`${key} = ?`);
        values.push(key === 'time' ? (value ? normalizeTaskTime(value) : value) : value);
      }
    }
    if (fields.length === 0) return res.status(400).json({ success: false, error: '没有可更新的字段' });
    fields.push("updated_at = datetime('now','localtime')");
    values.push(id);
    const stmt = db.prepare(`UPDATE tasks SET ${fields.join(', ')} WHERE id = ?`);
    const info = stmt.run(...values);
    if (info.changes === 0) return res.status(404).json({ success: false, error: '任务不存在' });
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
    res.json({ success: true, task });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/tasks/:id', (req, res) => {
  try {
    const info = db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
    if (info.changes === 0) return res.status(404).json({ success: false, error: '任务不存在' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/ai/extract-text', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) return res.status(400).json({ success: false, error: '文本内容不能为空' });
    const tasks = await extractTasksFromText(text);
    res.json({ success: true, tasks });
  } catch (err) {
    console.error('AI文本提取错误:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/ai/extract-image', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: '请上传图片' });
    const filePath = req.file.path;
    const imageBuffer = fs.readFileSync(filePath);
    const base64Image = imageBuffer.toString('base64');
    const mimeType = req.file.mimetype;
    const tasks = await extractTasksFromImage(base64Image, mimeType);
    try { fs.unlinkSync(filePath); } catch (e) {}
    res.json({ success: true, tasks });
  } catch (err) {
    console.error('AI图片提取错误:', err.message);
    if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/ai/extract-image-base64', async (req, res) => {
  try {
    const { image, mimeType } = req.body;
    if (!image) return res.status(400).json({ success: false, error: '图片数据不能为空' });
    const base64Data = image.replace(/^data:image\/\w+;base64,/, '');
    const detectedMime = mimeType || 'image/png';
    const tasks = await extractTasksFromImage(base64Data, detectedMime);
    res.json({ success: true, tasks });
  } catch (err) {
    console.error('AI图片提取错误:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/ai/summary', async (req, res) => {
  try {
    const tasks = db.prepare('SELECT * FROM tasks ORDER BY updated_at DESC').all();
    if (tasks.length === 0) return res.status(400).json({ success: false, error: '暂无任务数据，无法生成周报' });
    const report = await generateAISummary(tasks);
    res.json({ success: true, report });
  } catch (err) {
    console.error('AI周报生成错误:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/config/status', (req, res) => {
  res.json({ success: true, aiConfigured: !!ZHIPU_API_KEY, model: ZHIPU_API_KEY ? '智谱 GLM' : '未配置' });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log('');
  console.log('🚀 AI 智能待办中心 已启动！');
  console.log(`📍 访问地址: http://localhost:${PORT}`);
  console.log(`🤖 智谱 AI: ${ZHIPU_API_KEY ? '已配置 ✅' : '未配置 ❌ (请在 .env 中设置 ZHIPU_API_KEY)'}`);
  console.log('');
});
