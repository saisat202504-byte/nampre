/* 画面遷移・モーダル・問題の用意 */
var NP = (typeof NP !== 'undefined') ? NP : {};

(function () {
  'use strict';
  var St = NP.Store, T = NP.Tech;
  var $ = function (id) { return document.getElementById(id); };
  var VIEWS = ['home', 'play', 'drill', 'drillplay', 'growth', 'calendar', 'dex'];
  var modalHandler = null, modalLocked = false;

  function show(name) {
    VIEWS.forEach(function (v) { $('view-' + v).classList.toggle('active', v === name); });
    document.body.classList.toggle('playing', name === 'play');
    document.body.classList.toggle('drilling', name === 'drillplay');
    document.querySelectorAll('#tabbar button').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === name); });
    if (name === 'home') NP.Screens.renderHome();
    if (name === 'drill') NP.Drill.renderMenu();
    if (name === 'growth') NP.Screens.renderGrowth();
    if (name === 'calendar') NP.Screens.renderCalendar();
    if (name === 'dex') NP.Screens.renderDex();
    if (name !== 'play' && name !== 'drillplay') window.scrollTo(0, 0);
  }

  function modal(html, handler, locked) {
    $('modal').innerHTML = html;
    modalHandler = handler || null;
    modalLocked = !!locked;
    $('modal-bg').classList.add('open');
  }
  function closeModal() { $('modal-bg').classList.remove('open'); modalHandler = null; }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 12px);transform:translateX(-50%);z-index:60;' +
        'background:var(--ink);color:var(--bg);padding:10px 16px;border-radius:12px;font-size:14px;font-weight:600;max-width:90vw;' +
        'box-shadow:0 4px 16px rgba(0,0,0,.2);transition:opacity .3s;pointer-events:none';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.style.opacity = '0'; }, 2600);
  }

  // ---------- 問題を用意 ----------
  // 1回の試行は数ミリ秒。画面が固まらないよう少しずつ試す
  function generate(level, done) {
    var started = Date.now();
    (function chunk() {
      var t0 = Date.now();
      while (Date.now() - t0 < 40) {
        var p = NP.Generator.tryOnce(level);
        if (p) { done(p); return; }
      }
      if (Date.now() - started > 20000) { done(null); return; }
      setTimeout(chunk, 0);
    })();
  }

  function confirmDiscard(next) {
    if (!St.data.current) { next(); return; }
    modal('<h2>途中の問題があります</h2><p class="muted">新しく始めると、途中の問題（' + T.LEVELS[St.data.current.level].name + '・' +
      NP.Game.fmtTime(St.data.current.elapsed) + '）は破棄されます。</p>' +
      '<div class="actions"><button class="btn" data-m="resume">続きをする</button><button class="btn primary" data-m="go">新しく始める</button></div>',
      function (a) {
        closeModal();
        if (a === 'resume') NP.Game.resume();
        if (a === 'go') { St.data.current = null; St.save(); next(); }
      });
  }

  function startNew(level) {
    confirmDiscard(function () {
      modal('<h2>' + T.LEVELS[level].name + 'の問題を作成中…</h2><div class="spinner"></div>', null, true);
      setTimeout(function () {
        generate(level, function (p) {
          closeModal();
          if (!p) { toast('問題を作れませんでした。もう一度お試しください'); return; }
          NP.Game.newGame(St.addPuzzle(p), false);
        });
      }, 30);
    });
  }

  function startReview(id) {
    var p = St.data.puzzles[id];
    if (!p) return;
    confirmDiscard(function () { NP.Game.newGame(p, true); });
  }

  function init() {
    St.load();
    NP.Game.bind();
    NP.Drill.bind();
    document.querySelectorAll('#tabbar button').forEach(function (b) {
      b.onclick = function () { show(b.dataset.tab); };
    });
    $('modal').addEventListener('click', function (e) {
      var b = e.target.closest('[data-m]');
      if (b && modalHandler) modalHandler(b.dataset.m);
    });
    $('modal-bg').addEventListener('click', function (e) {
      if (e.target === $('modal-bg') && !modalLocked) closeModal();
    });
    show('home');
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }

  NP.App = { show: show, modal: modal, closeModal: closeModal, toast: toast, startNew: startNew, startReview: startReview };
  document.addEventListener('DOMContentLoaded', init);
})();
