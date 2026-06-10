// 请求验证中间件
const ALLOWED_STATUSES = ['urgent', 'today', 'follow', 'pending', 'done'];
const ALLOWED_PRIORITIES = ['high', 'normal', 'low'];
const ALLOWED_TASK_FIELDS = ['title', 'time', 'status', 'priority', 'remind', 'remind_at', 'tags', 'ai_confidence'];

function validateTaskBody(req, res, next) {
  const { title, status, priority } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ success: false, error: '任务标题不能为空' });
  }

  if (title.trim().length > 200) {
    return res.status(400).json({ success: false, error: '任务标题不能超过200个字符' });
  }

  if (status && !ALLOWED_STATUSES.includes(status)) {
    return res.status(400).json({ success: false, error: `无效的状态值: ${status}` });
  }

  if (priority && !ALLOWED_PRIORITIES.includes(priority)) {
    return res.status(400).json({ success: false, error: `无效的优先级值: ${priority}` });
  }

  next();
}

function validateBatchTasks(req, res, next) {
  const { tasks } = req.body;

  if (!Array.isArray(tasks) || tasks.length === 0) {
    return res.status(400).json({ success: false, error: '任务列表不能为空' });
  }

  if (tasks.length > 100) {
    return res.status(400).json({ success: false, error: '单次最多添加100条任务' });
  }

  for (const task of tasks) {
    if (!task.title || !task.title.trim()) {
      return res.status(400).json({ success: false, error: '任务列表中存在空标题的任务' });
    }
  }

  next();
}

function validateTextInput(req, res, next) {
  const { text } = req.body;

  if (!text || !text.trim()) {
    return res.status(400).json({ success: false, error: '文本内容不能为空' });
  }

  if (text.length > 10000) {
    return res.status(400).json({ success: false, error: '文本内容不能超过10000个字符' });
  }

  next();
}

function validateImageInput(req, res, next) {
  const { image } = req.body;

  if (!image) {
    return res.status(400).json({ success: false, error: '图片数据不能为空' });
  }

  // 检查 base64 数据大小（约等于图片文件大小）
  if (image.length > 15 * 1024 * 1024) {
    return res.status(400).json({ success: false, error: '图片大小不能超过10MB' });
  }

  next();
}

// 简单的速率限制（内存计数器）
const rateLimitMap = new Map();
function rateLimit(windowMs = 60000, maxRequests = 30) {
  return (req, res, next) => {
    const key = req.ip || '127.0.0.1';
    const now = Date.now();
    const record = rateLimitMap.get(key) || { count: 0, resetAt: now + windowMs };

    if (now > record.resetAt) {
      record.count = 1;
      record.resetAt = now + windowMs;
    } else {
      record.count++;
    }

    rateLimitMap.set(key, record);

    if (record.count > maxRequests) {
      return res.status(429).json({
        success: false,
        error: '请求过于频繁，请稍后再试'
      });
    }

    next();
  };
}

module.exports = {
  validateTaskBody,
  validateBatchTasks,
  validateTextInput,
  validateImageInput,
  rateLimit
};
