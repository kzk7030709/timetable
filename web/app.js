/* 马卡龙课表 · 应用逻辑（纯本地离线，无任何外部依赖） */
(function () {
  'use strict';

  var NL = String.fromCharCode(10);
  var STORAGE_KEY = 'macaron_timetable_v1';
  var COLORS = window.MACARON_COLORS;
  var COLOR_KEYS = Object.keys(COLORS);
  var DAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  var DAY_SHORT = ['一', '二', '三', '四', '五', '六', '日'];
  var PERIOD_COUNT = 12;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;';
    });
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  /* ---------------- 日期工具 ---------------- */
  function parseDate(str) {
    var p = String(str).split('-');
    return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
  }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function md(d) { return (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
  function mdShort(d) { return (d.getMonth() + 1) + '/' + d.getDate(); }
  function ymdLong(d) { return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
  function isValidDateStr(s) {
    if (typeof s !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s)) return false;
    var d = parseDate(s);
    return !isNaN(d.getTime()) && ymd(d) === s;
  }
  function normTime(t) {
    var m = String(t == null ? '' : t).match(/^([0-9]{1,2}):([0-9]{2})$/);
    if (!m) return null;
    var h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
    if (h > 23 || mi > 59) return null;
    return pad2(h) + ':' + pad2(mi);
  }

  /* ---------------- 周次解析 ---------------- */
  function parseWeeks(spec) {
    var set = {};
    var s = String(spec == null ? '' : spec).replace(/[，、；;]/g, ',').replace(/[—–~～至]/g, '-');
    s.split(',').forEach(function (tok) {
      if (!tok.trim()) return;
      var low = tok.toLowerCase();
      var mode = null;
      if (tok.indexOf('双') >= 0 || low.indexOf('even') >= 0) mode = 'even';
      else if (tok.indexOf('单') >= 0 || low.indexOf('odd') >= 0) mode = 'odd';
      var clean = tok.replace(/[^0-9-]/g, '');
      if (!clean) return;
      var parts = clean.split('-').filter(function (x) { return x.length > 0; });
      if (!parts.length) return;
      var a = parseInt(parts[0], 10);
      var b = parts.length > 1 ? parseInt(parts[parts.length - 1], 10) : a;
      if (isNaN(a) || isNaN(b)) return;
      if (b < a) { var t = a; a = b; b = t; }
      for (var w = a; w <= b && w <= 60; w++) {
        if (w < 1) continue;
        if (mode === 'even' && w % 2 !== 0) continue;
        if (mode === 'odd' && w % 2 !== 1) continue;
        set[w] = true;
      }
    });
    return set;
  }
  function weeksHas(spec, week) { return !!parseWeeks(spec)[week]; }
  function fmtWeeksPlain(spec) {
    var s = String(spec == null ? '' : spec).replace(/[，、；;]/g, ',').replace(/[—–~～至]/g, '-');
    return s.split(',').map(function (tok) {
      tok = tok.trim();
      if (!tok) return '';
      var low = tok.toLowerCase();
      var mode = (tok.indexOf('双') >= 0 || low.indexOf('even') >= 0) ? '双' : ((tok.indexOf('单') >= 0 || low.indexOf('odd') >= 0) ? '单' : '');
      var clean = tok.replace(/[^0-9-]/g, '').split('-').filter(function (x) { return x.length > 0; }).join('-');
      return clean ? clean + mode : '';
    }).filter(function (x) { return x; }).join('、');
  }

  /* ---------------- 数据校验 / 规范化 ---------------- */
  function normalizeCalendar(obj, fallback) {
    var def = fallback || window.DEFAULT_DATA.calendar;
    var o = (obj && typeof obj === 'object') ? obj : {};
    var cal = {};
    cal.name = o.name ? String(o.name) : (obj ? '我的学期' : String(def.name));
    cal.school = o.school != null ? String(o.school) : '';
    cal.startDate = isValidDateStr(o.startDate) ? String(o.startDate) : def.startDate;
    var tw = parseInt(o.totalWeeks, 10);
    cal.totalWeeks = (!isNaN(tw) && tw >= 1 && tw <= 30) ? tw : def.totalWeeks;
    var exam = o.examWeeks;
    if (typeof exam === 'string') exam = exam.split(/[^0-9]+/);
    if (!Array.isArray(exam)) exam = [];
    cal.examWeeks = exam.map(function (x) { return parseInt(x, 10); }).filter(function (n, i, arr) {
      return !isNaN(n) && n >= 1 && n <= cal.totalWeeks && arr.indexOf(n) === i;
    });
    var hols = Array.isArray(o.holidays) ? o.holidays : [];
    cal.holidays = hols.map(function (h) {
      if (!h || typeof h !== 'object') return null;
      if (!isValidDateStr(h.start)) return null;
      var start = String(h.start);
      var end = isValidDateStr(h.end) ? String(h.end) : start;
      if (end < start) end = start;
      return { name: String(h.name || '假期'), start: start, end: end };
    }).filter(function (x) { return !!x; });
    var notes = o.notes;
    if (typeof notes === 'string') notes = notes.split(NL);
    if (!Array.isArray(notes)) notes = [];
    cal.notes = notes.map(function (n) { return String(n).trim(); }).filter(function (n) { return n.length > 0; });
    return cal;
  }
  function normalizePeriods(arr, def) {
    var out = [];
    for (var i = 0; i < PERIOD_COUNT; i++) {
      var p = (Array.isArray(arr) && arr[i]) ? arr[i] : ((def && def[i]) || { start: '08:00', end: '08:45' });
      var fb = (def && def[i]) || { start: '08:00', end: '08:45' };
      out.push({ start: normTime(p.start) || fb.start, end: normTime(p.end) || fb.end });
    }
    return out;
  }
  function normalizeCourses(arr, fallback) {
    var src = Array.isArray(arr) ? arr : (Array.isArray(fallback) ? fallback : []);
    var out = [];
    src.forEach(function (c, idx) {
      if (!c || typeof c !== 'object') return;
      var name = String(c.name == null ? '' : c.name).trim();
      if (!name) return;
      var color = (typeof c.color === 'string' && COLORS[c.color]) ? c.color : COLOR_KEYS[idx % COLOR_KEYS.length];
      var sessions = [];
      (Array.isArray(c.sessions) ? c.sessions : []).forEach(function (s) {
        if (!s || typeof s !== 'object') return;
        var day = parseInt(s.day, 10), start = parseInt(s.start, 10), end = parseInt(s.end, 10);
        if (isNaN(day) || day < 1 || day > 7) return;
        if (isNaN(start) || start < 1 || start > PERIOD_COUNT) return;
        if (isNaN(end) || end < 1 || end > PERIOD_COUNT) end = start;
        if (end < start) end = start;
        var weeks = String(s.weeks == null ? '' : s.weeks).trim();
        if (!Object.keys(parseWeeks(weeks)).length) weeks = '1-16';
        sessions.push({ day: day, start: start, end: end, weeks: weeks, room: String(s.room == null ? '' : s.room).trim() });
      });
      if (!sessions.length) return;
      out.push({
        id: c.id ? String(c.id) : ('c' + Date.now().toString(36) + idx + Math.floor(Math.random() * 900 + 100)),
        name: name,
        code: String(c.code == null ? '' : c.code).trim(),
        teacher: String(c.teacher == null ? '' : c.teacher).trim(),
        color: color,
        sessions: sessions
      });
    });
    return out;
  }
  function normalizeData(obj) {
    var def = clone(window.DEFAULT_DATA);
    if (!obj || typeof obj !== 'object') return def;
    return {
      meta: Object.assign({}, def.meta, (obj.meta && typeof obj.meta === 'object') ? obj.meta : {}),
      settings: Object.assign({}, def.settings, (obj.settings && typeof obj.settings === 'object') ? obj.settings : {}),
      calendar: normalizeCalendar(obj.calendar, def.calendar),
      periods: normalizePeriods(obj.periods, def.periods),
      courses: normalizeCourses(obj.courses, def.courses)
    };
  }

  /* ---------------- 状态 / 存储 ---------------- */
  var state = { data: null, viewWeek: 1, tab: 'timetable', editing: null, editingId: null, pendingImport: null };
  var toastTimer = null;

  function loadData() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') return normalizeData(obj);
      }
    } catch (e) { /* 忽略损坏数据，回退到内置数据 */ }
    return clone(window.DEFAULT_DATA);
  }
  function saveData() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data)); }
    catch (e) { toast('保存失败：本机存储不可用'); }
  }

  /* ---------------- 学期 / 周次 ---------------- */
  function semesterInfo() {
    var cal = state.data.calendar;
    var start = startOfDay(parseDate(cal.startDate));
    var total = cal.totalWeeks;
    var end = addDays(start, total * 7 - 1);
    var today = startOfDay(new Date());
    var diff = Math.round((today.getTime() - start.getTime()) / 86400000);
    var week = Math.floor(diff / 7) + 1;
    return { start: start, end: end, total: total, today: today, week: week, inSem: week >= 1 && week <= total, before: week < 1, after: week > total };
  }
  function weekStart(week) { return addDays(startOfDay(parseDate(state.data.calendar.startDate)), (week - 1) * 7); }
  function initialWeek() {
    var info = semesterInfo();
    if (info.inSem) return info.week;
    return info.before ? 1 : info.total;
  }
  function clampWeek(w) { var t = state.data.calendar.totalWeeks; return Math.max(1, Math.min(t, w)); }
  function weekRangeText(week) {
    var s = weekStart(week), e = addDays(s, 6);
    if (s.getFullYear() !== e.getFullYear()) return ymdLong(s) + ' – ' + ymdLong(e);
    return ymdLong(s) + ' – ' + md(e);
  }
  function holidayOf(date) {
    var key = ymd(date);
    var list = state.data.calendar.holidays;
    for (var i = 0; i < list.length; i++) {
      if (key >= list[i].start && key <= list[i].end) return list[i];
    }
    return null;
  }

  /* ---------------- 课程 / 时段 ---------------- */
  function sessionActive(session, week) { return !!parseWeeks(session.weeks)[week]; }
  function courseSessionsForDay(courses, day) {
    var out = [];
    courses.forEach(function (course) {
      course.sessions.forEach(function (s, idx) {
        if (s.day === day) out.push({ course: course, session: s, sid: idx, active: false });
      });
    });
    return out;
  }
  function activeSessionsOn(courses, week, day) {
    return courseSessionsForDay(courses, day).filter(function (it) { return sessionActive(it.session, week); })
      .sort(function (a, b) { return a.session.start - b.session.start; });
  }
  function overlaps(a, b) { return a.start <= b.end && b.start <= a.end; }
  function courseById(cid) {
    var list = state.data.courses;
    for (var i = 0; i < list.length; i++) if (list[i].id === cid) return list[i];
    return null;
  }
  function courseHasActive(c, week) {
    return c.sessions.some(function (s) { return sessionActive(s, week); });
  }

  /* ---------------- 提示 / 弹层 ---------------- */
  function toast(msg) {
    var t = $('#toast'); if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  var sheetTimer = null;
  function openSheet(html, bind) {
    var root = $('#sheetRoot'), sheet = $('#sheet');
    clearTimeout(sheetTimer);
    sheet.innerHTML = html;
    sheet.scrollTop = 0;
    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');
    void root.offsetWidth;
    root.classList.add('show');
    if (bind) bind(sheet);
  }
  function closeSheet() {
    var root = $('#sheetRoot');
    if (root.classList.contains('hidden')) return;
    /* 立即移除 show：遮罩停止拦截点击（CSS 中未带 show 的 .overlay 不接收事件），
       等收起动画结束后再彻底加上 hidden 并清空内容，避免残留透明层挡住整页。 */
    root.classList.remove('show');
    root.setAttribute('aria-hidden', 'true');
    clearTimeout(sheetTimer);
    sheetTimer = setTimeout(function () {
      if (root.classList.contains('show')) return;
      root.classList.add('hidden');
      $('#sheet').innerHTML = '';
    }, 240);
  }
  function confirmDialog(message, onOk, okText, title) {
    var root = $('#dialogRoot'), dlg = $('#dialog');
    dlg.innerHTML = '<div class="dlg-title">' + esc(title || '请确认') + '</div>' +
      '<div class="dlg-msg">' + esc(message) + '</div>' +
      '<div class="dlg-actions"><button type="button" class="btn ghost" id="dlgCancel">取消</button><button type="button" class="btn primary" id="dlgOk">' + esc(okText || '确定') + '</button></div>';
    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');
    void root.offsetWidth;
    root.classList.add('show');
    var closed = false;
    function close() {
      if (closed) return;
      closed = true;
      root.classList.remove('show');
      root.setAttribute('aria-hidden', 'true');
      setTimeout(function () {
        if (!root.classList.contains('show')) { root.classList.add('hidden'); dlg.innerHTML = ''; }
      }, 200);
    }
    $('#dlgCancel').onclick = close;
    root.onclick = function (e) { if (e.target === root) close(); };
    $('#dlgOk').onclick = function () { close(); if (onOk) onOk(); };
  }
  function sheetHeader(title, subtitle) {
    return '<div class="sheet-head"><div><h3>' + esc(title) + '</h3>' + (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') + '</div>' +
      '<button type="button" class="close-btn" data-close aria-label="关闭">✕</button></div>';
  }

  /* ---------------- 图标 ---------------- */
  var ICON = {
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="2.2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2.2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2.2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2.2"/></svg>',
    agenda: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="4"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M8.5 15.5l2.3 2.3 4.5-4.6"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1" fill="currentColor" stroke="none"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="4"/><path d="M8 3v4M16 3v4M3.5 10h17"/><circle cx="8.5" cy="14.5" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="14.5" r="1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="14.5" r="1" fill="currentColor" stroke="none"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
  };

  /* ---------------- 导航 / 渲染入口 ---------------- */
  var TABS = [
    { id: 'agenda', label: '日程', icon: 'agenda' },
    { id: 'timetable', label: '课表', icon: 'grid' },
    { id: 'courses', label: '课程', icon: 'list' },
    { id: 'settings', label: '设置', icon: 'sliders' }
  ];
  function renderNav() {
    var nav = $('#nav');
    nav.innerHTML = TABS.map(function (t) {
      return '<button type="button" class="nav-item ' + (state.tab === t.id ? 'active' : '') + '" data-tab="' + t.id + '">' +
        '<span class="nav-ic">' + ICON[t.icon] + '</span><span>' + t.label + '</span></button>';
    }).join('');
    $$('.nav-item', nav).forEach(function (b) {
      b.onclick = function () { switchTab(b.getAttribute('data-tab')); };
    });
  }
  function tabIndex(id) {
    for (var i = 0; i < TABS.length; i++) if (TABS[i].id === id) return i;
    return -1;
  }
  function switchTab(tab) {
    if (state.tab === tab) { window.scrollTo(0, 0); return; }
    var dir = tabIndex(tab) >= tabIndex(state.tab) ? 1 : -1;
    state.tab = tab;
    render({ type: 'tab', dir: dir });
    window.scrollTo(0, 0);
  }
  function updateRowHeight() {
    var vh = window.innerHeight || document.documentElement.clientHeight || 800;
    var h = Math.floor((vh - 196) / PERIOD_COUNT);
    h = Math.max(42, Math.min(64, h));
    document.documentElement.style.setProperty('--row-h', h + 'px');
  }
  var viewAnimTimer = null;
  var VIEW_ANIM_CLASSES = ['anim-tab-next', 'anim-tab-prev', 'anim-week-next', 'anim-week-prev'];
  /* 页面 / 周次切换转场：type 为 'tab'（底部导航）或 'week'（上一周 / 下一周），dir 1 表示向右翻、-1 表示向左翻 */
  function playViewAnim(anim) {
    var view = $('#view');
    if (!view) return;
    var cls = '';
    if (anim && anim.dir) {
      if (anim.type === 'tab') cls = anim.dir > 0 ? 'anim-tab-next' : 'anim-tab-prev';
      else if (anim.type === 'week') cls = anim.dir > 0 ? 'anim-week-next' : 'anim-week-prev';
    }
    for (var i = 0; i < VIEW_ANIM_CLASSES.length; i++) view.classList.remove(VIEW_ANIM_CLASSES[i]);
    clearTimeout(viewAnimTimer);
    if (!cls) return;
    void view.offsetWidth; /* 强制回流以重新触发动画 */
    view.classList.add(cls);
    viewAnimTimer = setTimeout(function () { view.classList.remove(cls); }, 420);
  }
  function render(anim) {
    var view = $('#view');
    if (state.tab === 'timetable') { view.innerHTML = timetableHTML(); bindTimetable(); }
    else if (state.tab === 'agenda') { view.innerHTML = agendaHTML(); bindAgenda(); }
    else if (state.tab === 'courses') { view.innerHTML = coursesHTML(); bindCourses(); }
    else { view.innerHTML = settingsHTML(); bindSettings(); }
    renderNav();
    updateRowHeight();
    playViewAnim(anim);
  }

  /* Android 返回键：先关闭弹层，再从其他页回到课表，最后才退出 */
  window.__handleBack = function () {
    var dlg = $('#dialogRoot');
    if (dlg && !dlg.classList.contains('hidden')) {
      var cancel = $('#dlgCancel'); if (cancel) cancel.click();
      return true;
    }
    var sheet = $('#sheetRoot');
    if (sheet && !sheet.classList.contains('hidden')) { closeSheet(); return true; }
    if (state.tab !== 'timetable') { switchTab('timetable'); return true; }
    return false;
  };


  /* ---------------- 课表视图 ---------------- */
  function timetableHTML() {
    var cal = state.data.calendar;
    var info = semesterInfo();
    var week = state.viewWeek;
    var ws = weekStart(week);
    var isCurrent = info.inSem && week === info.week;
    var isExam = cal.examWeeks.indexOf(week) >= 0;
    var todayKey = ymd(info.today);
    var badge = isCurrent ? '<span class="week-tag is-current">本周</span>' : '<span class="week-tag">(非本周)</span>';
    var subParts = ['<span>' + esc(weekRangeText(week)) + '</span>'];
    if (isExam) subParts.push('<span class="exam-mark">· 考试周</span>');
    if (info.inSem && !isCurrent) subParts.push('<button class="back-cur" id="btnToday" type="button">回到本周</button>');
    if (!info.inSem) subParts.push('<span class="dot">·</span><span>' + (info.before ? '尚未开学' : '学期已结束') + '</span>');
    var heads = DAY_SHORT.map(function (ch, i) {
      var d = addDays(ws, i);
      var key = ymd(d);
      var hol = holidayOf(d);
      var cls = 'dh-cell';
      if (key === todayKey) cls += ' today';
      if (hol) cls += ' holiday';
      return '<div class="' + cls + '"><span class="dh-w">' + ch + '</span><span class="dh-d">' + d.getDate() + '</span></div>';
    }).join('');
    var timeCells = state.data.periods.map(function (p, i) {
      return '<div class="time-cell"><div class="t-no">' + (i + 1) + '</div><div class="t-time">' + esc(p.start) + '</div><div class="t-time">' + esc(p.end) + '</div></div>';
    }).join('');
    var cols = '';
    for (var day = 1; day <= 7; day++) cols += dayColumnHTML(day, week);
    return '<div class="timetable-page">' +
      '<header class="tt-head">' +
        '<div class="tt-title-wrap">' +
          '<h1 class="week-title"><span>第' + week + '周</span>' + badge + '</h1>' +
          '<div class="week-sub">' + subParts.join(' ') + '</div>' +
        '</div>' +
        '<div class="head-actions">' +
          '<button class="icon-btn" id="btnPickWeek" type="button" aria-label="选择周次" title="选择周次">' + ICON.calendar + '</button>' +
          '<button class="icon-btn accent" id="btnAddCourse" type="button" aria-label="添加课程" title="添加课程">' + ICON.plus + '</button>' +
        '</div>' +
      '</header>' +
      '<div class="day-head"><div class="day-head-corner"></div>' + heads + '</div>' +
      '<div class="timetable" id="timetable">' +
        '<div class="grid-body">' +
          '<div class="time-col">' + timeCells + '</div>' +
          '<div class="days-area" id="daysArea">' + cols + '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function dayColumnHTML(day, week) {
    var showInactive = state.data.settings.showInactive !== false;
    var items = courseSessionsForDay(state.data.courses, day).map(function (it) {
      it.active = sessionActive(it.session, week);
      return it;
    });
    /* 本周课程优先排布；同一格内若与非本周课程重叠，则只保留本周课程，避免卡片叠在一起 */
    var list = items.slice().sort(function (a, b) {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return a.session.start - b.session.start;
    });
    var chosen = [];
    list.forEach(function (it) {
      if (!it.active && !showInactive) return;
      for (var i = 0; i < chosen.length; i++) {
        if (overlaps(chosen[i].session, it.session)) return;
      }
      chosen.push(it);
    });
    chosen.sort(function (a, b) { return a.session.start - b.session.start; });
    var blocks = chosen.map(function (it) { return blockHTML(it); }).join('');
    return '<div class="day-col" data-day="' + day + '">' + blocks + '</div>';
  }

  function blockHTML(it) {
    var c = it.course, s = it.session;
    var col = COLORS[c.color] || COLORS.pink;
    var room = s.room ? ('<div class="blk-room">@' + esc(s.room) + '</div>') : '';
    var teacher = (state.data.settings.showTeacher && c.teacher) ? ('<div class="blk-teacher">' + esc(c.teacher) + '</div>') : '';
    var tag = it.active ? '' : '<div class="blk-tag">非本周</div>';
    var style = 'grid-row:' + s.start + ' / span ' + (s.end - s.start + 1) + ';background:linear-gradient(155deg,' + col.bg + ',' + col.deep + ');';
    return '<button type="button" class="blk ' + (it.active ? '' : 'inactive') + '" data-cid="' + esc(c.id) + '" data-sid="' + it.sid + '" style="' + style + '">' +
      '<div class="blk-name">' + esc(c.name) + '</div>' + room + teacher + tag +
      '</button>';
  }

  function changeWeek(nw) {
    nw = clampWeek(nw);
    if (nw === state.viewWeek) {
      toast(nw === 1 ? '已经是第1周啦' : '已经是最后一周啦');
      return;
    }
    var dir = nw > state.viewWeek ? 1 : -1;
    state.viewWeek = nw;
    render({ type: 'week', dir: dir });
  }

  function bindTimetable() {
    var area = $('#timetable');
    if (!area) return;
    $$('#timetable .blk').forEach(function (b) {
      b.onclick = function () { openCourseDetail(b.getAttribute('data-cid')); };
    });
    var pick = $('#btnPickWeek'); if (pick) pick.onclick = openWeekPicker;
    var add = $('#btnAddCourse'); if (add) add.onclick = function () { openCourseEditor(null); };
    var today = $('#btnToday');
    if (today) today.onclick = function () {
      var info = semesterInfo();
      if (info.inSem) {
        var dir = info.week > state.viewWeek ? 1 : (info.week < state.viewWeek ? -1 : 0);
        state.viewWeek = info.week;
        render({ type: 'week', dir: dir });
        window.scrollTo(0, 0);
      }
    };
    /* 左右滑动切换周次 */
    var sx = 0, sy = 0, st = 0, tracking = false;
    area.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { tracking = false; return; }
      tracking = true;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
    }, { passive: true });
    area.addEventListener('touchend', function (e) {
      if (!tracking) return;
      tracking = false;
      var t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      var dx = t.clientX - sx, dy = t.clientY - sy;
      if (Date.now() - st > 800) return;
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.7) changeWeek(state.viewWeek + (dx < 0 ? 1 : -1));
    }, { passive: true });
  }

  /* ---------------- 周次选择 ---------------- */
  function openWeekPicker() {
    var cal = state.data.calendar, info = semesterInfo();
    var tiles = '';
    var examMin = cal.examWeeks.length ? Math.min.apply(null, cal.examWeeks) : cal.totalWeeks + 1;
    var teachEnd = Math.max(1, examMin - 1);
    for (var w = 1; w <= cal.totalWeeks; w++) {
      var s = weekStart(w), e = addDays(s, 6);
      var cls = 'week-tile';
      if (w === state.viewWeek) cls += ' sel';
      if (info.inSem && w === info.week) cls += ' cur';
      var exam = cal.examWeeks.indexOf(w) >= 0;
      var sk = ymd(s), ek = ymd(e);
      var holi = cal.holidays.some(function (h) { return h.start <= ek && h.end >= sk; });
      var nowTag = (info.inSem && w === info.week) ? '<span class="wt-now">本周</span>' : '';
      tiles += '<button type="button" class="' + cls + '" data-week="' + w + '">' +
        '<span class="wt-top">第' + w + '周' + (exam ? '<i>考</i>' : '') + (holi ? '<i>假</i>' : '') + '</span>' +
        '<span class="wt-date">' + mdShort(s) + '–' + mdShort(e) + '</span>' + nowTag +
        '</button>';
    }
    var html = sheetHeader('选择周次', cal.name + ' · 共 ' + cal.totalWeeks + ' 周' + (cal.examWeeks.length ? ' · 教学周为第1–' + teachEnd + '周' : '')) +
      '<div class="week-grid">' + tiles + '</div>';
    openSheet(html, function (root) {
      $$('.week-tile', root).forEach(function (tile) {
        tile.onclick = function () {
          var nw = parseInt(tile.getAttribute('data-week'), 10);
          var dir = nw > state.viewWeek ? 1 : (nw < state.viewWeek ? -1 : 0);
          state.viewWeek = nw;
          closeSheet();
          render({ type: 'week', dir: dir });
        };
      });
    });
  }

  /* ---------------- 课程详情 ---------------- */
  function openCourseDetail(cid) {
    var c = courseById(cid);
    if (!c) return;
    var col = COLORS[c.color] || COLORS.pink;
    var week = state.viewWeek;
    var info = semesterInfo();
    var weekLabel = '当前查看：第' + week + '周' + (info.inSem && week === info.week ? '（本周）' : '（非本周）');
    var sessHtml = c.sessions.map(function (s) {
      var active = sessionActive(s, week);
      var p1 = state.data.periods[s.start - 1], p2 = state.data.periods[s.end - 1];
      var spanTxt = s.start === s.end ? ('第' + s.start + '节') : ('第' + s.start + '–' + s.end + '节');
      var timeTxt = p1.start + '–' + p2.end;
      return '<div class="sess-card ' + (active ? '' : 'dim') + '">' +
        '<div class="sess-dot" style="background:' + col.deep + '"></div>' +
        '<div class="sess-main">' +
          '<div class="sess-line1"><b>' + DAY_NAMES[s.day - 1] + '</b><span>' + timeTxt + '</span><span>' + spanTxt + '</span>' + (active ? '<span class="pill on">本周上</span>' : '<span class="pill">本周不上</span>') + '</div>' +
          '<div class="sess-line2">📍 ' + (s.room ? esc(s.room) : '地点未填写') + '</div>' +
          '<div class="sess-line3">周次：第' + esc(fmtWeeksPlain(s.weeks)) + '周</div>' +
        '</div>' +
      '</div>';
    }).join('');
    var anyActive = courseHasActive(c, week);
    var html = sheetHeader('课程详情', weekLabel) +
      '<div class="detail-hero" style="background:linear-gradient(140deg,' + col.bg + ',' + col.deep + ')">' +
        '<div class="dh-name">' + esc(c.name) + '</div>' +
        (c.code ? '<div class="dh-code">' + esc(c.code) + '</div>' : '') +
      '</div>' +
      '<div class="detail-meta">' +
        '<div class="meta-item"><span>教师</span><b>' + esc(c.teacher || '未填写') + '</b></div>' +
        '<div class="meta-item"><span>本周状态</span><b>' + (anyActive ? '本周有课' : '本周无课') + '</b></div>' +
        '<div class="meta-item"><span>上课时段</span><b>' + c.sessions.length + ' 个</b></div>' +
      '</div>' +
      '<div class="sec-title">上课安排</div>' + sessHtml +
      '<div class="sheet-actions">' +
        '<button type="button" class="btn ghost" id="btnEditCourse">编辑</button>' +
        '<button type="button" class="btn danger" id="btnDeleteCourse">删除</button>' +
      '</div>';
    openSheet(html, function (root) {
      root.querySelector('#btnEditCourse').onclick = function () { openCourseEditor(cid); };
      root.querySelector('#btnDeleteCourse').onclick = function () {
        confirmDialog('确定删除课程「' + c.name + '」吗？' + NL + '删除后可随时在「设置 → 数据管理」中恢复默认或导入备份。', function () {
          state.data.courses = state.data.courses.filter(function (x) { return x.id !== cid; });
          saveData(); closeSheet(); render(); toast('已删除「' + c.name + '」');
        }, '删除', '删除课程');
      };
    });
  }

  /* ---------------- 课程编辑 ---------------- */
  function nextColor() { return COLOR_KEYS[state.data.courses.length % COLOR_KEYS.length]; }

  function openCourseEditor(cid) {
    var src = cid ? courseById(cid) : null;
    state.editingId = src ? src.id : null;
    state.editing = src ? clone(src) : {
      id: null, name: '', code: '', teacher: '', color: nextColor(),
      sessions: [{ day: 1, start: 1, end: 2, weeks: '1-16', room: '' }]
    };
    renderCourseEditor();
  }

  function renderCourseEditor() {
    var e = state.editing;
    if (!e) return;
    var sw = COLOR_KEYS.map(function (k) {
      var col = COLORS[k];
      return '<button type="button" class="swatch ' + (e.color === k ? 'sel' : '') + '" data-color="' + k + '" aria-label="' + col.name + '" style="background:linear-gradient(140deg,' + col.bg + ',' + col.deep + ')"></button>';
    }).join('');
    var sessHtml = e.sessions.map(function (s, i) {
      var dayOpts = DAY_NAMES.map(function (n, di) {
        return '<option value="' + (di + 1) + '"' + (s.day === di + 1 ? ' selected' : '') + '>' + n + '</option>';
      }).join('');
      var startOpts = state.data.periods.map(function (p, pi) {
        return '<option value="' + (pi + 1) + '"' + (s.start === pi + 1 ? ' selected' : '') + '>第' + (pi + 1) + '节 ' + esc(p.start) + '</option>';
      }).join('');
      var endOpts = state.data.periods.map(function (p, pi) {
        return '<option value="' + (pi + 1) + '"' + (s.end === pi + 1 ? ' selected' : '') + '>第' + (pi + 1) + '节 ' + esc(p.end) + '</option>';
      }).join('');
      return '<div class="sess-edit" data-idx="' + i + '">' +
        '<div class="se-head"><span>时段 ' + (i + 1) + '</span>' + (e.sessions.length > 1 ? '<button type="button" class="se-del" data-del="' + i + '">删除此时段</button>' : '') + '</div>' +
        '<div class="se-row">' +
          '<label class="field grow"><span>星期</span><select data-f="day">' + dayOpts + '</select></label>' +
          '<label class="field grow"><span>开始节</span><select data-f="start">' + startOpts + '</select></label>' +
          '<label class="field grow"><span>结束节</span><select data-f="end">' + endOpts + '</select></label>' +
        '</div>' +
        '<div class="se-row">' +
          '<label class="field grow"><span>周次（1-16 / 1-5,7-14 / 2-16双）</span><input data-f="weeks" type="text" value="' + esc(s.weeks) + '" placeholder="1-16" autocomplete="off" spellcheck="false"></label>' +
        '</div>' +
        '<div class="se-row">' +
          '<label class="field grow"><span>上课地点</span><input data-f="room" type="text" value="' + esc(s.room) + '" placeholder="例：品学楼A106" autocomplete="off"></label>' +
        '</div>' +
      '</div>';
    }).join('');
    var html = sheetHeader(state.editingId ? '编辑课程' : '添加课程', '修改后点击「保存」立即生效') +
      '<div class="form">' +
        '<label class="field"><span>课程名称 *</span><input id="fName" type="text" value="' + esc(e.name) + '" placeholder="例：微积分II" autocomplete="off"></label>' +
        '<div class="se-row">' +
          '<label class="field grow"><span>教师</span><input id="fTeacher" type="text" value="' + esc(e.teacher) + '" placeholder="教师姓名" autocomplete="off"></label>' +
          '<label class="field grow"><span>课程代码（选填）</span><input id="fCode" type="text" value="' + esc(e.code) + '" placeholder="例：D1100250.20" autocomplete="off"></label>' +
        '</div>' +
        '<div class="field"><span>卡片颜色</span><div class="swatches">' + sw + '</div></div>' +
        '<div class="sec-title">上课时段 <small>可添加多个（不同星期 / 周次 / 地点）</small></div>' +
        '<div id="sessList">' + sessHtml + '</div>' +
        '<button type="button" class="btn ghost full" id="btnAddSess">＋ 添加时段</button>' +
      '</div>' +
      '<div class="sheet-actions">' +
        '<button type="button" class="btn ghost" data-close>取消</button>' +
        '<button type="button" class="btn primary" id="btnSaveCourse">保存</button>' +
      '</div>';
    openSheet(html, function (root) {
      $$('.swatch', root).forEach(function (b) {
        b.onclick = function () {
          e.color = b.getAttribute('data-color');
          $$('.swatch', root).forEach(function (x) { x.classList.toggle('sel', x === b); });
        };
      });
      $$('.sess-edit', root).forEach(function (card) {
        var idx = parseInt(card.getAttribute('data-idx'), 10);
        $$('[data-f]', card).forEach(function (inp) {
          var handler = function () { syncSessionFromForm(e, card, idx, inp); };
          inp.addEventListener('change', handler);
          inp.addEventListener('input', handler);
        });
        var del = $('.se-del', card);
        if (del) del.onclick = function () {
          readCourseForm(root, e);
          if (e.sessions.length <= 1) { toast('至少保留一个上课时段'); return; }
          e.sessions.splice(idx, 1);
          renderCourseEditor();
        };
      });
      root.querySelector('#btnAddSess').onclick = function () {
        readCourseForm(root, e);
        var last = e.sessions[e.sessions.length - 1] || { day: 1, start: 1, end: 2, weeks: '1-16', room: '' };
        e.sessions.push({ day: last.day, start: last.start, end: last.end, weeks: last.weeks, room: last.room });
        renderCourseEditor();
      };
      root.querySelector('#btnSaveCourse').onclick = function () { readCourseForm(root, e); saveCourseFromEditor(); };
    });
  }

  function syncSessionFromForm(e, card, idx, inp) {
    var s = e.sessions[idx];
    if (!s) return;
    var f = inp.getAttribute('data-f');
    if (f === 'day') s.day = parseInt(inp.value, 10) || 1;
    else if (f === 'start') {
      s.start = parseInt(inp.value, 10) || 1;
      if (s.end < s.start) {
        s.end = s.start;
        var endSel = card.querySelector('[data-f="end"]');
        if (endSel) endSel.value = String(s.end);
      }
    } else if (f === 'end') {
      s.end = parseInt(inp.value, 10) || s.start;
      if (s.end < s.start) {
        s.end = s.start;
        inp.value = String(s.end);
        toast('结束节不能早于开始节，已自动调整为第' + s.start + '节');
      }
    } else if (f === 'weeks') s.weeks = inp.value;
    else if (f === 'room') s.room = inp.value;
  }

  function readCourseForm(root, e) {
    var name = root.querySelector('#fName'), teacher = root.querySelector('#fTeacher'), code = root.querySelector('#fCode');
    if (name) e.name = name.value.trim();
    if (teacher) e.teacher = teacher.value.trim();
    if (code) e.code = code.value.trim();
    $$('.sess-edit', root).forEach(function (card, i) {
      var s = e.sessions[i];
      if (!s) return;
      var day = $('[data-f="day"]', card), start = $('[data-f="start"]', card), end = $('[data-f="end"]', card),
        weeks = $('[data-f="weeks"]', card), room = $('[data-f="room"]', card);
      if (day) s.day = parseInt(day.value, 10) || 1;
      if (start) s.start = parseInt(start.value, 10) || 1;
      if (end) s.end = parseInt(end.value, 10) || s.start;
      if (s.end < s.start) s.end = s.start;
      if (weeks) s.weeks = weeks.value;
      if (room) s.room = room.value;
      s.room = String(s.room || '').trim();
    });
  }

  function normalizeWeeksInput(v) {
    var s = String(v == null ? '' : v);
    var map = { '，': ',', '、': ',', '；': ',', ';': ',', '—': '-', '–': '-', '~': '-', '～': '-', '至': '-', '周': '' };
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === ' ' || ch === '　') continue;
      out += (map[ch] != null ? map[ch] : ch);
    }
    return out;
  }

  function saveCourseFromEditor() {
    var e = state.editing;
    if (!e) return;
    e.name = String(e.name || '').trim();
    if (!e.name) {
      toast('请填写课程名称');
      var fn = $('#fName'); if (fn) fn.focus();
      return;
    }
    if (!e.sessions.length) { toast('请至少添加一个上课时段'); return; }
    for (var i = 0; i < e.sessions.length; i++) {
      var s = e.sessions[i];
      s.day = Math.max(1, Math.min(7, parseInt(s.day, 10) || 1));
      s.start = Math.max(1, Math.min(PERIOD_COUNT, parseInt(s.start, 10) || 1));
      s.end = Math.max(s.start, Math.min(PERIOD_COUNT, parseInt(s.end, 10) || s.start));
      s.weeks = normalizeWeeksInput(s.weeks);
      if (!s.weeks) s.weeks = '1-16';
      if (!Object.keys(parseWeeks(s.weeks)).length) {
        toast('周次格式不对：「' + s.weeks + '」' + NL + '可以写 1-16、1-5,7-14、2-16双');
        return;
      }
      s.room = String(s.room || '').trim();
    }
    if (state.editingId) {
      var idx = -1;
      for (var j = 0; j < state.data.courses.length; j++) {
        if (state.data.courses[j].id === state.editingId) { idx = j; break; }
      }
      if (idx >= 0) state.data.courses[idx] = e; else state.data.courses.push(e);
      toast('已保存「' + e.name + '」');
    } else {
      if (!e.id) e.id = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 9000 + 1000);
      state.data.courses.push(e);
      toast('已添加「' + e.name + '」');
    }
    state.editing = null;
    state.editingId = null;
    saveData();
    closeSheet();
    render();
  }


  /* ---------------- 日程视图 ---------------- */
  function agendaHTML() {
    var d = state.data, cal = d.calendar, info = semesterInfo();
    var week = state.viewWeek;
    var isCurrent = info.inSem && week === info.week;
    var isExam = cal.examWeeks.indexOf(week) >= 0;
    var ws = weekStart(week);
    var todayKey = ymd(info.today);
    var weekEnd = addDays(ws, 6);
    var center = '<b>第' + week + '周</b>' +
      (isCurrent ? '<span class="mini-pill">本周</span>' : '') +
      '<span>' + esc(mdShort(ws) + ' – ' + mdShort(weekEnd)) + '</span>';
    var out = '<div class="agenda-page">' +
      '<div class="page-head"><div><h1 class="page-title">日程</h1><div class="page-sub">' + esc(cal.name) + '</div></div></div>' +
      '<div class="week-bar">' +
        '<button type="button" class="wb-btn" id="agPrev" aria-label="上一周">‹</button>' +
        '<div class="wb-center">' + center + '</div>' +
        '<button type="button" class="wb-btn" id="agNext" aria-label="下一周">›</button>' +
      '</div>';
    if (isExam) out += '<div class="banner exam">📝 第' + week + '周是考试周，本周不安排新课</div>';
    if (!info.inSem) {
      out += '<div class="banner">' + (info.before ? '🎒 学期还没开始，当前显示第 1 周' : '🎉 本学期已结束，当前显示最后一周') + '</div>';
    }
    var holiBanners = '';
    for (var h = 0; h < cal.holidays.length; h++) {
      var hv = cal.holidays[h];
      if (hv.start <= ymd(weekEnd) && hv.end >= ymd(ws)) {
        var hs = parseDate(hv.start), he = parseDate(hv.end);
        holiBanners += '<div class="banner holiday">🎈 ' + esc(hv.name) + '：' + md(hs) + (hv.end !== hv.start ? ' – ' + md(he) : '') + ' 放假，注意课程安排</div>';
      }
    }
    out += holiBanners;
    for (var i = 0; i < 7; i++) {
      var date = addDays(ws, i);
      var key = ymd(date);
      var isToday = key === todayKey;
      var hol = holidayOf(date);
      var items = activeSessionsOn(d.courses, week, i + 1);
      var cls = 'ag-day' + (isToday ? ' today' : '');
      var badge = '';
      if (isToday) badge += '<span class="today-badge">今天</span>';
      if (hol) badge += '<span class="holi-badge">' + esc(hol.name) + '</span>';
      out += '<div class="' + cls + '">' +
        '<div class="ag-date"><span class="ag-wd">' + DAY_NAMES[i] + '</span><span class="ag-md">' + md(date) + '</span>' + badge + '</div>' +
        '<div class="ag-list">';
      if (!items.length) {
        out += '<div class="ag-empty">' + (isExam ? '考试周，无新课' : (isToday ? '今天没有课，好好休息～' : (hol ? '假期愉快，没有课程安排' : '这一天没有课'))) + '</div>';
      } else {
        items.forEach(function (it) {
          var c = it.course, s = it.session;
          var col = COLORS[c.color] || COLORS.pink;
          var p1 = d.periods[s.start - 1], p2 = d.periods[s.end - 1];
          var spanTxt = s.start === s.end ? ('第' + s.start + '节') : ('第' + s.start + '–' + s.end + '节');
          var metaParts = [];
          if (c.teacher) metaParts.push('👩‍🏫 ' + c.teacher);
          metaParts.push(s.room ? ('📍 ' + s.room) : '📍 地点未填写');
          out += '<button type="button" class="ag-item" data-cid="' + esc(c.id) + '">' +
            '<span class="ag-item-bar" style="background:linear-gradient(180deg,' + col.bg + ',' + col.deep + ')"></span>' +
            '<span class="ag-item-main">' +
              '<span class="ag-item-time">' + esc(p1.start + '–' + p2.end) + ' · ' + spanTxt + '</span>' +
              '<span class="ag-item-name">' + esc(c.name) + '</span>' +
              '<span class="ag-item-meta">' + esc(metaParts.join(' · ')) + '</span>' +
              '<span class="ag-item-weeks">周次：第' + esc(fmtWeeksPlain(s.weeks)) + '周</span>' +
            '</span>' +
            '<span class="ag-arrow">›</span>' +
          '</button>';
        });
      }
      out += '</div></div>';
    }
    out += '</div>';
    return out;
  }

  function bindAgenda() {
    var prev = $('#agPrev'), next = $('#agNext');
    if (prev) prev.onclick = function () { changeWeek(state.viewWeek - 1); };
    if (next) next.onclick = function () { changeWeek(state.viewWeek + 1); };
    $$('.ag-item').forEach(function (it) {
      it.onclick = function () { openCourseDetail(it.getAttribute('data-cid')); };
    });
  }

  /* ---------------- 课程列表 ---------------- */
  function coursesHTML() {
    var list = state.data.courses;
    var week = state.viewWeek;
    var weekOn = list.filter(function (c) { return courseHasActive(c, week); }).length;
    var out = '<div class="courses-page">' +
      '<div class="page-head">' +
        '<div><h1 class="page-title">课程</h1><div class="page-sub">共 ' + list.length + ' 门 · 第' + week + '周有 ' + weekOn + ' 门课</div></div>' +
        '<button type="button" class="round-add" id="btnAddCoursePage" aria-label="添加课程" title="添加课程">＋</button>' +
      '</div>';
    if (!list.length) {
      out += '<div class="empty-state">还没有课程<br>点右上角「＋」添加第一门课，或在「设置」中导入课表</div></div>';
      return out;
    }
    out += '<div class="course-list">';
    list.forEach(function (c) {
      var col = COLORS[c.color] || COLORS.pink;
      var on = courseHasActive(c, week);
      var subParts = [];
      subParts.push(c.teacher ? c.teacher : '教师未填');
      if (c.code) subParts.push(c.code);
      subParts.push(on ? '第' + week + '周有课' : '第' + week + '周无课');
      var sess = c.sessions.map(function (s) {
        var spanTxt = s.start === s.end ? ('第' + s.start + '节') : ('第' + s.start + '–' + s.end + '节');
        return '<div class="course-sess">' + DAY_NAMES[s.day - 1] + ' ' + spanTxt + ' · 第' + esc(fmtWeeksPlain(s.weeks)) + '周' + (s.room ? ' · ' + esc(s.room) : '') + '</div>';
      }).join('');
      out += '<div class="course-card" data-cid="' + esc(c.id) + '" role="button" tabindex="0">' +
        '<span class="course-dot" style="background:linear-gradient(140deg,' + col.bg + ',' + col.deep + ')"></span>' +
        '<div class="course-main">' +
          '<div class="course-name">' + esc(c.name) + '</div>' +
          '<div class="course-sub">' + esc(subParts.join(' · ')) + '</div>' +
          sess +
        '</div>' +
        '<button type="button" class="course-edit" data-edit="' + esc(c.id) + '" aria-label="编辑课程" title="编辑">✎</button>' +
      '</div>';
    });
    out += '</div></div>';
    return out;
  }

  function bindCourses() {
    var add = $('#btnAddCoursePage');
    if (add) add.onclick = function () { openCourseEditor(null); };
    $$('.course-card').forEach(function (card) {
      var cid = card.getAttribute('data-cid');
      card.onclick = function (e) {
        var edit = e.target && e.target.closest ? e.target.closest('[data-edit]') : null;
        if (edit) { openCourseEditor(edit.getAttribute('data-edit')); return; }
        openCourseDetail(cid);
      };
      card.onkeydown = function (e) {
        if (e.key === 'Enter' && e.target === card) openCourseDetail(cid);
      };
    });
  }


  /* ---------------- 设置 ---------------- */
  function settingsHTML() {
    var d = state.data, cal = d.calendar, info = semesterInfo();
    var chips = '';
    cal.examWeeks.forEach(function (w) { chips += '<span class="chip exam-chip">考试周 第' + w + '周</span>'; });
    cal.holidays.forEach(function (h) {
      var s = parseDate(h.start), e = parseDate(h.end);
      var txt = h.name + ' ' + mdShort(s) + (h.end !== h.start ? '–' + mdShort(e) : '');
      chips += '<span class="chip holiday-chip">' + esc(txt) + '</span>';
    });
    if (!chips) chips = '<span class="chip">暂无考试周或假期</span>';
    var notes = '';
    if (cal.notes.length) {
      notes = '<ul class="notes">' + cal.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
    }
    var periods = d.periods.map(function (p, i) {
      return '<div class="period-item"><b>' + (i + 1) + '</b><span>' + esc(p.start) + '–' + esc(p.end) + '</span></div>';
    }).join('');
    var html = '<div class="set-wrap">' +
      '<div class="page-head"><div><h1 class="page-title">设置</h1><div class="page-sub">校历、作息时间与数据都保存在本机</div></div></div>' +

      '<div class="card">' +
        '<div class="card-head"><h2>校历</h2><button type="button" class="link-btn" id="btnEditCalendar">编辑校历</button></div>' +
        '<div class="cal-name">' + esc(cal.name) + '</div>' +
        (cal.school ? '<div class="cal-school">' + esc(cal.school) + '</div>' : '') +
        '<div class="cal-range">' + esc(ymdLong(info.start) + ' – ' + ymdLong(info.end)) + ' · 共 ' + cal.totalWeeks + ' 周</div>' +
        '<div class="cal-chips">' + chips + '</div>' +
        notes +
      '</div>' +

      '<div class="card">' +
        '<div class="card-head"><h2>作息时间</h2><button type="button" class="link-btn" id="btnEditPeriods">修改时间</button></div>' +
        '<div class="card-hint" style="margin-bottom:8px">每天 12 节课 · 24 小时制</div>' +
        '<div class="period-grid">' + periods + '</div>' +
      '</div>' +

      '<div class="card">' +
        '<div class="card-head"><h2>显示</h2></div>' +
        '<label class="switch-row"><span>课表淡化显示「非本周」课程</span><input type="checkbox" id="swInactive"' + (d.settings.showInactive !== false ? ' checked' : '') + '><i class="switch"></i></label>' +
        '<label class="switch-row"><span>课程方块显示教师姓名</span><input type="checkbox" id="swTeacher"' + (d.settings.showTeacher ? ' checked' : '') + '><i class="switch"></i></label>' +
      '</div>' +

      '<div class="card">' +
        '<div class="card-head"><h2>数据管理</h2><span class="card-hint">JSON 备份，可迁移或恢复</span></div>' +
        '<div class="data-grid">' +
          '<button type="button" class="data-btn" data-act="all"><b>导出完整备份</b><span>课程 + 校历 + 时间 + 设置</span></button>' +
          '<button type="button" class="data-btn" data-act="courses"><b>仅导出课表</b><span>全部课程与上课时段</span></button>' +
          '<button type="button" class="data-btn" data-act="calendar"><b>仅导出校历</b><span>学期、假期与作息时间</span></button>' +
          '<button type="button" class="data-btn" data-act="import"><b>导入数据</b><span>选择文件或粘贴 JSON</span></button>' +
        '</div>' +
        '<div class="card-hint" style="margin-top:10px;line-height:1.5">导出文件保存在手机「下载」文件夹；导入会覆盖对应的现有数据，建议先导出完整备份。</div>' +
        '<div class="data-links"><button type="button" class="link-btn" id="lnkFormat">格式说明</button><span class="dot">·</span><button type="button" class="link-btn danger-text" id="lnkReset">恢复默认</button></div>' +
      '</div>' +

      '<div class="card about">' +
        '<div class="about-logo">🍬</div>' +
      '<div><b>TIMETABLE <small>v1.0.2</small></b>' +
        '<p>离线可用 · 完全免费 · 数据只保存在本机<br>内置：电子科技大学 2026-2027 学年第二学期</p></div>' +
      '</div>' +
    '</div>';
    return html;
  }

  function bindSettings() {
    var ec = $('#btnEditCalendar'); if (ec) ec.onclick = openCalendarEditor;
    var ep = $('#btnEditPeriods'); if (ep) ep.onclick = openPeriodsEditor;
    var sw1 = $('#swInactive');
    if (sw1) sw1.onchange = function () {
      state.data.settings.showInactive = !!sw1.checked;
      saveData();
      toast(sw1.checked ? '已开启：非本周课程淡化显示' : '已关闭：只显示本周课程');
    };
    var sw2 = $('#swTeacher');
    if (sw2) sw2.onchange = function () {
      state.data.settings.showTeacher = !!sw2.checked;
      saveData();
      render();
      toast(sw2.checked ? '已开启：课程方块显示教师' : '已关闭：课程方块不显示教师');
    };
    $$('.data-btn').forEach(function (b) {
      b.onclick = function () { handleDataAction(b.getAttribute('data-act')); };
    });
    var lf = $('#lnkFormat'); if (lf) lf.onclick = openFormatHelp;
    var lr = $('#lnkReset');
    if (lr) lr.onclick = function () {
      confirmDialog('确定恢复为内置的默认课表与校历吗？' + NL + '你当前修改过的课程、校历、作息时间和设置都会被默认数据替换。' + NL + '建议先「导出完整备份」。', function () {
        state.data = clone(window.DEFAULT_DATA);
        saveData();
        state.viewWeek = initialWeek();
        render();
        window.scrollTo(0, 0);
        toast('已恢复默认数据');
      }, '恢复默认', '恢复默认数据');
    };
  }

  /* ---------------- 导出 / 导入 ---------------- */
  function fileStamp(d) {
    return String(d.getFullYear()) + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }

  function exportText(kind) {
    var now = new Date();
    var payload;
    if (kind === 'all') payload = { app: 'macaron-timetable', type: 'full', version: 1, exportedAt: now.toISOString(), data: state.data };
    else if (kind === 'courses') payload = { app: 'macaron-timetable', type: 'courses', version: 1, exportedAt: now.toISOString(), courses: state.data.courses };
    else payload = { app: 'macaron-timetable', type: 'calendar', version: 1, exportedAt: now.toISOString(), calendar: state.data.calendar, periods: state.data.periods };
    var text = JSON.stringify(payload, null, 2);
    var fileName = 'macaron-tt-' + kind + '-' + fileStamp(now) + '.json';
    var bridge = window.AndroidBridge;
    if (bridge && typeof bridge.saveTextFile === 'function') {
      try {
        var saved = bridge.saveTextFile(fileName, 'application/json', text);
        if (saved === false) { toast('导出失败：无法写入手机「下载」文件夹'); return; }
        toast('已导出到「下载」文件夹：' + fileName);
        return;
      } catch (e) {
        toast('导出失败，请重试');
        return;
      }
    }
    try {
      var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click();
      setTimeout(function () {
        if (a.parentNode) a.parentNode.removeChild(a);
        URL.revokeObjectURL(url);
      }, 800);
      toast('已导出：' + fileName);
    } catch (e) {
      toast('当前环境不支持直接下载，请在应用内导出');
    }
  }

  function handleDataAction(act) {
    if (act === 'import') { openImportSheet(); return; }
    if (act === 'all' || act === 'courses' || act === 'calendar') exportText(act);
  }

  var IMPORT_TIPS = '支持三种内容：完整备份（type=full）、仅课程表（type=courses）、仅校历（type=calendar，可带 periods 作息时间）。' + NL + '也可以直接粘贴一个课程数组，或本应用导出的完整 data 对象。';

  function openImportSheet() {
    var html = sheetHeader('导入数据', '读取 .json 备份文件，或把内容粘贴到下方') +
      '<div class="import-box">' +
        '<div class="se-row">' +
          '<button type="button" class="btn ghost grow" id="btnPickFile">📂 选择文件</button>' +
          '<button type="button" class="btn ghost grow" id="btnPaste">📋 粘贴</button>' +
        '</div>' +
        '<div class="or-line">或把 JSON 内容粘贴到这里</div>' +
        '<textarea id="importText" class="import-text" placeholder="在这里粘贴 JSON，或点击上方「选择文件」读取 .json 备份文件" autocomplete="off" spellcheck="false"></textarea>' +
        '<div class="card-hint" style="line-height:1.6">' + esc(IMPORT_TIPS) + '</div>' +
        '<div class="sheet-tip">导入前会先显示识别到的内容，并需要再次确认；不会直接覆盖现有数据。</div>' +
      '</div>' +
      '<div class="sheet-actions">' +
        '<button type="button" class="btn ghost" data-close>取消</button>' +
        '<button type="button" class="btn primary" id="btnDoImport">导入</button>' +
      '</div>';
    openSheet(html, function (root) {
      root.querySelector('#btnPickFile').onclick = function () {
        var fi = $('#fileInput');
        if (fi) { fi.value = ''; fi.click(); }
      };
      root.querySelector('#btnPaste').onclick = pasteIntoImport;
      root.querySelector('#btnDoImport').onclick = applyImportText;
    });
  }

  function pasteIntoImport() {
    var ta = $('#importText');
    if (!ta) return;
    var apply = function (txt) {
      txt = String(txt == null ? '' : txt);
      if (!txt.trim()) { toast('剪贴板是空的，或没有文字内容'); return; }
      ta.value = txt;
      toast('已粘贴，请点击「导入」确认');
    };
    var bridge = window.AndroidBridge;
    if (bridge && typeof bridge.readClipboard === 'function') {
      try {
        var t = bridge.readClipboard();
        if (t != null) { apply(t); return; }
      } catch (e) { /* 回退到浏览器剪贴板 */ }
    }
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(apply, function () { toast('无法读取剪贴板，请长按输入框手动粘贴'); });
    } else {
      toast('请长按输入框手动粘贴');
    }
  }

  function applyImportText() {
    var ta = $('#importText');
    if (!ta) return;
    var text = String(ta.value || '').trim();
    if (!text) { toast('请先粘贴或选择要导入的 JSON 内容'); ta.focus(); return; }
    handleImportText(text);
  }

  function detectImportPayload(obj) {
    if (!obj || typeof obj !== 'object') return null;
    if (Array.isArray(obj)) return { kind: 'courses', courses: obj };
    var t = obj.type;
    if (t === 'full' && obj.data && typeof obj.data === 'object') return { kind: 'full', data: obj.data };
    if (t === 'courses' && Array.isArray(obj.courses)) return { kind: 'courses', courses: obj.courses };
    if (t === 'calendar' && ((obj.calendar && typeof obj.calendar === 'object') || Array.isArray(obj.periods))) return { kind: 'calendar', calendar: obj.calendar || null, periods: obj.periods };
    if (t === 'full' || t === 'courses' || t === 'calendar') return null;
    if (obj.data && typeof obj.data === 'object' && (obj.data.calendar || obj.data.courses)) return { kind: 'full', data: obj.data };
    if (Array.isArray(obj.courses) && obj.calendar && typeof obj.calendar === 'object') return { kind: 'full', data: obj };
    if (Array.isArray(obj.courses)) return { kind: 'courses', courses: obj.courses };
    if (obj.calendar && typeof obj.calendar === 'object') return { kind: 'calendar', calendar: obj.calendar, periods: obj.periods };
    if (Array.isArray(obj.periods)) return { kind: 'calendar', calendar: null, periods: obj.periods };
    return null;
  }

  function handleImportText(text) {
    var obj;
    try { obj = JSON.parse(text); }
    catch (e) {
      toast('解析失败：这不是有效的 JSON' + NL + '请确认内容复制完整，或使用本应用「导出」的文件');
      return;
    }
    var p = detectImportPayload(obj);
    if (!p) {
      toast('无法识别导入内容' + NL + '需要完整备份、课程表或校历 JSON（可点设置里的「格式说明」查看）');
      return;
    }
    if (p.kind === 'full') {
      var nd = normalizeData(p.data);
      var rawCourses = (p.data && Array.isArray(p.data.courses)) ? p.data.courses : [];
      if (rawCourses.length > 0 && nd.courses.length === 0) { toast('备份里没有识别到有效课程，已取消导入'); return; }
      var msgFull = '将导入完整备份：' + nd.calendar.name + NL +
        '· 学期：' + nd.calendar.startDate + ' 起，共 ' + nd.calendar.totalWeeks + ' 周' + NL +
        '· 假期：' + nd.calendar.holidays.length + ' 个 · 作息：' + nd.periods.length + ' 节' + NL +
        '· 课程：' + nd.courses.length + ' 门' + NL + NL +
        '会覆盖当前全部数据（课程、校历、作息时间与显示设置）。是否继续？';
      confirmDialog(msgFull, function () {
        state.data = nd;
        saveData();
        state.viewWeek = initialWeek();
        closeSheet();
        render();
        window.scrollTo(0, 0);
        toast('导入成功：完整备份已生效');
      }, '覆盖并导入', '确认导入');
      return;
    }
    if (p.kind === 'courses') {
      if (!Array.isArray(p.courses)) { toast('课程表格式不对：courses 应为数组'); return; }
      var nc = normalizeCourses(p.courses, []);
      if (p.courses.length > 0 && nc.length === 0) { toast('没有识别到有效课程：每门课至少要有名称和一个包含星期的时段'); return; }
      var msgC = '将导入课程表：共 ' + nc.length + ' 门课程' + NL +
        '会替换当前的 ' + state.data.courses.length + ' 门课程；校历、作息时间和显示设置保持不变。是否继续？';
      confirmDialog(msgC, function () {
        state.data.courses = nc;
        saveData();
        closeSheet();
        render();
        window.scrollTo(0, 0);
        toast('导入成功：课程表已更新（' + nc.length + ' 门）');
      }, '覆盖并导入', '确认导入');
      return;
    }
    /* 校历 / 作息时间 */
    var hasCal = !!(p.calendar && typeof p.calendar === 'object');
    var hasPer = Array.isArray(p.periods);
    if (!hasCal && !hasPer) { toast('校历内容为空，无法导入'); return; }
    var ncal = hasCal ? normalizeCalendar(p.calendar, state.data.calendar) : clone(state.data.calendar);
    var nper = hasPer ? normalizePeriods(p.periods, state.data.periods) : clone(state.data.periods);
    var msgCal = (hasCal ? '将导入校历：' + ncal.name + NL : '将只导入作息时间（保留当前校历：' + ncal.name + '）' + NL) +
      (hasCal ? ('· 开学：' + ncal.startDate + '（第1周周一），共 ' + ncal.totalWeeks + ' 周' + NL +
        '· 考试周：' + (ncal.examWeeks.length ? '第' + ncal.examWeeks.join('、') + '周' : '未设置') + NL +
        '· 假期：' + ncal.holidays.length + ' 个' + NL) : '') +
      (hasPer ? ('· 作息时间：' + nper.length + ' 节' + NL) : '') + NL +
      '会覆盖当前' + (hasCal ? '校历' : '') + (hasCal && hasPer ? '和' : '') + (hasPer ? '作息时间' : '') + '，课程与设置保持不变。是否继续？';
    confirmDialog(msgCal, function () {
      state.data.calendar = ncal;
      state.data.periods = nper;
      saveData();
      state.viewWeek = initialWeek();
      closeSheet();
      render();
      window.scrollTo(0, 0);
      toast('导入成功：' + (hasCal ? '校历' : '') + (hasCal && hasPer ? '与' : '') + (hasPer ? '作息时间' : '') + '已更新');
    }, '覆盖并导入', '确认导入');
  }

