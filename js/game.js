/* プレイ画面：盤面操作・メモ・取り消し・タイマー・ヒント */
var NP = (typeof NP !== 'undefined') ? NP : {};

(function () {
  'use strict';
  var S = NP.Solver, St = NP.Store, T = NP.Tech;
  var $ = function (id) { return document.getElementById(id); };

  var G = null;            // 進行中のゲーム（Store.data.current と同じオブジェクト）
  var sel = -1, noteMode = false, paused = false, timerId = null, saveCounter = 0;
  var hint = null;         // { stage, chain, final, page, cells }
  var cellEls = [];

  // ---------- 盤面DOM ----------
  function buildBoard(el) {
    el.innerHTML = '';
    var list = [];
    for (var c = 0; c < 81; c++) {
      var d = document.createElement('div');
      var r = S.rowOf(c), k = S.colOf(c);
      d.className = 'cell' + (k === 2 || k === 5 ? ' br' : '') + (r === 2 || r === 5 ? ' bb' : '') + (k === 8 ? ' c8' : '') + (r === 8 ? ' r8' : '');
      d.dataset.c = c;
      el.appendChild(d);
      list.push(d);
    }
    return list;
  }

  // o: { value, given, wrong, notes(mask), hl:[digits], el:[digits], sameDigit, cls:[...] }
  function paintCell(div, o, baseCls) {
    var cls = baseCls;
    if (o.given) cls += ' given';
    if (o.wrong) cls += ' wrong';
    if (o.cls && o.cls.length) cls += ' ' + o.cls.join(' ');
    if (div.className !== cls) div.className = cls;
    var html;
    if (o.value) html = String(o.value);
    else if (o.notes) {
      html = '<div class="notes">';
      for (var d = 1; d <= 9; d++) {
        if (o.notes & S.bit(d)) {
          var nc = '';
          if (o.el && o.el.indexOf(d) >= 0) nc = 'el';
          else if (o.hl && o.hl.indexOf(d) >= 0) nc = 'hl';
          else if (o.sameDigit === d) nc = 'same-note';
          html += '<span class="' + nc + '">' + d + '</span>';
        } else html += '<span></span>';
      }
      html += '</div>';
    } else html = '';
    if (div._html !== html) { div.innerHTML = html; div._html = html; }
  }
  function baseClassOf(c) {
    var r = S.rowOf(c), k = S.colOf(c);
    return 'cell' + (k === 2 || k === 5 ? ' br' : '') + (r === 2 || r === 5 ? ' bb' : '') + (k === 8 ? ' c8' : '') + (r === 8 ? ' r8' : '');
  }

  // ステップのハイライト情報（ヒント解説・図鑑で共通）
  function stepDecor(step) {
    var m = {};
    function add(c, k) { (m[c] = m[c] || {})[k] = true; }
    (step.unit || []).forEach(function (c) { add(c, 'unit'); });
    (step.support || []).forEach(function (c) { add(c, 'support'); });
    (step.focus || []).forEach(function (c) { add(c, 'focus'); });
    var elimMap = {};
    (step.elims || []).forEach(function (e) { (elimMap[e.cell] = elimMap[e.cell] || []).push(e.digit); });
    return { m: m, elimMap: elimMap };
  }
  function decorClasses(dec, c) {
    var x = dec.m[c], cls = [];
    if (!x) return cls;
    if (x.focus) cls.push('hl-focus');
    else if (x.support) cls.push('hl-support');
    else if (x.unit) cls.push('hl-unit');
    return cls;
  }
  function isSingle(step) { return step.tech === 'hiddenSingle' || step.tech === 'nakedSingle'; }

  // 図鑑用のミニ盤面
  function renderMini(container, ex) {
    container.innerHTML = '';
    var b = document.createElement('div');
    b.className = 'board mini';
    container.appendChild(b);
    var els = buildBoard(b);
    var step = { focus: ex.focus, support: ex.support, unit: ex.unit, elims: ex.elims, tech: ex.tech };
    var dec = stepDecor(step), single = isSingle(step);
    for (var c = 0; c < 81; c++) {
      var v = +ex.v[c];
      var showC = !v && !single && (dec.m[c] || dec.elimMap[c]);
      paintCell(els[c], {
        value: v, given: !!v,
        notes: showC ? ex.cands[c] : 0,
        hl: dec.m[c] && dec.m[c].focus ? ex.digits : null,
        el: dec.elimMap[c] || null,
        cls: decorClasses(dec, c)
      }, baseClassOf(c));
      if (ex.place && ex.place.cell === c) { els[c].innerHTML = '<span style="opacity:.55">' + ex.place.digit + '</span>'; els[c]._html = null; }
    }
  }

  // ---------- ゲーム開始・再開 ----------
  function newGame(puzzle, isReview) {
    G = {
      puzzleId: puzzle.id, level: puzzle.level, givens: puzzle.givens, solution: puzzle.solution,
      values: puzzle.givens.split('').map(Number), notes: new Array(81).fill(0),
      elapsed: 0, mistakes: 0, hints: 0, autoNotes: 0, isReview: !!isReview, history: [], startedAt: St.today()
    };
    St.data.current = G;
    St.save();
    enter();
  }
  function resume() {
    G = St.data.current;
    if (!G) return;
    enter();
  }
  function enter() {
    sel = -1; noteMode = false; hint = null; paused = false;
    if (!cellEls.length) cellEls = buildBoard($('board'));
    NP.App.show('play');
    $('board-wrap').classList.remove('paused');
    render();
    startTimer();
  }
  function exit() {
    stopTimer();
    if (G) St.save();
    G = null; hint = null;
    NP.App.show('home');
  }

  // ---------- 描画 ----------
  function isGiven(c) { return G.givens[c] !== '0'; }
  function isWrong(c) { return G.values[c] && G.values[c] !== +G.solution[c]; }

  function currentStep() {
    if (!hint) return null;
    if (hint.stage === 'explain') return hint.pages[hint.page];
    return null;
  }

  function render() {
    if (!G) return;
    var lv = T.LEVELS[G.level];
    $('play-title').innerHTML = lv.name + (G.isReview ? ' <span class="chip accent">復習</span>' : '');
    var showMis = St.data.settings.showMistakes;
    $('play-status').innerHTML =
      (showMis ? '<span class="' + (G.mistakes > St.GOOD_MAX_MISTAKES ? 'bad' : '') + '">ミス <b class="num">' + G.mistakes + '</b></span>' : '') +
      '<span>ヒント <b class="num">' + G.hints + '</b></span>' +
      (G.autoNotes ? '<span>自動メモ <b class="num">' + G.autoNotes + '</b></span>' : '') +
      '<span class="spacer"></span>' +
      (G.isReview ? '<span>前回 <b class="num">' + fmtTime(lastTimeFor(G.puzzleId)) + '</b></span>' : '');
    updateTimer();

    var step = currentStep(), dec = step ? stepDecor(step) : null;
    var selVal = sel >= 0 ? G.values[sel] : 0;
    var hlSame = St.data.settings.highlightSame;
    for (var c = 0; c < 81; c++) {
      var cls = [], o = { value: G.values[c], given: isGiven(c), wrong: showMis && isWrong(c), notes: G.notes[c] };
      if (hint) {
        if (hint.stage === 'focus' || hint.stage === 'fallback') { if (c === hint.cell) cls.push('hl-focus'); }
        else if (hint.stage === 'wrong') { if (hint.cells.indexOf(c) >= 0) cls.push('hl-focus'); }
        else if (step) {
          cls = decorClasses(dec, c);
          if (!G.values[c] && !isSingle(step) && (dec.m[c] || dec.elimMap[c])) {
            o.notes = step.candsSnapshot[c];
            o.hl = dec.m[c] && dec.m[c].focus ? step.digits : null;
            o.el = dec.elimMap[c] || null;
          }
        }
      } else if (sel >= 0) {
        if (c === sel) cls.push('sel');
        else if (hlSame && selVal && G.values[c] === selVal) cls.push('same');
        else if (S.rowOf(c) === S.rowOf(sel) || S.colOf(c) === S.colOf(sel) || S.boxOf(c) === S.boxOf(sel)) cls.push('peer');
        if (hlSame && selVal) o.sameDigit = selVal;
      }
      o.cls = cls;
      paintCell(cellEls[c], o, baseClassOf(c));
    }
    renderPad();
    renderTools();
    renderHint();
  }

  function renderPad() {
    var counts = new Array(10).fill(0);
    G.values.forEach(function (v) { if (v) counts[v]++; });
    var html = '';
    for (var d = 1; d <= 9; d++) {
      html += '<button data-d="' + d + '" class="' + (counts[d] >= 9 ? 'done' : '') + '">' + d +
        (noteMode ? '' : '<small>' + (9 - counts[d] > 0 ? 9 - counts[d] : '') + '</small>') + '</button>';
    }
    var pad = $('numpad');
    pad.className = 'numpad' + (noteMode ? ' note-mode' : '');
    if (pad._html !== html) { pad.innerHTML = html; pad._html = html; }
  }
  function renderTools() {
    var t = $('t-note');
    t.classList.toggle('on', noteMode);
    t.classList.toggle('off-pill', !noteMode);
    t.querySelector('.pill').textContent = noteMode ? 'ON' : 'OFF';
    $('t-undo').disabled = !G.history.length;
  }

  function fmtTime(sec) {
    if (sec == null) return '--';
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function lastTimeFor(pid) {
    var a = St.data.attempts.filter(function (x) { return x.puzzleId === pid; });
    return a.length ? a[a.length - 1].timeSec : null;
  }
  function updateTimer() { if (G) $('timer').textContent = fmtTime(G.elapsed); }

  // ---------- タイマー ----------
  function startTimer() {
    stopTimer();
    timerId = setInterval(function () {
      if (!G || paused || document.hidden) return;
      G.elapsed++;
      updateTimer();
      if (++saveCounter % 5 === 0) St.save();
    }, 1000);
  }
  function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }
  function setPaused(p) {
    if (!G) return;
    paused = p;
    $('board-wrap').classList.toggle('paused', p);
    $('btn-pause').innerHTML = '<svg><use href="' + (p ? '#i-play' : '#i-pause') + '"/></svg>';
    if (p) { hint = null; renderHint(); St.save(); }
  }

  // ---------- 入力 ----------
  function snap(c) { return { c: c, v: G.values[c], n: G.notes[c] }; }
  function commit(changes) {
    if (changes.length) G.history.push(changes);
    if (G.history.length > 300) G.history.shift();
    St.save();
  }

  function placeDigit(c, d, fromHint) {
    var changes = [snap(c)];
    G.values[c] = d; G.notes[c] = 0;
    var correct = d === +G.solution[c];
    if (!correct && !fromHint && St.data.settings.showMistakes) {
      G.mistakes++;
      if (navigator.vibrate) navigator.vibrate(60);
    }
    if (correct && St.data.settings.autoClearNotes) {
      S.PEERS[c].forEach(function (p) {
        if (G.notes[p] & S.bit(d)) { changes.push(snap(p)); G.notes[p] &= ~S.bit(d); }
      });
    }
    commit(changes);
    flash(c);
  }
  function flash(c) {
    var el = cellEls[c];
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    setTimeout(function () { el.classList.remove('flash'); }, 650);
  }

  function inputDigit(d) {
    if (!G || paused) return;
    if (hint) { hint = null; }
    if (sel < 0 || isGiven(sel)) { render(); return; }
    if (noteMode) {
      if (G.values[sel]) { render(); return; }
      commit([snap(sel)]);
      G.notes[sel] ^= S.bit(d);
    } else if (G.values[sel] === d) {
      commit([snap(sel)]);
      G.values[sel] = 0;
    } else {
      placeDigit(sel, d, false);
    }
    render();
    checkDone();
  }
  function erase() {
    if (!G || paused || sel < 0 || isGiven(sel)) return;
    if (!G.values[sel] && !G.notes[sel]) return;
    commit([snap(sel)]);
    G.values[sel] = 0; G.notes[sel] = 0;
    hint = null;
    render();
  }
  function undo() {
    if (!G || paused || !G.history.length) return;
    var ch = G.history.pop();
    for (var i = ch.length - 1; i >= 0; i--) { G.values[ch[i].c] = ch[i].v; G.notes[ch[i].c] = ch[i].n; }
    sel = ch[0].c;
    hint = null;
    St.save();
    render();
  }
  function autoNotes() {
    // 選択中のマスだけ、入る可能性のある数字をメモする
    if (!G || paused) return;
    if (sel < 0) { NP.App.toast('メモを表示したいマスを選んでください'); return; }
    if (G.values[sel]) { NP.App.toast('数字が入っているマスにはメモできません'); return; }
    var vals = G.values.map(function (v, c) { return isWrong(c) ? 0 : v; });
    var cands = S.computeCandidates(vals);
    if (G.notes[sel] !== cands[sel]) {
      commit([snap(sel)]);
      G.notes[sel] = cands[sel];
      G.autoNotes++;
    }
    hint = null;
    render();
  }
  function selectCell(c) {
    if (!G || paused) return;
    if (hint && hint.stage !== 'explain') hint = null;
    if (hint && hint.stage === 'explain') return; // 解説中は盤面を固定
    sel = c;
    render();
  }

  function checkDone() {
    for (var c = 0; c < 81; c++) if (G.values[c] !== +G.solution[c]) return;
    stopTimer();
    var game = G;
    sel = -1;
    render();
    setTimeout(function () {
      var res = St.recordClear(game);
      G = null;
      NP.Screens.showResult(res, game);
    }, 450);
  }

  // ---------- ヒント ----------
  function openHint() {
    if (!G || paused) return;
    if (hint) { renderHint(); return; }
    var wrong = [];
    for (var c = 0; c < 81; c++) if (isWrong(c)) wrong.push(c);
    G.hints++;
    if (wrong.length) {
      hint = { stage: 'wrong', cells: wrong };
    } else {
      var h = S.hintChain(G.values);
      if (!h.final) {
        var empty = G.values.indexOf(0);
        hint = { stage: 'fallback', cell: empty };
      } else {
        hint = { stage: 'focus', chain: h.chain, final: h.final, cell: h.final.place.cell, pages: h.chain.concat([h.final]), page: 0 };
      }
    }
    sel = -1;
    St.save();
    render();
  }
  function closeHint() { hint = null; render(); }

  function hintAnswer() {
    if (!hint) return;
    if (hint.stage === 'fallback') {
      placeDigit(hint.cell, +G.solution[hint.cell], true);
      sel = hint.cell;
    } else {
      // 解説で消した候補をメモにも反映
      var changes = [];
      hint.chain.forEach(function (s) {
        s.elims.forEach(function (e) {
          if (G.notes[e.cell] & S.bit(e.digit)) { changes.push(snap(e.cell)); G.notes[e.cell] &= ~S.bit(e.digit); }
        });
      });
      if (changes.length) commit(changes);
      var p = hint.final.place;
      placeDigit(p.cell, p.digit, true);
      sel = p.cell;
    }
    hint = null;
    render();
    checkDone();
  }
  function hintEraseWrong() {
    var changes = hint.cells.map(snap);
    hint.cells.forEach(function (c) { G.values[c] = 0; });
    commit(changes);
    hint = null;
    render();
  }

  function legendHtml(step) {
    var items = [];
    if (step.focus && step.focus.length) items.push('<span><i style="background:var(--hl-focus)"></i>注目するマス</span>');
    if (step.support && step.support.length) items.push('<span><i style="background:var(--hl-support)"></i>' + (step.tech === 'xyWing' ? '翼のマス' : '理由になる数字') + '</span>');
    if (step.unit && step.unit.length) items.push('<span><i style="background:var(--hl-unit)"></i>対象の範囲</span>');
    if (step.elims && step.elims.length) items.push('<span><i style="background:var(--bad)"></i>消せる候補</span>');
    return '<div class="legend">' + items.join('') + '</div>';
  }

  function renderHint() {
    var panel = $('hint-panel');
    if (!hint || !G) { panel.classList.remove('open'); return; }
    panel.classList.add('open');
    var title = '', body = '', foot = '', dots = '';
    if (hint.stage === 'wrong') {
      title = 'まちがいがあります';
      body = '<p>黄色のマス（' + hint.cells.map(S.cellName).join('、') + '）の数字が正解と違います。まずはここを直しましょう。</p>';
      foot = '<button class="btn" data-h="close">自分で直す</button><button class="btn primary" data-h="erase">消す</button>';
    } else if (hint.stage === 'fallback') {
      title = 'ヒント';
      body = '<p>黄色のマスは、このアプリのテクニックでは説明が難しい高度な推論が必要です。答えを入れて先に進みましょう。</p>';
      foot = '<button class="btn" data-h="close">閉じる</button><button class="btn primary" data-h="answer">答えを入れる</button>';
    } else if (hint.stage === 'focus') {
      title = 'ヒント 1/3';
      var pre = hint.chain.length
        ? '<p class="muted">このマスを決めるには、先に候補を絞り込む手順が ' + hint.chain.length + ' つあります。</p>' : '';
      body = '<p>黄色のマス（' + S.cellName(hint.cell) + '）に注目してみましょう。ここに入る数字を決められます。</p>' + pre;
      foot = '<button class="btn" data-h="close">自分で考える</button><button class="btn primary" data-h="explain">解説を見る</button>';
    } else if (hint.stage === 'explain') {
      var step = hint.pages[hint.page], ex = T.explainStep(step), n = hint.pages.length;
      title = 'ヒント 2/3 ・ ' + ex.name;
      if (n > 1) {
        for (var i = 0; i < n; i++) dots += '<i class="' + (i === hint.page ? 'on' : '') + '"></i>';
        body += '<div class="muted">手順 ' + (hint.page + 1) + ' / ' + n + (step.place ? '（数字が決まる）' : '（候補を絞る）') + '</div>';
      }
      body += legendHtml(step) + '<p>' + ex.specific + '</p>' +
        '<details class="general"><summary>「' + ex.name + '」とは？</summary><p>' + ex.general + '</p></details>';
      foot = (hint.page > 0 ? '<button class="btn" data-h="prev">前へ</button>' : '<button class="btn" data-h="close">閉じる</button>') +
        (hint.page < n - 1 ? '<button class="btn primary" data-h="next">次へ</button>' : '<button class="btn primary" data-h="answer">答えを入れる（3/3）</button>');
      recordDexFor(step, ex);
    }
    $('hp-title').textContent = title;
    $('hp-dots').innerHTML = dots;
    $('hp-body').innerHTML = body;
    $('hp-body').scrollTop = 0;
    $('hp-foot').innerHTML = foot;
  }

  var dexSeenThisHint = {};
  function recordDexFor(step, ex) {
    var key = step.tech + ':' + hint.page + ':' + (hint.final ? hint.final.place.cell : '');
    if (dexSeenThisHint[key]) return;
    dexSeenThisHint[key] = 1;
    var first = St.recordDex(step.tech, {
      tech: step.tech, v: step.valuesSnapshot.join(''), cands: step.candsSnapshot,
      focus: step.focus, support: step.support, unit: step.unit, elims: step.elims, digits: step.digits,
      place: step.place, text: ex.specific
    });
    if (first) NP.App.toast('テクニック図鑑に「' + ex.name + '」が登録されました');
  }

  function onHintAction(a) {
    if (!hint) return;
    if (a === 'close') closeHint();
    else if (a === 'erase') hintEraseWrong();
    else if (a === 'answer') hintAnswer();
    else if (a === 'explain') { hint.stage = 'explain'; hint.page = 0; render(); }
    else if (a === 'next') { hint.page++; render(); }
    else if (a === 'prev') { hint.page--; render(); }
  }

  // ---------- イベント ----------
  function bind() {
    $('board').addEventListener('pointerdown', function (e) {
      var t = e.target.closest('.cell');
      if (t) selectCell(+t.dataset.c);
    });
    $('numpad').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b) inputDigit(+b.dataset.d);
    });
    $('t-undo').onclick = undo;
    $('t-erase').onclick = erase;
    $('t-note').onclick = function () { noteMode = !noteMode; render(); };
    $('t-auto').onclick = autoNotes;
    $('t-hint').onclick = openHint;
    $('hp-close').onclick = closeHint;
    $('hp-foot').addEventListener('click', function (e) {
      var b = e.target.closest('[data-h]');
      if (b) onHintAction(b.dataset.h);
    });
    $('btn-pause').onclick = function () { setPaused(!paused); };
    $('btn-resume').onclick = function () { setPaused(false); };
    $('btn-exit').onclick = exit;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G) setPaused(true);
    });
    document.addEventListener('keydown', function (e) {
      if (!G || !document.body.classList.contains('playing')) return;
      if (e.key >= '1' && e.key <= '9') { inputDigit(+e.key); e.preventDefault(); }
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') erase();
      else if (e.key === 'n' || e.key === 'm') { noteMode = !noteMode; render(); }
      else if ((e.ctrlKey || e.metaKey) && e.key === 'z') undo();
      else if (e.key === 'Escape') { if (hint) closeHint(); }
      else if (e.key.indexOf('Arrow') === 0) {
        if (sel < 0) sel = 40;
        else {
          var r = S.rowOf(sel), k = S.colOf(sel);
          if (e.key === 'ArrowUp') r = (r + 8) % 9;
          if (e.key === 'ArrowDown') r = (r + 1) % 9;
          if (e.key === 'ArrowLeft') k = (k + 8) % 9;
          if (e.key === 'ArrowRight') k = (k + 1) % 9;
          sel = r * 9 + k;
        }
        hint = null;
        render();
        e.preventDefault();
      }
    });
  }

  NP.Game = {
    bind: bind, newGame: newGame, resume: resume, exit: exit, render: render,
    renderMini: renderMini, fmtTime: fmtTime, isPlaying: function () { return !!G; },
    // 一マス問題で盤面描画を共有する
    buildBoard: buildBoard, paintCell: paintCell, baseClassOf: baseClassOf,
    stepDecor: stepDecor, decorClasses: decorClasses, isSingle: isSingle, legendHtml: legendHtml
  };
})();
