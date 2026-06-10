// 配置路由
const express = require('express');
const router = express.Router();
const AI = require('../services/ai');

// 检查 API 配置状态
router.get('/status', (req, res) => {
  res.json({
    success: true,
    aiConfigured: AI.isAIConfigured(),
    model: AI.isAIConfigured() ? '智谱 GLM' : '未配置',
    version: '2.0.0'
  });
});

module.exports = router;
