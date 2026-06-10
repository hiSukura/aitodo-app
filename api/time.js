// 统一时间格式：日期 YYYY-MM-DD，日期时间 YYYY-MM-DD HH:mm（24 小时制）

function pad2(n) {
  return String(n).padStart(2, '0');
}

function hasTimePart(str) {
  return /[T\s]\d{1,2}:\d{2}|(?:\d{1,2}\/){2}\s+\d|(?:\d{4}-\d{2}-\d{2})\s+\d{1,2}:\d{2}/.test(str);
}

/**
 * 解析相对日期为绝对日期
 * 支持：今天、明天、后天、本周X、下周X、X号/X日、X月X号、周三前
 */
function parseRelativeDate(str) {
  const now = new Date();
  const todayWeekday = now.getDay(); // 0=周日, 1=周一...
  const year = now.getFullYear();
  const month = now.getMonth();
  const date = now.getDate();

  const s = String(str).trim().replace(/[\s]/g, '');

  // 今天/明天/后天
  if (s === '今天') {
    return new Date(year, month, date);
  }
  if (s === '明天') {
    return new Date(year, month, date + 1);
  }
  if (s === '后天') {
    return new Date(year, month, date + 2);
  }

  // 本周X / 下周X
  const weekDays = ['周日', '周天', '周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const weekDayMap = { '周日': 0, '周天': 0, '周一': 1, '周二': 2, '周三': 3, '周四': 4, '周五': 5, '周六': 6 };

  const thisWeekMatch = s.match(/^本周([一二三四五六日天])/);
  if (thisWeekMatch) {
    const targetDay = weekDayMap['周' + thisWeekMatch[1]];
    let diff = targetDay - todayWeekday;
    if (diff <= 0) diff += 7; // 已过则算下周
    return new Date(year, month, date + diff);
  }

  const nextWeekMatch = s.match(/^下周([一二三四五六日天])/);
  if (nextWeekMatch) {
    const targetDay = weekDayMap['周' + nextWeekMatch[1]];
    let diff = targetDay - todayWeekday + 7;
    return new Date(year, month, date + diff);
  }

  // X号 / X日
  const dayMatch = s.match(/^(\d{1,2})[号日]$/);
  if (dayMatch) {
    const targetDate = +dayMatch[1];
    let d = new Date(year, month, targetDate);
    if (d < new Date(year, month, date, 0, 0, 0)) {
      d = new Date(year, month + 1, targetDate);
    }
    return d;
  }

  // X月X号 / X月X日
  const monthDayMatch = s.match(/^(\d{1,2})月(\d{1,2})[号日]$/);
  if (monthDayMatch) {
    return new Date(year, +monthDayMatch[1] - 1, +monthDayMatch[2]);
  }

  // "周三前" → 周三
  const beforeMatch = s.match(/^([一二三四五六日天])[前内]$/);
  if (beforeMatch) {
    const dayNames = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 0, '天': 0 };
    const targetDay = dayNames[beforeMatch[1]];
    let diff = targetDay - todayWeekday;
    if (diff < 0) diff += 7;
    return new Date(year, month, date + diff);
  }

  // "本周内" / "本周前"
  if (s === '本周内' || s === '本周前') {
    return new Date(year, month, date + (6 - todayWeekday)); // 本周六
  }

  // "下周"
  if (s === '下周') {
    return new Date(year, month, date + (7 - todayWeekday));
  }

  return null;
}

function normalizeTaskTime(input) {
  if (input == null) return null;
  const str = String(input).trim();
  if (!str) return null;

  // 先尝试解析相对日期
  const relative = parseRelativeDate(str);
  if (relative && !Number.isNaN(relative.getTime())) {
    return `${relative.getFullYear()}-${pad2(relative.getMonth() + 1)}-${pad2(relative.getDate())}`;
  }

  let d = null;
  let withTime = hasTimePart(str);

  const iso = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::\d{2})?)?/);
  if (iso) {
    d = new Date(+iso[1], +iso[2] - 1, +iso[3], +(iso[4] || 0), +(iso[5] || 0));
    withTime = withTime || iso[4] != null;
  }

  if (!d) {
    const md = str.match(/^(\d{1,2})\/(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?$/);
    if (md) {
      const y = new Date().getFullYear();
      d = new Date(y, +md[1] - 1, +md[2], +(md[3] || 0), +(md[4] || 0));
      withTime = withTime || md[3] != null;
    }
  }

  if (!d) {
    const cn = str.match(/^(\d{1,2})月(\d{1,2})日(?:\s*(\d{1,2}):(\d{2}))?$/);
    if (cn) {
      const y = new Date().getFullYear();
      d = new Date(y, +cn[1] - 1, +cn[2], +(cn[3] || 0), +(cn[4] || 0));
      withTime = withTime || cn[3] != null;
    }
  }

  if (!d || Number.isNaN(d.getTime())) return str;

  const base = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  return withTime ? `${base} ${pad2(d.getHours())}:${pad2(d.getMinutes())}` : base;
}

function formatTaskTime(input) {
  if (input == null || !String(input).trim()) return '-';
  return normalizeTaskTime(input) || '-';
}

function toLocalDateTime(d) {
  const base = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  return `${base} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function formatNow() {
  return toLocalDateTime(new Date());
}

function formatLocalTimestamp(input) {
  if (!input) return '';
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return toLocalDateTime(d);
}

function normalizeTasksTimes(tasks) {
  if (!Array.isArray(tasks)) return tasks;
  return tasks.map(t => ({
    ...t,
    time: t.time ? normalizeTaskTime(t.time) : t.time
  }));
}

module.exports = {
  normalizeTaskTime,
  formatTaskTime,
  formatNow,
  formatLocalTimestamp,
  normalizeTasksTimes
};
