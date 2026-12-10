/* 保存（localStorage）・レベル解放・再出題スケジュール */
var NP = (typeof NP !== 'undefined') ? NP : {};

(function () {
  'use strict';
  var KEY = 'numpre.v1';
  var INTERVALS = [3, 7, 14, 30, 60];   // 再出題までの日数
  var CLEARS_TO_UNLOCK = 3;             // 次のレベル解放に必要なクリア数
  var GOOD_MAX_MISTAKES = 3;

  function blank() {
    return {
      version: 1,
      puzzles: {},
      attempts: [],
      review: {},
      progress: { unlocked: 1, clears: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
      current: null,
      dex: {},
      settings: { autoClearNotes: true, showMistakes: true, highlightSame: true }
    };
  }

  var data = blank();
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var parsed = JSON.parse(raw), b = blank();
        Object.keys(b).forEach(function (k) { if (parsed[k] === undefined) parsed[k] = b[k]; });
        parsed.settings = Object.assign(b.settings, parsed.settings);
        data = parsed;
      }
    } catch (e) { console.warn('load failed', e); }
    return data;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { console.warn('save failed', e); }
  }

  // ---------- 日付 ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dateStr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return dateStr(NP.Store.now()); }
  function addDays(str, n) {
    var p = str.split('-').map(Number), d = new Date(p[0], p[1] - 1, p[2]);
    d.setDate(d.getDate() + n);
    return dateStr(d);
  }
  function daysBetween(a, b) {
    var pa = a.split('-').map(Number), pb = b.split('-').map(Number);
    return Math.round((new Date(pb[0], pb[1] - 1, pb[2]) - new Date(pa[0], pa[1] - 1, pa[2])) / 86400000);
  }

  // ---------- 問題 ----------
  function addPuzzle(p) {
    var id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    data.puzzles[id] = { id: id, level: p.level, givens: p.givens, solution: p.solution, createdAt: today() };
    save();
    return data.puzzles[id];
  }

  function isGood(a) { return a.hints === 0 && a.mistakes <= GOOD_MAX_MISTAKES; }

  // クリアを記録。戻り値：{ attempt, previous, unlockedLevel, review }
  function recordClear(game) {
    var a = {
      id: 'a' + Date.now().toString(36),
      puzzleId: game.puzzleId, level: game.level, date: today(), ts: Date.now(),
      timeSec: game.elapsed, hints: game.hints, mistakes: game.mistakes, review: !!game.isReview
    };
    var prevList = data.attempts.filter(function (x) { return x.puzzleId === a.puzzleId; });
    var previous = prevList.length ? prevList[prevList.length - 1] : null;
    data.attempts.push(a);

    // 再出題スケジュール
    var r = data.review[a.puzzleId] || { step: -1, count: 0 };
    r.step = isGood(a) ? Math.min(r.step + 1, INTERVALS.length - 1) : Math.max(0, r.step);
    r.count = (r.count || 0) + 1;
    r.nextDue = addDays(a.date, INTERVALS[r.step]);
    data.review[a.puzzleId] = r;

    // レベル解放（新しい問題をヒントなし・ミス3回以内でクリア）
    var unlockedLevel = null;
    if (!a.review && isGood(a)) {
      data.progress.clears[a.level] = (data.progress.clears[a.level] || 0) + 1;
      if (a.level === data.progress.unlocked && data.progress.unlocked < 5 &&
        data.progress.clears[a.level] >= CLEARS_TO_UNLOCK) {
        data.progress.unlocked++;
        unlockedLevel = data.progress.unlocked;
      }
    }
    data.current = null;
    save();
    return { attempt: a, previous: previous, unlockedLevel: unlockedLevel, review: r, history: prevList.concat([a]) };
  }

  function dueReviews() {
    var t = today();
    var curId = data.current && data.current.puzzleId;
    return Object.keys(data.review)
      .filter(function (id) { return data.review[id].nextDue <= t && id !== curId && data.puzzles[id]; })
      .sort(function (a, b) { return data.review[a].nextDue < data.review[b].nextDue ? -1 : 1; })
      .map(function (id) {
        var hist = data.attempts.filter(function (x) { return x.puzzleId === id; });
        return { puzzle: data.puzzles[id], review: data.review[id], last: hist[hist.length - 1], count: hist.length };
      });
  }
  function upcomingReviews() {
    var t = today();
    return Object.keys(data.review).filter(function (id) { return data.review[id].nextDue > t; })
      .map(function (id) { return data.review[id].nextDue; }).sort();
  }

  // ---------- カレンダー・連続日数 ----------
  function countsByDate() {
    var m = {};
    data.attempts.forEach(function (a) { m[a.date] = (m[a.date] || 0) + 1; });
    return m;
  }
  function streak() {
    var m = countsByDate(), t = today();
    var d = m[t] ? t : addDays(t, -1), n = 0;
    while (m[d]) { n++; d = addDays(d, -1); }
    // 最長記録
    var dates = Object.keys(m).sort(), best = 0, run = 0, prev = null;
    dates.forEach(function (x) { run = (prev && daysBetween(prev, x) === 1) ? run + 1 : 1; best = Math.max(best, run); prev = x; });
    return { current: n, best: best, playedToday: !!m[t] };
  }

  function recordDex(tech, example) {
    var first = !data.dex[tech];
    data.dex[tech] = { seenAt: today(), example: example, count: ((data.dex[tech] && data.dex[tech].count) || 0) + 1 };
    save();
    return first;
  }

  NP.Store = {
    load: load, save: save, get data() { return data; }, set data(v) { data = v; },
    now: function () { return new Date(); },
    today: today, addDays: addDays, daysBetween: daysBetween, dateStr: dateStr,
    addPuzzle: addPuzzle, recordClear: recordClear, dueReviews: dueReviews, upcomingReviews: upcomingReviews,
    countsByDate: countsByDate, streak: streak, recordDex: recordDex, isGood: isGood,
    INTERVALS: INTERVALS, CLEARS_TO_UNLOCK: CLEARS_TO_UNLOCK, GOOD_MAX_MISTAKES: GOOD_MAX_MISTAKES
  };
})();
