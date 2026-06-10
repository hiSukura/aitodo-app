// API 调用层
const API = {
  base: '/api',

  async request(url, options = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options
    });
    const data = await res.json();
    if (!data.success && !res.ok) {
      throw new Error(data.error || '请求失败');
    }
    return data;
  },

  // 任务相关
  tasks: {
    list(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return API.request(`${API.base}/tasks${qs ? '?' + qs : ''}`);
    },
    stats() {
      return API.request(`${API.base}/tasks/stats`);
    },
    trends(days = 30) {
      return API.request(`${API.base}/tasks/trends?days=${days}`);
    },
    add(task) {
      return API.request(`${API.base}/tasks`, {
        method: 'POST',
        body: JSON.stringify(task)
      });
    },
    batchAdd(tasks) {
      return API.request(`${API.base}/tasks/batch`, {
        method: 'POST',
        body: JSON.stringify({ tasks })
      });
    },
    update(id, updates) {
      return API.request(`${API.base}/tasks/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates)
      });
    },
    batchStatus(ids, status) {
      return API.request(`${API.base}/tasks/batch-status`, {
        method: 'PUT',
        body: JSON.stringify({ ids, status })
      });
    },
    batchDelete(ids) {
      return API.request(`${API.base}/tasks/batch`, {
        method: 'DELETE',
        body: JSON.stringify({ ids })
      });
    },
    del(id) {
      return API.request(`${API.base}/tasks/${id}`, { method: 'DELETE' });
    },
    exportCSV() {
      return `${API.base}/tasks/export?format=csv`;
    },
    exportJSON() {
      return API.request(`${API.base}/tasks/export?format=json`);
    }
  },

  // AI 相关
  ai: {
    extractText(text) {
      return API.request(`${API.base}/ai/extract-text`, {
        method: 'POST',
        body: JSON.stringify({ text })
      });
    },
    extractImage(image, mimeType) {
      return API.request(`${API.base}/ai/extract-image-base64`, {
        method: 'POST',
        body: JSON.stringify({ image, mimeType })
      });
    },
    summary() {
      return API.request(`${API.base}/ai/summary`, { method: 'POST' });
    }
  },

  // 配置
  config: {
    status() {
      return API.request(`${API.base}/config/status`);
    }
  }
};

// Toast 通知
const Toast = {
  show(message, type = 'info', duration = 3000) {
    const container = document.getElementById('toastContainer');
    const colors = {
      success: 'bg-green-500',
      error: 'bg-red-500',
      info: 'bg-blue-500',
      warn: 'bg-yellow-500'
    };
    const icons = {
      success: '✓',
      error: '✕',
      info: 'ℹ',
      warn: '⚠'
    };
    const toast = document.createElement('div');
    toast.className = `${colors[type] || colors.info} text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 animate-slideUp`;
    toast.innerHTML = `<span class="font-bold">${icons[type]}</span> ${message}`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('animate-slideDown');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }
};

// 工具函数
const Utils = {
  pad2(n) { return String(n).padStart(2, '0'); },

  formatTime(input) {
    if (!input) return '-';
    const d = new Date(input);
    if (Number.isNaN(d.getTime())) return input;
    return `${d.getFullYear()}-${Utils.pad2(d.getMonth() + 1)}-${Utils.pad2(d.getDate())}`;
  },

  statusLabel(s) {
    const map = { urgent: '紧急', today: '今日', follow: '跟进', pending: '待执行', done: '已完成' };
    return map[s] || s;
  },

  statusColor(s) {
    const map = {
      urgent: 'bg-red-100 text-red-800',
      today: 'bg-orange-100 text-orange-800',
      follow: 'bg-blue-100 text-blue-800',
      pending: 'bg-gray-100 text-gray-800',
      done: 'bg-green-100 text-green-800'
    };
    return map[s] || 'bg-gray-100 text-gray-800';
  },

  priorityColor(p) {
    const map = {
      high: 'bg-red-50 text-red-600',
      normal: 'bg-blue-50 text-blue-600',
      low: 'bg-gray-50 text-gray-600'
    };
    return map[p] || 'bg-gray-50 text-gray-600';
  },

  escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  },

  debounce(fn, ms = 300) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  },

  // 日期相对描述
  relativeDate(d) {
    if (!d) return '';
    const now = new Date();
    const target = new Date(d);
    const diff = Math.floor((target - now) / 86400000);
    if (diff < 0) return '已过期';
    if (diff === 0) return '今天';
    if (diff === 1) return '明天';
    if (diff < 7) return `${diff}天后`;
    return Utils.formatTime(d);
  }
};
