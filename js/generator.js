/* 問題生成：完成盤を作り、解が1つのまま穴をあけ、テクニックで難易度を判定する */
var NP = (typeof NP !== 'undefined') ? NP : {};

(function () {
  'use strict';
  var S = NP.Solver;

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function fullGrid() {
    var g = new Array(81).fill(0);
    function ok(c, d) {
      for (var i = 0; i < S.PEERS[c].length; i++) if (g[S.PEERS[c][i]] === d) return false;
      return true;
    }
    function rec(c) {
      if (c === 81) return true;
      var ds = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      for (var i = 0; i < 9; i++) {
        if (ok(c, ds[i])) { g[c] = ds[i]; if (rec(c + 1)) return true; }
      }
      g[c] = 0;
      return false;
    }
    rec(0);
    return g;
  }

  // 点対称に穴をあける（見た目がきれい）
  function dig(solution) {
    var g = solution.slice();
    var order = shuffle(Array.from({ length: 41 }, function (_, i) { return i; }));
    for (var i = 0; i < order.length; i++) {
      var a = order[i], b = 80 - a;
      var va = g[a], vb = g[b];
      g[a] = 0; g[b] = 0;
      if (S.countSolutions(g, 2).count !== 1) { g[a] = va; g[b] = vb; }
    }
    return g;
  }

  function addGivens(puzzle, solution, target) {
    var g = puzzle.slice();
    var empties = shuffle(g.map(function (v, i) { return v ? -1 : i; }).filter(function (i) { return i >= 0 && i <= 40; }));
    var count = g.filter(Boolean).length;
    for (var i = 0; i < empties.length && count < target; i++) {
      var a = empties[i], b = 80 - a;
      g[a] = solution[a]; count++;
      if (a !== b && !g[b]) { g[b] = solution[b]; count++; }
    }
    return g;
  }

  // Level.1〜10 → 必要なテクニックの段階（tier）と、ヒント数（Level.1〜4 はヒントを足して易しくする）
  var LEVEL_TIER = [0, 1, 1, 1, 1, 1, 2, 3, 4, 5, 6];
  var LEVEL_GIVENS = [0, 45, 40, 36, 32, 0, 0, 0, 0, 0, 0];

  // 1回の試行。条件に合えば問題、合わなければ null
  function tryOnce(level) {
    var sol = fullGrid();
    var puz = dig(sol);
    var rating = S.rate(puz);
    if (!rating.solved) return null;
    if (rating.maxLevel !== LEVEL_TIER[level]) return null;
    if (LEVEL_GIVENS[level]) puz = addGivens(puz, sol, LEVEL_GIVENS[level]);
    return {
      level: level,
      givens: puz.join(''),
      solution: sol.join(''),
      used: Object.keys(S.rate(puz).used)
    };
  }

  // ---------- 一マス問題 ----------
  // Level.1〜5（シングル）: どのシングルで決まるマスを出すか と、盤面の埋まり具合
  var DRILL_SINGLE = [null,
    { kinds: ['box'], filled: [46, 62] },
    { kinds: ['box'], filled: [36, 50] },
    { kinds: ['line'], filled: [32, 56] },
    { kinds: ['naked'], filled: [32, 58] },
    { kinds: ['naked', 'line'], filled: [24, 42] }];

  function solvePath(puz, tier) {
    // 解き進めた途中の盤面（数字が1つ増えるごと）と、tier のテクニックが使われた盤面の番号を返す
    var v = puz.slice(), cands = S.computeCandidates(v), states = [v.slice()], hits = [];
    for (var guard = 0; guard < 400; guard++) {
      if (v.indexOf(0) < 0) break;
      var st = S.findStep(v, cands);
      if (!st) break;
      if (S.TECH_LEVEL[st.tech] === tier && hits.indexOf(states.length - 1) < 0) hits.push(states.length - 1);
      S.applyStep(v, cands, st);
      if (st.place) states.push(v.slice());
    }
    return { states: states, hits: hits };
  }

  // 解説に必要な手順だけを残す（後ろから、関係するマスの候補を消した手順だけを拾う）
  function patternCells(st) {
    if (st.tech === 'nakedPair' || st.tech === 'nakedTriple') return st.focus;
    if (st.tech === 'xyWing') return st.focus.concat(st.support);
    return st.unit;
  }
  function pruneChain(v, chain, tierStep, target) {
    var all = chain.concat([tierStep]);
    // 最後の手順のあと、target がどのシングルで決まるかで必要なマスが決まる
    var cands = S.computeCandidates(v);
    all.forEach(function (s) { s.elims.forEach(function (e) { cands[e.cell] &= ~S.bit(e.digit); }); });
    var fin = S.targetSingle(v, cands, target, null);
    if (!fin) return null;
    var need = {};
    (fin.tech === 'nakedSingle' ? [target] : fin.unit).forEach(function (c) { need[c] = 1; });
    var keep = [];
    for (var i = all.length - 1; i >= 0; i--) {
      var s = all[i];
      var hit = i === all.length - 1 || s.elims.some(function (e) { return need[e.cell]; });
      if (!hit) continue;
      keep.unshift(s);
      patternCells(s).forEach(function (c) { need[c] = 1; });
    }
    // 残した手順だけで最初から並べ直し、候補の記録を作り直す
    cands = S.computeCandidates(v);
    var pages = keep.map(function (s) {
      var copy = Object.assign({}, s);
      copy.elims = s.elims.filter(function (e) { return cands[e.cell] & S.bit(e.digit); });
      snapStep(copy, v, cands);
      copy.elims.forEach(function (e) { cands[e.cell] &= ~S.bit(e.digit); });
      return copy;
    });
    var f2 = S.targetSingle(v, cands, target, null);
    if (!f2) return null;
    return pages.concat([snapStep(f2, v, cands)]);
  }
  function filledCount(v) { var n = 0; for (var i = 0; i < 81; i++) if (v[i]) n++; return n; }

  function decidableSet(v, cands) {
    var set = {};
    for (var c = 0; c < 81; c++) if (!v[c] && S.targetSingle(v, cands, c, null)) set[c] = 1;
    return set;
  }

  function snapStep(step, v, cands) {
    step.candsSnapshot = cands.slice();
    step.valuesSnapshot = v.slice();
    return step;
  }

  function drillSingle(level, sol, states) {
    var cfg = DRILL_SINGLE[level];
    var pool = shuffle(states.filter(function (v) { var f = filledCount(v); return f >= cfg.filled[0] && f <= cfg.filled[1]; }));
    for (var i = 0; i < pool.length && i < 8; i++) {
      var v = pool[i], cands = S.computeCandidates(v);
      var kind = cfg.kinds[Math.floor(Math.random() * cfg.kinds.length)];
      var cells = shuffle(v.map(function (x, c) { return x ? -1 : c; }).filter(function (c) { return c >= 0; }));
      for (var j = 0; j < cells.length; j++) {
        var c = cells[j], step = S.targetSingle(v, cands, c, kind);
        if (!step) continue;
        // 狙ったテクニックでしか決まらないマスにする
        if (kind === 'line' && S.targetSingle(v, cands, c, 'box')) continue;
        if (kind === 'naked' && (S.targetSingle(v, cands, c, 'box') || S.targetSingle(v, cands, c, 'line'))) continue;
        return { values: v, target: c, answer: sol[c], pages: [snapStep(step, v, cands)], tech: step.tech, showCands: false };
      }
    }
    return null;
  }

  function drillTech(tier, sol, path) {
    var best = null, idxs = [];
    // テクニックが使われた盤面と、その少し前の盤面だけを調べる（高速化）
    path.hits.slice(0, 3).forEach(function (h) { for (var k = h; k >= Math.max(0, h - 2); k--) if (idxs.indexOf(k) < 0) idxs.push(k); });
    for (var ii = 0; ii < idxs.length; ii++) {
      var v = path.states[idxs[ii]], cands = S.computeCandidates(v), chain = [];
      for (var guard = 0; guard < 15; guard++) {
        var st = S.findElimStep(v, cands);
        if (!st) break;
        var t = S.TECH_LEVEL[st.tech];
        if (t > tier) break;
        if (t === tier) {
          var before = decidableSet(v, cands);
          var after = cands.slice();
          st.elims.forEach(function (e) { after[e.cell] &= ~S.bit(e.digit); });
          var targets = Object.keys(decidableSet(v, after)).map(Number).filter(function (c) { return !before[c]; });
          for (var ti = 0; ti < targets.length; ti++) {
            var pages = pruneChain(v, chain, st, targets[ti]);
            if (!pages) continue;
            var q = { values: v, target: targets[ti], answer: sol[targets[ti]], pages: pages, tech: st.tech, showCands: true };
            if (!best || q.pages.length < best.pages.length) best = q;
            if (pages.length <= 2) return best;
          }
        }
        chain.push(st);
        S.applyStep(v.slice(), cands, st);
      }
    }
    return best;
  }

  // 1回の試行で一マス問題を作る。作れなければ null
  function tryDrill(level) {
    var tier = LEVEL_TIER[level];
    var sol = fullGrid(), puz = dig(sol), r = S.rate(puz);
    if (!r.solved) return null;
    if (tier > 1 && !Object.keys(r.used).some(function (k) { return S.TECH_LEVEL[k] === tier; })) return null;
    var path = solvePath(puz, tier);
    var q = tier === 1 ? drillSingle(level, sol, path.states) : drillTech(tier, sol, path);
    if (!q) return null;
    q.level = level;
    q.values = q.values.join('');
    return q;
  }

  NP.Generator = { tryOnce: tryOnce, tryDrill: tryDrill, fullGrid: fullGrid, shuffle: shuffle, LEVEL_TIER: LEVEL_TIER };
})();
