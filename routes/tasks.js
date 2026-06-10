// 任务路由
const express = require('express');
const router = express.Router();
const { normalizeTaskTime } = require('../api/time');
const { log } = require('../middleware/logger');
const { validateTaskBody, validateBatchTasks } = require('../middleware/validator');
const db = require('../services/database');

// 获取所有任务（支持搜索、筛选、排序）
router.get('/', (req, res, next) => {
  try {
    const { search, status, priority, dateFrom, dateTo, sort } = req.query;
    const tasks = db.getAllTasks(
      search || '',
      { status, priority, dateFrom, dateTo },
      sort || 'priority'
    );
    res.json({ success: true, tasks, total: tasks.length });
  } catch (err) {
    next(err);
  }
});

// 获取任务统计
router.get('/stats', (req, res, next) => {
  try {
    const stats = db.getTaskStats();
    res.json({ success: true, stats });
  } catch (err) {
    next(err);
  }
});

// 获取趋势数据
router.get('/trends', (req, res, next) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const trends = db.getTaskTrends(Math.min(days, 365));
    res.json({ success: true, trends });
  } catch (err) {
    next(err);
  }
});

// 新增任务
router.post('/', validateTaskBody, (req, res, next) => {
  try {
    const { title, time, status, priority, remind, remind_at, source, tags, ai_confidence } = req.body;
    const task = db.addTask({
      title,
      time: time ? normalizeTaskTime(time) : null,
      status,
      priority,
      remind,
      remind_at,
      source,
      tags,
      ai_confidence
    });
    log('INFO', `新增任务: ${task.title}`);
    res.json({ success: true, task });
  } catch (err) {
    next(err);
  }
});

// 批量新增任务
router.post('/batch', validateBatchTasks, (req, res, next) => {
  try {
    const { tasks } = req.body;
    const inserted = db.addTasks(tasks);
    log('INFO', `批量新增 ${inserted.length} 条任务`);
    res.json({ success: true, tasks: inserted, count: inserted.length });
  } catch (err) {
    next(err);
  }
});

// 批量更新状态
router.put('/batch-status', (req, res, next) => {
  try {
    const { ids, status } = req.body;
    if (!Array.isArray(ids) || !ids.length) {
      return res.status(400).json({ success: false, error: '任务ID列表不能为空' });
    }
    const count = db.batchUpdateStatus(ids, status);
    log('INFO', `批量更新 ${count} 条任务状态为 ${status}`);
    res.json({ success: true, count });
  } catch (err) {
    next(err);
  }
});

// 批量删除
router.delete('/batch', (req, res, next) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || !ids.length) {
      return res.status(400).json({ success: false, error: '任务ID列表不能为空' });
    }
    const count = db.batchDelete(ids);
    log('INFO', `批量删除 ${count} 条任务`);
    res.json({ success: true, count });
  } catch (err) {
    next(err);
  }
});

// 导出任务
router.get('/export', (req, res, next) => {
  try {
    const format = req.query.format || 'json';
    const tasks = db.exportTasks();

    if (format === 'csv') {
      const headers = 'ID,标题,截止时间,状态,优先级,标签,来源,创建时间,更新时间';
      const rows = tasks.map(t => {
        const fields = [t.id, `"${(t.title||'').replace(/"/g,'""')}"`, t.time||'', t.status, t.priority,
          `"${(t.tags||'').replace(/"/g,'""')}"`, t.source, t.created_at, t.updated_at];
        return fields.join(',');
      });
      const csv = [headers, ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename=tasks-${new Date().toISOString().split('T')[0]}.csv`);
      return res.send('\uFEFF' + csv);
    }

    res.json({ success: true, tasks });
  } catch (err) {
    next(err);
  }
});

// 更新任务
router.put('/:id', (req, res, next) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    const task = db.updateTask(id, updates);

    if (!task) {
      return res.status(404).json({ success: false, error: '任务不存在' });
    }

    log('INFO', `更新任务 #${id}: ${task.title}`);
    res.json({ success: true, task });
  } catch (err) {
    next(err);
  }
});

// 删除任务
router.delete('/:id', (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = db.deleteTask(id);

    if (!deleted) {
      return res.status(404).json({ success: false, error: '任务不存在' });
    }

    log('INFO', `删除任务 #${id}`);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
