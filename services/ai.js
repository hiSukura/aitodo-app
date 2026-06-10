// AI 服务封装（智谱 AI）
const https = require('https');
const { normalizeTasksTimes } = require('../api/time');

const ZHIPU_API_KEY = process.env.ZHIPU_API_KEY || '';

function callZhipuAI(messages, model = 'glm-4-flash-250414') {
  return new Promise((resolve, reject) => {
    if (!ZHIPU_API_KEY) {
      return reject(Object.assign(new Error('未配置 ZHIPU_API_KEY，请在 .env 文件中设置'), { isOperational: true }));
    }

    const body = JSON.stringify({
      model: model,
      messages: messages,
      temperature: 0.7,
      max_tokens: 2048
    });

    const options = {
      hostname: 'open.bigmodel.cn',
      port: 443,
      path: '/api/paas/v4/chat/completions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${ZHIPU_API_KEY}`,
        'Content-Length': Buffer.byteLength(body)
      },
      timeout: 30000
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

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('AI 服务响应超时'));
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
          image_url: {
            url: `data:${mimeType};base64,${imageBase64}`
          }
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

function isAIConfigured() {
  return !!ZHIPU_API_KEY;
}

module.exports = {
  callZhipuAI,
  extractTasksFromText,
  extractTasksFromImage,
  generateAISummary,
  isAIConfigured
};
