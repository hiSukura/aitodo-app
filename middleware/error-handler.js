// 全局错误处理中间件
const { logError } = require('./logger');

function errorHandler(err, req, res, next) {
  logError(err, req);

  // 已知的业务错误（有明确错误消息）
  if (err.isOperational) {
    return res.status(err.statusCode || 400).json({
      success: false,
      error: err.message
    });
  }

  // AI 相关错误
  if (err.message.includes('智谱AI') || err.message.includes('AI返回') || err.message.includes('AI图片')) {
    return res.status(502).json({
      success: false,
      error: `AI 服务异常: ${err.message}`
    });
  }

  // 数据库错误
  if (err.code && err.code.startsWith('SQLITE')) {
    return res.status(500).json({
      success: false,
      error: '数据库操作失败，请稍后重试'
    });
  }

  // 未知错误
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    error: process.env.NODE_ENV === 'production'
      ? '服务器内部错误，请稍后重试'
      : err.message
  });
}

module.exports = { errorHandler };
