const { ZHIPU_API_KEY } = require('../lib');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') return res.status(200).end();

  res.json({
    success: true,
    aiConfigured: !!ZHIPU_API_KEY,
    model: ZHIPU_API_KEY ? '智谱 GLM' : '未配置'
  });
};
