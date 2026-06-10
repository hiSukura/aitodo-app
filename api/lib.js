// 共享工具：智谱 AI 调用 + Vercel KV 数据操作
const https = require('https');
const { normalizeTaskTime, normalizeTasksTimes, formatLocalTimestamp } = require('./time');

// ========== 智谱 AI ==========
const ZHIPU_API_KEY = process.env.ZHIPU_API_KEY || '';

function callZhipuAI(messages, model = 'glm-4-flash-250414') {
  return new Promise((resolve, reject) => {
    if (!ZHIPU_API_KEY) {
      return reject(new Error('未配置 ZHIPU_API_KEY'));
    }

    const body = JSON.stringify({
      model, messages, temperature: 0.7, max_tokens: 2048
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
            reject(new Error(parsed.error.message || 'AI调用失败'));
          } else {
            resolve(parsed.choices[0].message.content);
          }
        } catch (e) {
          reject(new Error(`解析AI响应失败: ${data.substring(0, 200)}`));
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function extractTasksFromText(text) {
  const prompt = `你是一个专业的待办事项提取助手。请从以下对话/会议纪要/消息中提取所有待办事项。

要求：
1. 识别"谁"需要"做什么"
2. 推断截止时间（如果提到的话）
3. 判断优先级：urgent(紧急/逾期)、follow(跟进中)、pending(待执行)、today(今日必做)
4. 返回严格的 JSON 数组格式

状态说明：
- urgent: 明确提到"紧急""立即""已逾期"等
- today: 明确提到"今天""今日"需完成
- follow: 明确提到需要跟进的事项
- pending: 普通待办，无紧迫要求

输出格式（仅输出JSON，不要其他文字）：
[{"title":"待办标题","time":"YYYY-MM-DD 或 YYYY-MM-DD HH:mm（24小时制）","status":"urgent|today|follow|pending","priority":"high|normal|low","tags":"标签"}]
时间字段无法确定具体日期时可写「本周五」等简短中文。

输入内容：
"""
${text}
"""`;

  const result = await callZhipuAI([
    { role: 'system', content: '你是一个专业的待办事项提取助手，只输出JSON格式结果。' },
    { role: 'user', content: prompt }
  ], 'glm-4-flash-250414');

  const jsonMatch = result.match(/\[[\s\S]*\]/);
  if (jsonMatch) return normalizeTasksTimes(JSON.parse(jsonMatch[0]));
  throw new Error('AI返回格式异常');
}

async function extractTasksFromImage(imageBase64, mimeType = 'image/png') {
  const prompt = `请仔细分析这张截图/图片，提取其中所有的待办事项、任务、工作项。
返回严格的 JSON 数组格式：
[{"title":"待办标题","time":"YYYY-MM-DD 或 YYYY-MM-DD HH:mm","status":"urgent|today|follow|pending|done","priority":"high|normal|low","tags":"标签"}]`;

  const result = await callZhipuAI([
    { role: 'user', content: [
      { type: 'text', text: prompt },
      { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } }
    ]}
  ], 'glm-4.6v-flash');

  const jsonMatch = result.match(/\[[\s\S]*\]/);
  if (jsonMatch) return normalizeTasksTimes(JSON.parse(jsonMatch[0]));
  throw new Error('AI图片识别返回格式异常');
}

async function generateAISummary(tasks) {
  const taskList = tasks.map(t =>
    `[${t.status}] ${t.title} | 截止: ${t.time || '无'} | 来源: ${t.source || 'manual'}`
  ).join('\n');

  const sc = {
    urgent: tasks.filter(t => t.status === 'urgent').length,
    today: tasks.filter(t => t.status === 'today').length,
    follow: tasks.filter(t => t.status === 'follow').length,
    pending: tasks.filter(t => t.status === 'pending').length,
    done: tasks.filter(t => t.status === 'done').length,
  };

  const prompt = `你是专业工作助手，基于以下待办数据生成周报。

统计：紧急${sc.urgent}项/今日${sc.today}项/跟进${sc.follow}项/待执行${sc.pending}项/完成${sc.done}项

任务列表：
${taskList}

输出JSON：{"overview":"概况","highlights":["重点"],"risks":["风险"],"suggestions":["建议"],"nextWeek":["下周计划"],"completionRate":"完成率"}`;

  const result = await callZhipuAI([
    { role: 'system', content: '你是专业工作助手，只输出JSON。' },
    { role: 'user', content: prompt }
  ], 'glm-4-flash-250414');

  const jsonMatch = result.match(/\{[\s\S]*\}/);
  if (jsonMatch) return JSON.parse(jsonMatch[0]);
  throw new Error('AI周报生成格式异常');
}

// ========== Upstash Redis 数据操作 ==========
const { Redis } = require('@upstash/redis');

const redis = new Redis({
  url: process.env.KV_REST_API_URL,
  token: process.env.KV_REST_API_TOKEN,
});

async function getAllTasks() {
  try {
    const tasks = await redis.get('tasks');
    return tasks || [];
  } catch (e) {
    // Redis 未配置时降级为空数组
    console.error('Redis error:', e.message);
    return [];
  }
}

async function saveAllTasks(tasks) {
  await redis.set('tasks', tasks);
}

async function addTask(task) {
  const tasks = await getAllTasks();
  const maxId = tasks.reduce((max, t) => Math.max(max, t.id || 0), 0);
  const newTask = {
    id: maxId + 1,
    title: task.title,
    time: task.time ? normalizeTaskTime(task.time) : null,
    status: task.status || 'pending',
    priority: task.priority || 'normal',
    remind: task.remind || 0,
    remind_at: task.remind_at || null,
    source: task.source || 'manual',
    tags: task.tags || null,
    ai_confidence: task.ai_confidence || null,
    owner: task.owner || '黄裕',
    created_at: formatLocalTimestamp(new Date()),
    updated_at: formatLocalTimestamp(new Date())
  };
  tasks.push(newTask);
  await saveAllTasks(tasks);
  return newTask;
}

async function updateTask(id, updates) {
  const tasks = await getAllTasks();
  const idx = tasks.findIndex(t => t.id === parseInt(id));
  if (idx === -1) return null;

  const allowed = ['title', 'time', 'status', 'priority', 'remind', 'remind_at', 'tags', 'ai_confidence'];
  for (const [key, value] of Object.entries(updates)) {
    if (allowed.includes(key)) {
      tasks[idx][key] = key === 'time' ? (value ? normalizeTaskTime(value) : value) : value;
    }
  }
  tasks[idx].updated_at = formatLocalTimestamp(new Date());
  await saveAllTasks(tasks);
  return tasks[idx];
}

async function deleteTask(id) {
  const tasks = await getAllTasks();
  const idx = tasks.findIndex(t => t.id === parseInt(id));
  if (idx === -1) return false;
  tasks.splice(idx, 1);
  await saveAllTasks(tasks);
  return true;
}

module.exports = {
  callZhipuAI, extractTasksFromText, extractTasksFromImage, generateAISummary,
  getAllTasks, saveAllTasks, addTask, updateTask, deleteTask,
  normalizeTaskTime, formatTaskTime, normalizeTasksTimes,
  ZHIPU_API_KEY
};
