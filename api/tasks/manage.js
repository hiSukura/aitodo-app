const { addTask, getAllTasks, updateTask, deleteTask, saveAllTasks } = require('../lib');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  // POST - 新增单条任务
  if (req.method === 'POST') {
    try {
      const { title, time, status, priority, remind, remind_at, source, tags, ai_confidence } = req.body;
      if (!title) return res.status(400).json({ success: false, error: '标题不能为空' });

      // 批量添加判断
      if (req.body.tasks && Array.isArray(req.body.tasks)) {
        const results = [];
        for (const item of req.body.tasks) {
          if (!item.title) continue;
          const task = await addTask({
            title: item.title,
            time: item.time,
            status: item.status || 'pending',
            priority: item.priority || 'normal',
            source: item.source || 'ai',
            tags: item.tags,
            ai_confidence: item.ai_confidence
          });
          results.push(task);
        }
        return res.json({ success: true, tasks: results, count: results.length });
      }

      const task = await addTask({ title, time, status, priority, remind, remind_at, source, tags, ai_confidence });
      res.json({ success: true, task });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
    return;
  }

  // PUT /api/tasks?id=xxx - 更新任务
  if (req.method === 'PUT') {
    try {
      const id = req.query.id;
      if (!id) return res.status(400).json({ success: false, error: '缺少任务ID' });

      const task = await updateTask(id, req.body);
      if (!task) return res.status(404).json({ success: false, error: '任务不存在' });
      res.json({ success: true, task });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
    return;
  }

  // DELETE /api/tasks?id=xxx - 删除任务
  if (req.method === 'DELETE') {
    try {
      const id = req.query.id;
      if (!id) return res.status(400).json({ success: false, error: '缺少任务ID' });

      const deleted = await deleteTask(id);
      if (!deleted) return res.status(404).json({ success: false, error: '任务不存在' });
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
    return;
  }

  res.status(405).json({ success: false, error: 'Method not allowed' });
};
