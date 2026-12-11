/* 一マス問題：指定された1マスの数字を制限時間内に答える。正誤にかかわらず必ず解説する */
var NP = (typeof NP !== 'undefined') ? NP : {};

(function () {
  'use strict';
  var S = NP.Solver, St = NP.Store, T = NP.Tech;
  var $ = function (id) { return document.getElementById(id); };
  var QUESTIONS_PER_SET = 5;

  var D = null;      // 進行中のセット
  var cellEls = [];

  // ---------- 問題の生成（画面が固まらないよう少しずつ） ----------
  function generate(level, done) {
    var started = Date.now();
    (function chunk() {
      var t0 = Date.now();
      while (Date.now() - t0 < 30) {
        var q = NP.Generator.tryDrill(level);
        if (q) { done(q); return; }
      }
      if (Date.now() - started > 30000) { done(null); return; }
      setTimeout(chunk, 0);
    })();
  }
  function prefetch() {
    if (!D || D.fetching || D.queue.length + D.idx + 1 >= QUESTIONS_PER_SET) return;
    D.fetching = true;
    var token = D;
    generate(D.level, function (q) {
      if (D !== token) return;
      D.fetching = false;
      if (q) D.queue.push(q);
      if (D.waiting) { D.waiting = false; present(); }
      prefetch();
    });
  }

  // ---------- メニュー ----------
  function renderMenu() {
    var d = St.data, maxOpen = Math.min(St.MAX_LEVEL, d.progress.unlocked + 1);
    var html = '<div class="topbar"><h1>一マス問題</h1></div>' +
      '<div class="card" style="font-size:14px;line-height:1.7">黄色の1マスに入る数字を、制限時間内に答えます。' +
      '答えたあとは<b>正解・不正解にかかわらず解説</b>が出るので、テクニックの考え方を1つずつ身につけられます。' +
      '<div class="muted" style="margin-top:4px">1セット ' + QUESTIONS_PER_SET + '問。ナンプレで解放したレベルの1つ上まで挑戦できます。</div></div>';
    html += '<div class="card"><h2>レベルを選ぶ</h2>';
    for (var L = 1; L <= St.MAX_LEVEL; L++) {
      var lv = T.LEVELS[L], locked = L > maxOpen, st = St.drillStats(L);
      var stat = st.n ? '正答率 ' + Math.round(st.correct / st.n * 100) + '%（' + st.correct + '/' + st.n + '）' : 'まだ挑戦していません';
      html += '<div class="level' + (locked ? ' locked' : '') + '"><div class="badge">' + (locked ? '<svg width="20" height="20"><use href="#i-lock"/></svg>' : L) + '</div>' +
        '<div class="info"><div class="title">' + lv.name + ' <span class="chip">制限 ' + fmtLimit(lv.drillTime) + '</span></div>' +
        '<div class="desc">' + lv.drill + '</div>' +
        '<div class="muted" style="margin-top:3px">' + (locked ? 'ナンプレで ' + T.LEVELS[L - 1].name + ' を解放すると挑戦できます' : stat) + '</div></div>' +
        '<button class="btn' + (L === maxOpen ? ' primary' : '') + '" data-dl="' + L + '"' + (locked ? ' disabled' : '') + '>挑戦</button></div>';
    }
    html += '</div>';
    var v = $('view-drill');
    v.innerHTML = html;
    v.onclick = function (e) {
      var b = e.target.closest('[data-dl]');
      if (b && !b.disabled) start(+b.dataset.dl);
    };
  }
  function fmtLimit(s) { return s >= 60 ? (Math.floor(s / 60) + '分' + (s % 60 ? s % 60 + '秒' : '')) : s + '秒'; }

  // ---------- セットの進行 ----------
  function start(level) {
    stopTimer();
    D = { level: level, idx: -1, queue: [], results: [], q: null, phase: 'loading', page: 0, fetching: false, waiting: false };
    if (!cellEls.length) cellEls = NP.Game.buildBoard($('dboard'));
    NP.App.show('drillplay');
    next();
  }
  function next() {
    D.idx++;
    if (D.idx >= QUESTIONS_PER_SET) { showSummary(); return; }
    D.phase = 'loading';
    D.q = null;
    render();
    if (D.queue.length) present();
    else { D.waiting = true; prefetch(); }
  }
  function present() {
    D.q = D.queue.shift();
    D.phase = 'question';
    D.limit = T.LEVELS[D.level].drillTime;
    D.used = 0;
    D.given = null;
    D.page = 0;
    render();
    startTimer();
    prefetch();
  }

  // ---------- タイマー（アプリを離れている間は止まる） ----------
  var timerId = null, lastTick = 0;
  function startTimer() {
    stopTimer();
    lastTick = Date.now();
    timerId = setInterval(function () {
      var now = Date.now();
      if (!document.hidden) D.used += (now - lastTick) / 1000;
      lastTick = now;
      if (D.used >= D.limit) { D.used = D.limit; finishQuestion(null); return; }
      renderTime();
    }, 100);
  }
  function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }

  function answer(d) {
    if (!D || D.phase !== 'question') return;
    finishQuestion(d);
  }
  function finishQuestion(given) {
    stopTimer();
    var q = D.q, correct = given === q.answer;
    var res = { level: D.level, tech: q.tech, correct: correct, timeout: given == null, given: given, answer: q.answer, timeSec: Math.round(D.used * 10) / 10 };
    D.results.push(res);
    St.recordDrill(Object.assign({}, res));
    D.given = given;
    D.phase = 'review';
    D.page = 0;
    if (navigator.vibrate) navigator.vibrate(correct ? 30 : [60, 60, 60]);
    render();
  }

  function exit() {
    stopTimer();
    D = null;
    NP.App.show('drill');
  }

  // ---------- 描画 ----------
  function render() {
    if (!D) return;
    $('d-title').textContent = T.LEVELS[D.level].name + ' 一マス問題';
    var dots = '';
    for (var i = 0; i < QUESTIONS_PER_SET; i++) {
      var r = D.results[i];
      dots += '<i class="' + (r ? (r.correct ? 'ok' : 'ng') : (i === D.idx ? 'cur' : '')) + '"></i>';
    }
    $('d-progress').innerHTML = dots;
    renderTime();
    renderBoard();
    renderPrompt();
    renderPanel();
  }

  function renderTime() {
    var bar = $('d-timebar'), txt = $('d-time');
    if (!D || !D.q) { bar.style.width = '100%'; txt.textContent = ''; return; }
    var left = Math.max(0, D.limit - D.used);
    bar.style.width = (left / D.limit * 100) + '%';
    bar.classList.toggle('low', left <= D.limit * 0.25);
    txt.textContent = D.phase === 'question' ? Math.ceil(left) + '秒' : D.used.toFixed(1) + '秒';
  }

  function currentPage() { return D.phase === 'review' ? D.q.pages[D.page] : null; }

  function renderBoard() {
    var G = NP.Game;
    if (!D.q) {
      for (var c = 0; c < 81; c++) G.paintCell(cellEls[c], { value: 0, cls: [] }, G.baseClassOf(c));
      return;
    }
    var q = D.q, vals = q.values;
    var step = currentPage(), dec = step ? G.stepDecor(step) : null;
    var lastPage = D.phase === 'review' && D.page === q.pages.length - 1;
    var baseCands = q.pages[0].candsSnapshot;
    for (c = 0; c < 81; c++) {
      var v = +vals[c], o = { value: v, given: !!v, notes: 0, cls: [] };
      if (D.phase === 'question') {
        if (!v && q.showCands) o.notes = baseCands[c];
        if (c === q.target) o.cls.push('hl-focus', 'target');
      } else if (step) {
        o.cls = G.decorClasses(dec, c);
        if (!v && q.showCands) {
          // 候補を使う問題：その手順の時点の候補を表示し、消せる候補を赤で示す
          o.notes = step.candsSnapshot[c];
          if (dec.m[c] && dec.m[c].focus && !G.isSingle(step)) o.hl = step.digits;
          o.el = dec.elimMap[c] || null;
        }
        if (c === q.target) {
          if (o.cls.indexOf('hl-focus') < 0) o.cls.push('target');
          if (lastPage) { o.value = q.answer; o.notes = 0; o.cls.push('answer'); }
        }
      }
      G.paintCell(cellEls[c], o, G.baseClassOf(c));
    }
  }

  function renderPrompt() {
    var el = $('d-prompt'), q = D.q;
    if (D.phase === 'loading') { el.className = 'drill-prompt'; el.innerHTML = '問題を作成中…'; return; }
    if (D.phase === 'question') {
      el.className = 'drill-prompt';
      el.innerHTML = '黄色のマス（' + S.cellName(q.target) + '）に入る数字は？' + (q.showCands ? '<span class="muted">（小さい数字は候補）</span>' : '');
      return;
    }
    var r = D.results[D.results.length - 1];
    if (r.correct) { el.className = 'drill-prompt ok'; el.innerHTML = '○ 正解！ <span class="num">' + r.timeSec.toFixed(1) + '秒</span>'; }
    else if (r.timeout) { el.className = 'drill-prompt ng'; el.innerHTML = '時間切れ　正解は <b>' + r.answer + '</b>'; }
    else { el.className = 'drill-prompt ng'; el.innerHTML = '× 不正解　あなた ' + r.given + ' → 正解は <b>' + r.answer + '</b>'; }
  }

  function renderPanel() {
    var pad = $('dnumpad'), panel = $('dpanel');
    if (D.phase !== 'review') {
      panel.classList.remove('open');
      var html = '';
      for (var d = 1; d <= 9; d++) html += '<button data-d="' + d + '"' + (D.phase !== 'question' ? ' disabled' : '') + '>' + d + '</button>';
      pad.innerHTML = html;
      return;
    }
    panel.classList.add('open');
    var q = D.q, step = q.pages[D.page], ex = T.explainStep(step), n = q.pages.length, dots = '';
    for (var i = 0; i < n; i++) dots += '<i class="' + (i === D.page ? 'on' : '') + '"></i>';
    var head = n > 1 ? '<div class="muted">解説 ' + (D.page + 1) + ' / ' + n + (step.place ? '（数字が決まる）' : '（候補を絞る）') + '</div>' : '';
    var intro = D.page === 0 ? '<p class="muted" style="margin:2px 0">この問題で練習するテクニック：<b>' + T.TECHS[q.tech].name + '</b></p>' : '';
    $('dp-title').textContent = ex.name;
    $('dp-dots').innerHTML = n > 1 ? dots : '';
    $('dp-body').innerHTML = intro + head + NP.Game.legendHtml(step) + '<p>' + ex.specific + '</p>' +
      '<details class="general"><summary>「' + ex.name + '」とは？</summary><p>' + ex.general + '</p></details>';
    $('dp-body').scrollTop = 0;
    var last = D.page === n - 1, isEnd = D.idx === QUESTIONS_PER_SET - 1;
    $('dp-foot').innerHTML = (D.page > 0 ? '<button class="btn" data-p="prev">前へ</button>' : '') +
      (last ? '<button class="btn primary" data-p="next-q">' + (isEnd ? '結果を見る' : '次の問題') + '</button>'
        : '<button class="btn primary" data-p="next">次へ</button>');
    St.recordDex(step.tech, {
      tech: step.tech, v: step.valuesSnapshot.join(''), cands: step.candsSnapshot,
      focus: step.focus, support: step.support, unit: step.unit, elims: step.elims, digits: step.digits,
      place: step.place, text: ex.specific
    });
  }

  function showSummary() {
    stopTimer();
    var rs = D.results, ok = rs.filter(function (r) { return r.correct; }).length;
    var avg = rs.length ? rs.reduce(function (s, r) { return s + r.timeSec; }, 0) / rs.length : 0;
    var lv = T.LEVELS[D.level];
    var html = '<h2>' + lv.name + ' 一マス問題 結果</h2>' +
      '<div class="result-big num">' + ok + ' / ' + rs.length + '</div>' +
      '<div style="text-align:center" class="muted">平均 ' + avg.toFixed(1) + '秒（制限 ' + fmtLimit(lv.drillTime) + '）</div>' +
      '<table class="compare drill-sum"><tr><th></th><th>テクニック</th><th>結果</th><th>時間</th></tr>' +
      rs.map(function (r, i) {
        return '<tr><td>Q' + (i + 1) + '</td><td>' + T.TECHS[r.tech].name + '</td><td class="' + (r.correct ? 'up' : 'down') + '">' +
          (r.correct ? '○' : (r.timeout ? '時間切れ' : '×')) + '</td><td class="num">' + r.timeSec.toFixed(1) + '秒</td></tr>';
      }).join('') + '</table>';
    var st = St.drillStats(D.level);
    html += '<div class="banner">' + lv.name + ' の通算正答率 <b>' + Math.round(st.correct / st.n * 100) + '%</b>（' + st.correct + '/' + st.n + '）' +
      (st.recentRate != null ? '・直近10問 <b>' + st.recentRate + '%</b>' : '') + '</div>';
    html += '<div class="actions"><button class="btn" data-m="menu">レベル選択へ</button><button class="btn primary" data-m="again">もう1セット</button></div>';
    var level = D.level;
    D = null;
    NP.App.modal(html, function (a) {
      NP.App.closeModal();
      if (a === 'again') start(level);
      else NP.App.show('drill');
    }, true);
  }

  // ---------- イベント ----------
  function bind() {
    $('dnumpad').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b && !b.disabled) answer(+b.dataset.d);
    });
    $('dp-foot').addEventListener('click', function (e) {
      var b = e.target.closest('[data-p]');
      if (!b || !D) return;
      if (b.dataset.p === 'prev') { D.page--; render(); }
      else if (b.dataset.p === 'next') { D.page++; render(); }
      else if (b.dataset.p === 'next-q') next();
    });
    $('d-exit').onclick = exit;
    document.addEventListener('keydown', function (e) {
      if (!D || !document.body.classList.contains('drilling')) return;
      if (D.phase === 'question' && e.key >= '1' && e.key <= '9') answer(+e.key);
    });
  }

  NP.Drill = { bind: bind, renderMenu: renderMenu, start: start, isActive: function () { return !!D; } };
})();
