/* ホーム・成長・カレンダー・図鑑・結果画面 */
var NP = (typeof NP !== 'undefined') ? NP : {};

(function () {
  'use strict';
  var St = NP.Store, T = NP.Tech;
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (s) { return NP.Game.fmtTime(s); };
  var WD = ['日', '月', '火', '水', '木', '金', '土'];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function md(str) { var p = str.split('-').map(Number); return p[1] + '月' + p[2] + '日'; }
  function relDay(str) {
    var n = St.daysBetween(St.today(), str);
    if (n === 0) return '今日'; if (n === 1) return '明日'; if (n === -1) return '昨日';
    return n > 0 ? n + '日後' : (-n) + '日前';
  }

  // ---------- ホーム ----------
  function renderHome() {
    var d = St.data, st = St.streak(), counts = St.countsByDate(), t = St.today();
    var total = d.attempts.length;
    var html = '<div class="topbar"><h1>ナンプレ ステップ</h1>' +
      '<button class="icon-btn" id="btn-settings" aria-label="設定"><svg><use href="#i-gear"/></svg></button></div>';

    html += '<div class="streak-hero" style="margin-bottom:12px">' +
      '<div class="stat"><div class="v num">' + st.current + '<small>日</small></div><div class="k">連続記録（最長 ' + st.best + '日）</div></div>' +
      '<div class="stat"><div class="v num">' + (counts[t] || 0) + '<small>問</small></div><div class="k">今日解いた数</div></div>' +
      '<div class="stat"><div class="v num">' + total + '<small>問</small></div><div class="k">累計</div></div></div>';

    // 直近7日
    var active = St.activeDates(), drills = St.drillByDate();
    html += '<div class="card"><h2>この1週間</h2><div class="week-dots">';
    for (var i = 6; i >= 0; i--) {
      var ds = St.addDays(t, -i), p = ds.split('-').map(Number), wd = new Date(p[0], p[1] - 1, p[2]).getDay();
      html += '<div>' + WD[wd] + '<span class="' + (active[ds] ? 'on' : '') + (i === 0 ? ' today' : '') + '">' + (counts[ds] || (active[ds] ? '✓' : '')) + '</span></div>';
    }
    html += '</div>' + (st.playedToday ? (drills[t] ? '<div class="muted" style="margin-top:10px">今日の一マス問題：' + drills[t].correct + ' / ' + drills[t].n + '問正解</div>' : '')
      : '<div class="muted" style="margin-top:10px">今日はまだ解いていません。ナンプレか一マス問題を1問でも解くと連続記録が伸びます。</div>') + '</div>';

    // 続きから
    if (d.current) {
      var c = d.current;
      html += '<div class="card"><h2>続きから</h2><div class="row"><div class="spacer"><b>' + T.LEVELS[c.level].name + '</b>' +
        (c.isReview ? ' <span class="chip accent">復習</span>' : '') +
        '<div class="muted">経過 ' + fmt(c.elapsed) + ' ・ 残り ' + c.values.filter(function (v) { return !v; }).length + 'マス</div></div>' +
        '<button class="btn primary" data-act="resume">続ける</button></div></div>';
    }

    // 今日の復習
    var due = St.dueReviews();
    html += '<div class="card"><h2>今日の復習 ' + (due.length ? '<span class="chip accent">' + due.length + '問</span>' : '') + '</h2>';
    if (due.length) {
      due.slice(0, 5).forEach(function (r) {
        html += '<div class="review-item"><span class="chip">' + T.LEVELS[r.puzzle.level].name + '</span>' +
          '<div class="spacer"><div style="font-size:14px">前回 <b class="num">' + fmt(r.last.timeSec) + '</b>（' + md(r.last.date) + '）</div>' +
          '<div class="muted">' + (r.count + 1) + '回目の挑戦</div></div>' +
          '<button class="btn primary" data-act="review" data-id="' + r.puzzle.id + '">解く</button></div>';
      });
      if (due.length > 5) html += '<div class="muted">ほか ' + (due.length - 5) + '問</div>';
    } else {
      var up = St.upcomingReviews();
      html += '<div class="muted">' + (up.length ? '今日の復習はありません。次の復習は ' + md(up[0]) + '（' + relDay(up[0]) + '）です。'
        : '解いた問題は、3日後・7日後・14日後…と間隔をあけて復習として再出題されます。前回のタイムと比べて成長を確かめましょう。') + '</div>';
    }
    html += '</div>';

    // レベル
    html += '<div class="card"><h2>一マス問題</h2><div class="row"><div class="spacer" style="font-size:14px">指定された1マスの数字を制限時間内に答えて、テクニックを練習します。</div>' +
      '<button class="btn" data-act="drill">練習する</button></div></div>';

    html += '<div class="card"><h2>レベル</h2>';
    var maxShow = Math.min(St.MAX_LEVEL, d.progress.unlocked + 1);
    for (var L = 1; L <= maxShow; L++) {
      var lv = T.LEVELS[L], locked = L > d.progress.unlocked, clears = d.progress.clears[L] || 0;
      var prog = '';
      if (!locked && L === d.progress.unlocked && L < St.MAX_LEVEL) {
        prog = '<div class="bar"><i style="width:' + Math.min(100, clears / St.CLEARS_TO_UNLOCK * 100) + '%"></i></div>' +
          '<div class="muted" style="margin-top:3px">次のレベル解放まで ' + clears + ' / ' + St.CLEARS_TO_UNLOCK + '</div>';
      } else if (!locked) {
        prog = '<div class="muted" style="margin-top:3px">クリア ' + clears + '問</div>';
      } else {
        prog = '<div class="muted" style="margin-top:3px">' + T.LEVELS[L - 1].name + 'の条件を達成すると解放</div>';
      }
      html += '<div class="level' + (locked ? ' locked' : '') + '"><div class="badge">' + (locked ? '<svg width="20" height="20"><use href="#i-lock"/></svg>' : L) + '</div>' +
        '<div class="info"><div class="title">' + lv.name + '</div><div class="desc">' + lv.desc + '</div>' + prog + '</div>' +
        '<button class="btn' + (L === d.progress.unlocked ? ' primary' : '') + '" data-act="new" data-level="' + L + '"' + (locked ? ' disabled' : '') + '>解く</button></div>';
    }
    html += '<div class="muted" style="margin-top:8px">ヒントなし・ミス' + St.GOOD_MAX_MISTAKES + '回以内で' + St.CLEARS_TO_UNLOCK + '問クリアすると、次のレベルが解放されます。' +
      (maxShow < St.MAX_LEVEL ? '（全' + St.MAX_LEVEL + 'レベル）' : '') + '</div></div>';

    var v = $('view-home');
    v.innerHTML = html;
    $('btn-settings').onclick = showSettings;
    v.onclick = function (e) {
      var b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      if (b.dataset.act === 'resume') NP.Game.resume();
      else if (b.dataset.act === 'review') NP.App.startReview(b.dataset.id);
      else if (b.dataset.act === 'new') NP.App.startNew(+b.dataset.level);
      else if (b.dataset.act === 'drill') NP.App.show('drill');
    };
  }

  // ---------- 結果 ----------
  function diffCell(prev, cur, isTime) {
    var d = cur - prev;
    if (d === 0) return '<td>±0</td>';
    var good = d < 0, txt = isTime ? fmt(Math.abs(d)) : Math.abs(d);
    return '<td class="' + (good ? 'up' : 'down') + '">' + (good ? '▲' : '▼') + ' ' + txt + '</td>';
  }

  function showResult(res, game) {
    var a = res.attempt, prev = res.previous, lv = T.LEVELS[a.level];
    var html = '<h2>' + (a.review ? '復習クリア！' : 'クリア！') + '</h2>' +
      '<div class="muted">' + lv.name + (res.history.length > 1 ? ' ・ ' + res.history.length + '回目の挑戦' : '') + '</div>' +
      '<div class="result-big num">' + fmt(a.timeSec) + '</div>' +
      '<div style="text-align:center" class="muted">ミス ' + a.mistakes + ' ・ ヒント ' + a.hints + (game.autoNotes ? ' ・ 自動メモ ' + game.autoNotes : '') + '</div>';

    if (prev) {
      html += '<table class="compare"><tr><th></th><th>前回 ' + md(prev.date) + '</th><th>今回</th><th>変化</th></tr>' +
        '<tr><td>タイム</td><td class="num">' + fmt(prev.timeSec) + '</td><td class="num"><b>' + fmt(a.timeSec) + '</b></td>' + diffCell(prev.timeSec, a.timeSec, true) + '</tr>' +
        '<tr><td>ミス</td><td>' + prev.mistakes + '</td><td><b>' + a.mistakes + '</b></td>' + diffCell(prev.mistakes, a.mistakes) + '</tr>' +
        '<tr><td>ヒント</td><td>' + prev.hints + '</td><td><b>' + a.hints + '</b></td>' + diffCell(prev.hints, a.hints) + '</tr></table>';
      var first = res.history[0];
      if (res.history.length > 2 && first.timeSec > 0) {
        var pct = Math.round((first.timeSec - a.timeSec) / first.timeSec * 100);
        html += '<div class="banner">初回（' + md(first.date) + '・' + fmt(first.timeSec) + '）から <b>' + (pct >= 0 ? pct + '% 短縮' : (-pct) + '% 増加') + '</b> しています。</div>';
      }
      if (a.timeSec < prev.timeSec) html += '<div class="banner"><b>前回より速く解けました！</b> 解き方が身についてきています。</div>';
    }

    if (res.unlockedLevel) {
      var nl = T.LEVELS[res.unlockedLevel];
      html += '<div class="banner"><b>「' + nl.name + '」が解放されました！</b><br>' +
        (nl.techs.length ? '新しく覚えるテクニック：' + nl.techs.map(function (k) { return T.TECHS[k].name; }).join('、')
          : nl.desc) +
        '<br><span class="muted">一マス問題で先に練習できます。詰まったらヒントで解説も見られます。</span></div>';
    } else if (!a.review && a.level === St.data.progress.unlocked && a.level < St.MAX_LEVEL) {
      var cl = St.data.progress.clears[a.level] || 0;
      html += '<div class="banner">' + (St.isGood(a) ? '解放条件を達成！' : 'ヒントなし・ミス' + St.GOOD_MAX_MISTAKES + '回以内でクリアすると解放条件にカウントされます。') +
        ' 次のレベルまで <b>' + cl + ' / ' + St.CLEARS_TO_UNLOCK + '</b></div>';
    }

    var r = res.review;
    html += '<div class="banner">この問題は <b>' + md(r.nextDue) + '（' + relDay(r.nextDue) + '）</b> に復習として再出題されます。' +
      (St.isGood(a) ? '' : '<br><span class="muted">ヒントやミスがあったので、間隔を伸ばさずにもう一度出題します。</span>') + '</div>';

    html += '<div class="actions"><button class="btn" data-m="home">ホームへ</button><button class="btn primary" data-m="next">次の問題</button></div>';
    NP.App.modal(html, function (act) {
      if (act === 'home') { NP.App.closeModal(); NP.App.show('home'); }
      if (act === 'next') { NP.App.closeModal(); NP.App.startNew(a.level); }
    }, true);
  }

  // ---------- 設定 ----------
  function showSettings() {
    var s = St.data.settings;
    function row(key, label) {
      return '<div class="toggle-row"><label for="s-' + key + '">' + label + '</label><input type="checkbox" class="switch" id="s-' + key + '" data-k="' + key + '"' + (s[key] ? ' checked' : '') + '></div>';
    }
    var html = '<h2>設定</h2>' +
      row('showMistakes', 'まちがいを赤で表示する') +
      row('autoClearNotes', '数字を入れたら、同じ行・列・ブロックのメモを自動で消す') +
      row('highlightSame', '選んだマスと同じ数字をハイライトする') +
      '<div class="toggle-row"><label>データをすべて消す</label><button class="btn" data-m="reset" style="color:var(--bad)">リセット</button></div>' +
      '<div class="muted" style="margin-top:6px">記録はこの端末のブラウザ内に保存されています。</div>' +
      '<div class="actions"><button class="btn primary" data-m="close">閉じる</button></div>';
    NP.App.modal(html, function (act) {
      if (act === 'close') { NP.App.closeModal(); renderHome(); }
      if (act === 'reset') {
        if (confirm('すべての記録・レベル・図鑑を消します。元に戻せません。よろしいですか？')) {
          localStorage.removeItem('numpre.v1'); location.reload();
        }
      }
    });
    $('modal').querySelectorAll('.switch').forEach(function (el) {
      el.onchange = function () { St.data.settings[el.dataset.k] = el.checked; St.save(); };
    });
  }

  // ---------- 成長 ----------
  var growthLevel = null;
  function renderGrowth() {
    var d = St.data;
    if (growthLevel == null) growthLevel = d.progress.unlocked;
    var reviews = d.attempts.filter(function (a) { return a.review; }).length;
    var byPuzzle = {};
    d.attempts.forEach(function (a) { (byPuzzle[a.puzzleId] = byPuzzle[a.puzzleId] || []).push(a); });
    var multi = Object.keys(byPuzzle).filter(function (k) { return byPuzzle[k].length >= 2; }).map(function (k) { return byPuzzle[k]; });
    var imps = multi.map(function (h) { var f = h[0].timeSec, l = h[h.length - 1].timeSec; return f ? (f - l) / f : 0; });
    var avgImp = imps.length ? Math.round(imps.reduce(function (x, y) { return x + y; }, 0) / imps.length * 100) : null;

    var html = '<div class="topbar"><h1>成長</h1></div>' +
      '<div class="streak-hero" style="margin-bottom:12px">' +
      '<div class="stat"><div class="v num">' + d.attempts.length + '<small>問</small></div><div class="k">累計クリア</div></div>' +
      '<div class="stat"><div class="v num">' + reviews + '<small>問</small></div><div class="k">復習クリア</div></div>' +
      '<div class="stat"><div class="v num">' + (avgImp == null ? '--' : avgImp + '<small>%</small>') + '</div><div class="k">復習での平均短縮</div></div></div>';

    html += '<div class="card"><h2>タイムの推移</h2><div class="seg seg-10" id="g-seg">';
    for (var L = 1; L <= St.MAX_LEVEL; L++) html += '<button data-l="' + L + '" class="' + (L === growthLevel ? 'active' : '') + '">' + T.LEVELS[L].short + '</button>';
    html += '</div><div class="chart">' + timeChart(d.attempts.filter(function (a) { return a.level === growthLevel; }).slice(-20)) + '</div></div>';

    // 一マス問題の正答率
    html += '<div class="card"><h2>一マス問題の正答率</h2>';
    var anyDrill = false;
    for (L = 1; L <= St.MAX_LEVEL; L++) {
      var ds = St.drillStats(L);
      if (!ds.n) continue;
      anyDrill = true;
      var rate = Math.round(ds.correct / ds.n * 100);
      html += '<div class="drill-stat"><span class="chip">' + T.LEVELS[L].name + '</span><div class="spacer"><div class="bar"><i style="width:' + rate + '%"></i></div></div>' +
        '<span class="num"><b>' + rate + '%</b></span><span class="muted num">' + ds.correct + '/' + ds.n + '</span></div>';
    }
    if (!anyDrill) html += '<div class="muted">一マス問題を解くと、レベルごとの正答率が表示されます。</div>';
    html += '</div>';

    html += '<div class="card"><h2>同じ問題での成長</h2>';
    if (!multi.length) html += '<div class="muted">復習で同じ問題を2回以上解くと、ここにタイムの変化が表示されます。</div>';
    multi.sort(function (a, b) { return b[b.length - 1].ts - a[a.length - 1].ts; }).slice(0, 15).forEach(function (h) {
      var f = h[0], l = h[h.length - 1], best = Math.min.apply(null, h.map(function (x) { return x.timeSec; }));
      var pct = f.timeSec ? Math.round((f.timeSec - l.timeSec) / f.timeSec * 100) : 0;
      html += '<div class="growth-item"><div class="top"><span class="chip">' + T.LEVELS[f.level].name + '</span>' +
        '<span class="num">' + fmt(f.timeSec) + ' → <b>' + fmt(l.timeSec) + '</b></span><span class="spacer"></span>' +
        '<span class="' + (pct > 0 ? 'up' : (pct < 0 ? 'down' : '')) + '">' + (pct > 0 ? '▲' + pct + '%' : (pct < 0 ? '▼' + (-pct) + '%' : '±0')) + '</span></div>' +
        '<div class="spark">' + h.map(function (x) { return '<span class="' + (x.timeSec === best ? 'best' : '') + '">' + md(x.date) + ' ' + fmt(x.timeSec) + '</span>'; }).join('') + '</div></div>';
    });
    html += '</div>';

    var up = St.upcomingReviews(), week = up.filter(function (x) { return St.daysBetween(St.today(), x) <= 7; });
    html += '<div class="card"><h2>復習の予定</h2><div class="muted">' +
      (up.length ? '今後7日間に ' + week.length + '問、全部で ' + up.length + '問の復習が予定されています。' : '予定されている復習はまだありません。') + '</div></div>';

    var v = $('view-growth');
    v.innerHTML = html;
    $('g-seg').onclick = function (e) { var b = e.target.closest('button'); if (b) { growthLevel = +b.dataset.l; renderGrowth(); } };
  }

  function timeChart(list) {
    if (!list.length) return '<div class="muted">このレベルの記録はまだありません。</div>';
    var W = 340, H = 180, pl = 36, pr = 10, pt = 12, pb = 26;
    var max = Math.max.apply(null, list.map(function (a) { return a.timeSec; }));
    var stepMin = max > 3600 ? 15 : (max > 1200 ? 5 : (max > 300 ? 2 : 1));
    var top = Math.ceil(max / 60 / stepMin) * stepMin || 1;
    var x = function (i) { return list.length === 1 ? (pl + W - pr) / 2 : pl + i * (W - pl - pr) / (list.length - 1); };
    var y = function (s) { return pt + (H - pt - pb) * (1 - s / 60 / top); };
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="タイムの推移">';
    for (var g = 0; g <= top; g += stepMin) {
      svg += '<line class="axis" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(g * 60) + '" y2="' + y(g * 60) + '"/>' +
        '<text class="lbl" x="' + (pl - 6) + '" y="' + (y(g * 60) + 3) + '" text-anchor="end">' + g + '分</text>';
    }
    svg += '<polyline class="ln" points="' + list.map(function (a, i) { return x(i) + ',' + y(a.timeSec); }).join(' ') + '"/>';
    list.forEach(function (a, i) {
      svg += '<circle cx="' + x(i) + '" cy="' + y(a.timeSec) + '" r="4.5" fill="' + (a.review ? 'var(--good)' : 'var(--accent)') + '" stroke="var(--surface)" stroke-width="1.5"><title>' + md(a.date) + ' ' + fmt(a.timeSec) + '</title></circle>';
    });
    svg += '<text class="lbl" x="' + pl + '" y="' + (H - 8) + '">' + md(list[0].date) + '</text>' +
      '<text class="lbl" x="' + (W - pr) + '" y="' + (H - 8) + '" text-anchor="end">' + md(list[list.length - 1].date) + '</text></svg>';
    return svg + '<div class="legend" style="margin-top:6px"><span><i style="background:var(--accent);border-radius:50%"></i>初めての問題</span><span><i style="background:var(--good);border-radius:50%"></i>復習</span></div>';
  }

  // ---------- カレンダー ----------
  var calY = null, calM = null, picked = null;
  function renderCalendar() {
    var now = St.now();
    if (calY == null) { calY = now.getFullYear(); calM = now.getMonth(); }
    var counts = St.countsByDate(), drills = St.drillByDate(), active = St.activeDates(), t = St.today(), st = St.streak();
    var first = new Date(calY, calM, 1), days = new Date(calY, calM + 1, 0).getDate();
    var monthPrefix = calY + '-' + (calM < 9 ? '0' : '') + (calM + 1) + '-';
    var monthCount = 0, monthDays = 0, monthDrill = 0;
    for (var i = 1; i <= days; i++) {
      var key = monthPrefix + (i < 10 ? '0' : '') + i;
      if (counts[key]) monthCount += counts[key];
      if (drills[key]) monthDrill += drills[key].n;
      if (active[key]) monthDays++;
    }

    var html = '<div class="topbar"><h1>カレンダー</h1></div>' +
      '<div class="streak-hero" style="margin-bottom:12px">' +
      '<div class="stat"><div class="v num">' + st.current + '<small>日</small></div><div class="k">連続記録</div></div>' +
      '<div class="stat"><div class="v num">' + monthDays + '<small>日</small></div><div class="k">今月の実施</div></div>' +
      '<div class="stat"><div class="v num">' + monthCount + '<small>問</small></div><div class="k">今月ナンプレ</div></div>' +
      '<div class="stat"><div class="v num">' + monthDrill + '<small>問</small></div><div class="k">今月一マス</div></div></div>';

    html += '<div class="card"><div class="cal-head"><button class="icon-btn" data-cal="-1" aria-label="前の月"><svg><use href="#i-left"/></svg></button>' +
      '<div class="m">' + calY + '年' + (calM + 1) + '月</div>' +
      '<button class="icon-btn" data-cal="1" aria-label="次の月"><svg><use href="#i-right"/></svg></button></div><div class="cal">';
    WD.forEach(function (w, i) { html += '<div class="dow' + (i === 0 ? ' sun' : (i === 6 ? ' sat' : '')) + '">' + w + '</div>'; });
    for (i = 0; i < first.getDay(); i++) html += '<div class="d empty"></div>';
    for (i = 1; i <= days; i++) {
      var ds = monthPrefix + (i < 10 ? '0' : '') + i, n = counts[ds] || 0;
      var h = n === 0 ? '' : (n === 1 ? ' h1' : (n === 2 ? ' h2' : (n <= 4 ? ' h3' : ' h4')));
      html += '<button class="d' + h + (ds === t ? ' today' : '') + (ds === picked ? ' picked' : '') + (ds > t ? ' future' : '') + '" data-day="' + ds + '">' + i +
        (n ? '<span class="cnt">' + n + '問</span>' : '') + (drills[ds] ? '<span class="drill-dot" title="一マス問題 ' + drills[ds].n + '問">◆' + drills[ds].n + '</span>' : '') + '</button>';
    }
    html += '</div><div class="heat-legend"><span style="margin-right:auto"><b class="drill-mark">◆</b> 一マス問題の数</span>ナンプレ 少<i style="background:var(--heat-0)"></i><i style="background:var(--heat-1)"></i><i style="background:var(--heat-2)"></i><i style="background:var(--heat-3)"></i><i style="background:var(--heat-4)"></i>多</div></div>';

    if (picked) {
      var list = St.data.attempts.filter(function (a) { return a.date === picked; });
      var dlist = St.data.drill.filter(function (r) { return r.date === picked; });
      html += '<div class="card"><h2>' + md(picked) + 'の記録</h2><div class="day-list">';
      if (!list.length && !dlist.length) html += '<div class="muted">この日の記録はありません。</div>';
      list.forEach(function (a) {
        html += '<div class="item"><span class="chip">' + T.LEVELS[a.level].name + '</span>' + (a.review ? '<span class="chip accent">復習</span>' : '') +
          '<span class="spacer"></span><span class="muted">ミス' + a.mistakes + '・ヒント' + a.hints + '</span><b class="num">' + fmt(a.timeSec) + '</b></div>';
      });
      // 一マス問題はレベルごとにまとめて表示
      var byLv = {};
      dlist.forEach(function (r) { var x = byLv[r.level] = byLv[r.level] || { n: 0, c: 0 }; x.n++; if (r.correct) x.c++; });
      Object.keys(byLv).forEach(function (L) {
        html += '<div class="item"><span class="chip accent">一マス</span><span class="chip">' + T.LEVELS[L].name + '</span><span class="spacer"></span>' +
          '<b class="num">' + byLv[L].c + ' / ' + byLv[L].n + '問正解</b></div>';
      });
      html += '</div></div>';
    }
    html += '<div class="card"><h2>これまで</h2><div class="muted">ナンプレ 累計 ' + St.data.attempts.length + '問 ・ 一マス問題 累計 ' + St.data.drill.length + '問<br>実施日 ' +
      Object.keys(active).length + '日 ・ 最長連続 ' + st.best + '日</div></div>';

    var v = $('view-calendar');
    v.innerHTML = html;
    v.onclick = function (e) {
      var b = e.target.closest('[data-cal]');
      if (b) { calM += +b.dataset.cal; if (calM < 0) { calM = 11; calY--; } if (calM > 11) { calM = 0; calY++; } renderCalendar(); return; }
      var dd = e.target.closest('[data-day]');
      if (dd) { picked = dd.dataset.day === picked ? null : dd.dataset.day; renderCalendar(); }
    };
  }

  // ---------- 図鑑 ----------
  function renderDex() {
    var dex = St.data.dex, found = T.ORDER.filter(function (k) { return dex[k]; }).length;
    var html = '<div class="topbar"><h1>テクニック図鑑</h1><span class="chip accent">' + found + ' / ' + T.ORDER.length + '</span></div>' +
      '<div class="muted" style="margin-bottom:12px">ヒントや一マス問題の解説で出会ったテクニックが、実際の盤面の例と一緒に登録されます。</div>';
    for (var L = 1; L <= St.MAX_LEVEL; L++) {
      var lv = T.LEVELS[L];
      if (!lv.techs.length) continue;
      html += '<div class="card"><h2>' + lv.name + 'で覚えるテクニック</h2>';
      lv.techs.forEach(function (k) {
        var t = T.TECHS[k], e = dex[k];
        html += '<details class="tech' + (e ? ' found' : '') + '" data-tech="' + k + '"><summary><span class="mark">' + (e ? '✓' : '?') + '</span>' +
          '<div class="spacer"><div class="nm">' + t.name + '</div><div class="sh">' + t.short + '</div></div></summary><div class="body">' +
          '<p>' + t.general + '</p>' +
          (e ? '<div class="muted">あなたが出会った例（' + md(e.seenAt) + '・' + e.count + '回）</div><div class="mini-wrap"></div><p>' + esc(e.example.text) + '</p>'
            : '<div class="muted">まだ出会っていません。' + lv.name + 'の一マス問題で練習するか、ナンプレで詰まったときにヒントの解説を見てみましょう。</div>') +
          '</div></details>';
      });
      html += '</div>';
    }
    var v = $('view-dex');
    v.innerHTML = html;
    v.querySelectorAll('details.tech').forEach(function (el) {
      el.addEventListener('toggle', function () {
        var w = el.querySelector('.mini-wrap');
        if (el.open && w && !w.firstChild) NP.Game.renderMini(w, St.data.dex[el.dataset.tech].example);
      });
    });
  }

  NP.Screens = { renderHome: renderHome, renderGrowth: renderGrowth, renderCalendar: renderCalendar, renderDex: renderDex, showResult: showResult };
})();
