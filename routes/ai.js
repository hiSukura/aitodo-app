// AI 路由
const express = require('express');
const router = express.Router();
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { validateTextInput, validateImageInput } = require('../middleware/validator');
const AI = require('../services/ai');
const db = require('../services/database');
const { log } = require('../middleware/logger');

const upload = multer({
  dest: path.join(__dirname, '..', 'uploads'),
  limits: { fileSize: 10 * 1024 * 1024 }
});

// AI 文本提取待办
router.post('/extract-text', validateTextInput, async (req, res, next) => {
  try {
    log('INFO', 'AI文本提取请求');
    const tasks = await AI.extractTasksFromText(req.body.text);
    log('INFO', `AI提取到 ${tasks.length} 条待办`);
    res.json({ success: true, tasks });
  } catch (err) {
    next(err);
  }
});

// AI 图片提取待办（上传文件）
router.post('/extract-image', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: '请上传图片' });
    }

    const filePath = req.file.path;
    const imageBuffer = fs.readFileSync(filePath);
    const base64Image = imageBuffer.toString('base64');
    const mimeType = req.file.mimetype;

    const tasks = await AI.extractTasksFromImage(base64Image, mimeType);

    try { fs.unlinkSync(filePath); } catch (e) {}
    log('INFO', `AI图片提取到 ${tasks.length} 条待办`);
    res.json({ success: true, tasks });
  } catch (err) {
    if (req.file) {
      try { fs.unlinkSync(req.file.path); } catch (e) {}
    }
    next(err);
  }
});

// AI 图片提取待办（Base64）
router.post('/extract-image-base64', validateImageInput, async (req, res, next) => {
  try {
    const base64Data = req.body.image.replace(/^data:image\/\w+;base64,/, '');
    const mimeType = req.body.mimeType || 'image/png';

    const tasks = await AI.extractTasksFromImage(base64Data, mimeType);
    log('INFO', `AI图片Base64提取到 ${tasks.length} 条待办`);
    res.json({ success: true, tasks });
  } catch (err) {
    next(err);
  }
});

// AI 周报生成
router.post('/summary', async (req, res, next) => {
  try {
    const tasks = db.getAllTasks();

    if (tasks.length === 0) {
      return res.status(400).json({ success: false, error: '暂无任务数据，无法生成周报' });
    }

    const report = await AI.generateAISummary(tasks);
    log('INFO', 'AI周报生成完成');
    res.json({ success: true, report });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