/* ---------------- 编辑校历 ---------------- */
  function openCalendarEditor() {
    var cal = clone(state.data.calendar);
    editCalendarWith(cal);
  }

  function editCalendarWith(cal) {
    openSheet(renderCalendarEditor(cal), function (root) { bindCalendarEditor(cal, root); });
  }

  function renderCalendarEditor(cal) {
    var rows = cal.holidays.map(function (h, i) {
      return '<div class="hol-row" data-idx="' + i + '">' +
        '<label class="field name"><span>名称</span><input data-hf="name" type="text" value="' + esc(h.name || '') + '" placeholder="如：国庆节" autocomplete="off"></label>' +
        '<label class="field"><span>开始</span><input data-hf="start" type="date" value="' + esc(h.start || '') + '"></label>' +
        '<label class="field"><span>结束</span><input data-hf="end" type="date" value="' + esc(h.end || '') + '"></label>' +
        '<button type="button" class="hol-del" data-del="' + i + '" aria-label="删除假期" title="删除">✕</button>' +
      '</div>';
    }).join('');
    var examText = cal._examText != null ? cal._examText : cal.examWeeks.join(',');
    var html = sheetHeader('编辑校历', '修改后点击「保存」，整个课表都会按新校历显示') +
      '<div class="form">' +
        '<label class="field"><span>学期名称</span><input id="calName" type="text" value="' + esc(cal.name) + '" placeholder="例：2026-2027 学年第二学期" autocomplete="off"></label>' +
        '<label class="field"><span>学校</span><input id="calSchool" type="text" value="' + esc(cal.school || '') + '" placeholder="学校名称" autocomplete="off"></label>' +
        '<div class="se-row">' +
          '<label class="field grow"><span>第1周周一（开学日期）</span><input id="calStart" type="date" value="' + esc(cal.startDate) + '"></label>' +
          '<label class="field grow"><span>学期总周数（1–30）</span><input id="calTotal" type="number" min="1" max="30" step="1" inputmode="numeric" value="' + esc(String(cal.totalWeeks)) + '"></label>' +
        '</div>' +
        '<label class="field"><span>考试周（可写 17 或 17,18；没有可留空）</span><input id="calExam" type="text" value="' + esc(examText) + '" placeholder="例：17" autocomplete="off"></label>' +
        '<div class="fmt-note" style="margin:2px 0 0">第1周从「第1周周一」开始，每 7 天为一周。修改开学日期或总周数后，周次与日期对应关系会全部重新计算。</div>' +
        '<div class="sec-title">节假日 · 调休 <small>仅用于日程提示与校历标注，不会自动停课</small></div>' +
        '<div id="holList" style="display:flex;flex-direction:column;gap:8px">' + (rows || '<div class="card-hint" style="padding:4px 2px 8px">还没有节假日，点下方按钮添加</div>') + '</div>' +
        '<button type="button" class="btn ghost full" id="btnAddHoliday">＋ 添加节假日</button>' +
        '<label class="field"><span>校历备注（每行一条）</span><textarea id="calNotes" placeholder="如：8月31日报到注册，9月1日正式行课">' + esc(cal.notes.join(NL)) + '</textarea></label>' +
      '</div>' +
      '<div class="sheet-actions">' +
        '<button type="button" class="btn ghost" data-close>取消</button>' +
        '<button type="button" class="btn primary" id="btnSaveCal">保存</button>' +
      '</div>';
    return html;
  }

  function readCalendarForm(cal, root) {
    var name = root.querySelector('#calName'); if (name) cal.name = name.value.trim();
    var school = root.querySelector('#calSchool'); if (school) cal.school = school.value.trim();
    var sd = root.querySelector('#calStart'); if (sd) cal.startDate = sd.value;
    var tw = root.querySelector('#calTotal'); if (tw) cal.totalWeeks = parseInt(tw.value, 10);
    var ex = root.querySelector('#calExam'); if (ex) cal._examText = ex.value;
    var nt = root.querySelector('#calNotes');
    if (nt) {
      cal.notes = String(nt.value || '').split(NL);
      cal.notesHtml = nt.value;
    }
    var hols = [];
    $$('.hol-row', root).forEach(function (row) {
      var n = row.querySelector('[data-hf="name"]'), s = row.querySelector('[data-hf="start"]'), e = row.querySelector('[data-hf="end"]');
      hols.push({ name: n ? n.value.trim() : '', start: s ? s.value : '', end: e ? e.value : '' });
    });
    cal.holidays = hols;
  }

  function bindCalendarEditor(cal, root) {
    root.querySelector('#btnAddHoliday').onclick = function () {
      readCalendarForm(cal, root);
      cal.holidays.push({ name: '', start: '', end: '' });
      editCalendarWith(cal);
    };
    $$('.hol-del', root).forEach(function (b) {
      b.onclick = function () {
        var idx = parseInt(b.getAttribute('data-del'), 10);
        readCalendarForm(cal, root);
        cal.holidays.splice(idx, 1);
        editCalendarWith(cal);
      };
    });
    root.querySelector('#btnSaveCal').onclick = function () { saveCalendarFromEditor(cal, root); };
  }

  function saveCalendarFromEditor(cal, root) {
    readCalendarForm(cal, root);
    var name = String(cal.name || '').trim();
    if (!name) { toast('请填写学期名称'); return; }
    if (!isValidDateStr(cal.startDate)) { toast('请选择有效的开学日期（第1周周一）'); return; }
    var tw = parseInt(cal.totalWeeks, 10);
    if (!(tw >= 1 && tw <= 30)) { toast('学期总周数需在 1–30 之间'); return; }
    var examMap = parseWeeks(normalizeWeeksInput(cal._examText || ''));
    var examWeeks = Object.keys(examMap).map(function (k) { return parseInt(k, 10); })
      .filter(function (n) { return n >= 1 && n <= tw; })
      .sort(function (a, b) { return a - b; });
    var hols = [];
    for (var i = 0; i < cal.holidays.length; i++) {
      var h = cal.holidays[i];
      var hn = String(h.name || '').trim();
      var hs = String(h.start || ''), he = String(h.end || '');
      if (!hn && !hs && !he) continue;
      if (!hn) { toast('第 ' + (i + 1) + ' 个假期还没填写名称'); return; }
      if (!isValidDateStr(hs)) { toast('「' + hn + '」的开始日期无效，请重新选择'); return; }
      if (!isValidDateStr(he)) he = hs;
      if (he < hs) { toast('「' + hn + '」的结束日期不能早于开始日期'); return; }
      hols.push({ name: hn, start: hs, end: he });
    }
    hols.sort(function (a, b) { return a.start < b.start ? -1 : (a.start > b.start ? 1 : 0); });
    var notes = [];
    var rawNotes = String(cal.notesHtml != null ? cal.notesHtml : cal.notes.join(NL)).split(NL);
    rawNotes.forEach(function (n) { n = String(n).trim(); if (n) notes.push(n); });
    var nc = {
      name: name, school: String(cal.school || '').trim(), startDate: cal.startDate, totalWeeks: tw,
      examWeeks: examWeeks, holidays: hols, notes: notes
    };
    state.data.calendar = nc;
    saveData();
    state.viewWeek = initialWeek();
    closeSheet();
    render();
    window.scrollTo(0, 0);
    toast('校历已更新：' + nc.name);
  }

  /* ---------------- 编辑作息时间 ---------------- */
  function openPeriodsEditor() {
    var list = clone(state.data.periods);
    var rows = list.map(function (p, i) {
      return '<div class="pe-row" data-idx="' + i + '"><span class="pe-no">第' + (i + 1) + '节</span>' +
        '<input type="time" data-pf="start" value="' + esc(p.start) + '" aria-label="第' + (i + 1) + '节开始时间">' +
        '<span class="pe-sep">–</span>' +
        '<input type="time" data-pf="end" value="' + esc(p.end) + '" aria-label="第' + (i + 1) + '节结束时间"></div>';
    }).join('');
    var html = sheetHeader('作息时间', '每天 12 节课，可自由调整每节的起止时间') +
      '<div class="fmt-note">时间采用 24 小时制。修改后，课表左侧时间列、课程详情和日程会同步更新。</div>' +
      '<div class="form" id="peList" style="gap:8px">' + rows + '</div>' +
      '<div class="sheet-actions">' +
        '<button type="button" class="btn ghost" data-close>取消</button>' +
        '<button type="button" class="btn primary" id="btnSavePeriods">保存</button>' +
      '</div>';
    openSheet(html, function (root) {
      root.querySelector('#btnSavePeriods').onclick = function () {
        var next = [];
        var rowsEls = $$('.pe-row', root);
        for (var i = 0; i < rowsEls.length; i++) {
          var s = rowsEls[i].querySelector('[data-pf="start"]').value;
          var e = rowsEls[i].querySelector('[data-pf="end"]').value;
          var ns = normTime(s), ne = normTime(e);
          if (!ns || !ne) { toast('第' + (i + 1) + '节时间还没填完整'); return; }
          if (ns >= ne) { toast('第' + (i + 1) + '节：结束时间需要晚于开始时间'); return; }
          next.push({ start: ns, end: ne });
        }
        state.data.periods = next;
        saveData();
        closeSheet();
        render();
        toast('作息时间已更新');
      };
    });
  }

  /* ---------------- 格式说明 / 剪贴板 ---------------- */
  function fmtSample() {
    return [
      '{',
      '  "app": "macaron-timetable",',
      '  "type": "full",',
      '  "version": 1,',
      '  "data": {',
      '    "calendar": {',
      '      "name": "2026-2027 学年第二学期",',
      '      "school": "电子科技大学",',
      '      "startDate": "2027-03-01",',
      '      "totalWeeks": 19,',
      '      "examWeeks": [17],',
      '      "holidays": [',
      '        { "name": "清明节", "start": "2027-04-03", "end": "2027-04-05" }',
      '      ],',
      '      "notes": ["第1周为教学准备周，不安排集中授课"]',
      '    },',
      '    "periods": [',
      '      { "start": "08:30", "end": "09:15" },',
      '      { "start": "09:20", "end": "10:05" }',
      '    ],',
      '    "settings": { "showInactive": true, "showTeacher": false },',
      '    "courses": [',
      '      {',
      '        "id": "c01",',
      '        "name": "微积分 II",',
      '        "teacher": "张老师",',
      '        "code": "D1100250.20",',
      '        "color": "sky",',
      '        "sessions": [',
      '          { "day": 1, "start": 1, "end": 2, "weeks": "1-16", "room": "品学楼A106" },',
      '          { "day": 3, "start": 3, "end": 4, "weeks": "2-16双", "room": "品学楼A106" }',
      '        ]',
      '      }',
      '    ]',
      '  }',
      '}'
    ].join(NL);
  }

  function openFormatHelp() {
    var sample = fmtSample();
    var html = sheetHeader('数据格式说明', 'JSON · 完整备份 / 仅课表 / 仅校历') +
      '<div class="fmt-note"><b>① 周次怎么写</b>：<code>1-16</code> 表示第1到16周；<code>1-5,7-14</code> 表示第1–5周和第7–14周；<code>2-16双</code>（或 <code>2-16even</code>）只上双周，<code>1-15单</code>（或 <code>1-15odd</code>）只上单周。</div>' +
      '<div class="fmt-note"><b>② 时段字段</b>：<code>day</code> 中 1=周一 … 7=周日；<code>start</code> / <code>end</code> 是第几节课（1–12）；<code>room</code> 为上课地点，可留空；一门课可以有多个时段（不同星期、周次或地点）。</div>' +
      '<div class="fmt-note"><b>③ 校历字段</b>：<code>startDate</code> 是第1周周一，格式 <code>YYYY-MM-DD</code>；<code>totalWeeks</code> 为总周数；<code>examWeeks</code> 为考试周数组；<code>holidays</code> 的 <code>start</code> / <code>end</code> 为放假起止日期；<code>notes</code> 为备注字符串数组。</div>' +
      '<div class="fmt-note"><b>④ 作息时间</b>：<code>periods</code> 按第1节到第12节顺序排列，每项 <code>start</code> / <code>end</code> 用 24 小时制 <code>HH:MM</code>；少于 12 项时未写的节次保留默认时间。</div>' +
      '<div class="fmt-note"><b>⑤ 三种导入内容</b>：完整备份 <code>type=full</code>（含 data）；仅课表 <code>type=courses</code>（含 courses 数组）；仅校历 <code>type=calendar</code>（含 calendar，可选 periods）。直接用本应用「导出」得到的文件就是标准格式。</div>' +
      '<div class="fmt-note"><b>⑥ 颜色 color</b>：<code>pink, rose, coral, peach, butter, sage, mint, aqua, sky, periwinkle, teal, lavender, lilac, sand</code>，省略或填错会自动分配。</div>' +
      '<div class="fmt-note" style="margin-top:6px"><b>完整备份示例</b>（可以复制后改成自己的数据再导入）：</div>' +
      '<div class="fmt-pre">' + esc(sample) + '</div>' +
      '<div class="sheet-actions">' +
        '<button type="button" class="btn ghost" id="btnCopySample">复制示例</button>' +
        '<button type="button" class="btn primary" id="btnCloseFmt">知道了</button>' +
      '</div>';
    openSheet(html, function (root) {
      root.querySelector('#btnCopySample').onclick = function () { copyText(sample); };
      root.querySelector('#btnCloseFmt').onclick = function () { closeSheet(); };
    });
  }

  function copyText(text) {
    var bridge = window.AndroidBridge;
    if (bridge && typeof bridge.copyText === 'function') {
      try { bridge.copyText(text); toast('已复制到剪贴板'); return; } catch (e) { /* 回退 */ }
    }
    var fallback = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        toast(ok ? '已复制到剪贴板' : '复制失败，请手动长按选择文字复制');
      } catch (e2) { toast('复制失败，请手动长按选择文字复制'); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('已复制到剪贴板'); }, fallback);
    } else fallback();
  }

  /* ---------------- 初始化 ---------------- */
  function initGlobalHandlers() {
    var sheetRoot = $('#sheetRoot');
    sheetRoot.addEventListener('click', function (e) {
      if (e.target === sheetRoot) { closeSheet(); return; }
      var t = e.target;
      var closer = (t && t.closest) ? t.closest('[data-close]') : null;
      if (closer && sheetRoot.contains(closer)) closeSheet();
    });
    var fi = $('#fileInput');
    if (fi) fi.addEventListener('change', function () {
      var f = fi.files && fi.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var ta = $('#importText');
        if (ta) ta.value = String(reader.result == null ? '' : reader.result);
        toast('已读取文件：' + f.name + NL + '请点击「导入」确认');
      };
      reader.onerror = function () { toast('文件读取失败，请确认选择的是 .json 文本文件'); };
      try { reader.readAsText(f, 'utf-8'); } catch (e) { toast('无法读取该文件类型'); }
      fi.value = '';
    });
    document.addEventListener('keydown', function (e) {
      var dr = $('#dialogRoot'), sr = $('#sheetRoot');
      if (e.key === 'Escape') {
        if (dr && !dr.classList.contains('hidden')) { var c = $('#dlgCancel'); if (c) c.click(); return; }
        if (sr && !sr.classList.contains('hidden')) closeSheet();
        return;
      }
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (sr && !sr.classList.contains('hidden')) return;
      if (state.tab !== 'timetable' && state.tab !== 'agenda') return;
      if (e.key === 'ArrowLeft') changeWeek(state.viewWeek - 1);
      else if (e.key === 'ArrowRight') changeWeek(state.viewWeek + 1);
    });
    window.addEventListener('resize', function () { updateRowHeight(); });
    window.addEventListener('orientationchange', function () { setTimeout(updateRowHeight, 260); });
  }

  function init() {
    state.data = loadData();
    state.viewWeek = initialWeek();
    initGlobalHandlers();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
