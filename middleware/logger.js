// 日志中间件 - 记录请求信息和错误
const fs = require('fs');
const path = require('path');

const LOG_DIR = path.join(__dirname, '..', 'logs');

// 确保日志目录存在
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

function now() {
  return new Date().toISOString().replace('T', ' ').substring(0, 19);
}

function log(level, message, data = null) {
  const timestamp = now();
  const line = `[${timestamp}] [${level}] ${message}`;
  const entry = data ? `${line}\n${typeof data === 'string' ? data : JSON.stringify(data, null, 2)}` : line;

  console.log(line);
  if (data && typeof data === 'object') {
    console.log(JSON.stringify(data, null, 2));
  }

  // 写入日志文件（按天滚动）
  const date = new Date().toISOString().split('T')[0];
  const logFile = path.join(LOG_DIR, `${date}.log`);
  fs.appendFileSync(logFile, entry + '\n');
}

function requestLogger(req, res, next) {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const level = res.statusCode >= 400 ? 'WARN' : 'INFO';
    log(level, `${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
  });

  next();
}

function logError(err, req = null) {
  const context = req ? {
    method: req.method,
    url: req.originalUrl,
    body: req.body,
    query: req.query
  } : null;

  log('ERROR', err.message, { stack: err.stack, context });
}

module.exports = { log, requestLogger, logError };
