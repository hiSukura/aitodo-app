// ==========================================
// AI 智能待办中心 v2.0 - 产品级升级版
// ==========================================
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const { requestLogger } = require('./middleware/logger');
const { errorHandler } = require('./middleware/error-handler');
const { rateLimit } = require('./middleware/validator');
const { log } = require('./middleware/logger');

// 导入路由
const tasksRouter = require('./routes/tasks');
const aiRouter = require('./routes/ai');
const configRouter = require('./routes/config');

const app = express();
const PORT = process.env.PORT || 3001;

// ========== 中间件栈 ==========
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(requestLogger);
app.use('/api/', rateLimit(60000, 60)); // 全局速率限制：每分钟60次

// ========== API 路由 ==========
app.use('/api/tasks', tasksRouter);
app.use('/api/ai', aiRouter);
app.use('/api/config', configRouter);

// ========== SPA 回退 ==========
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ========== 全局错误处理 ==========
app.use(errorHandler);

// ========== 启动服务 ==========
app.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════╗');
  console.log('║   🚀 AI 智能待办中心 v2.0 已启动   ║');
  console.log(`║   📍 http://localhost:${PORT}           ║`);
  console.log(`║   🤖 智谱 AI: ${process.env.ZHIPU_API_KEY ? '已配置 ✅' : '未配置 ❌'}          ║`);
  console.log('╚══════════════════════════════════════╝');
  console.log('');

  log('INFO', `服务启动成功，端口 ${PORT}`);
});
