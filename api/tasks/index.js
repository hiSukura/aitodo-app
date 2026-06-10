const { getAllTasks } = require('../lib');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const tasks = await getAllTasks();
    // 排序
    const order = { urgent: 1, today: 2, follow: 3, pending: 4, done: 5 };
    tasks.sort((a, b) => (order[a.status] || 6) - (order[b.status] || 6)
      || new Date(b.updated_at) - new Date(a.updated_at));

    res.json({ success: true, tasks });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};
