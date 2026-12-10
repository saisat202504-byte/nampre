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

  // 1回の試行。条件に合えば問題、合わなければ null
  function tryOnce(level) {
    var sol = fullGrid();
    var puz = dig(sol);
    var rating = S.rate(puz);
    if (!rating.solved) return null;
    var want = level <= 2 ? 1 : level;
    if (rating.maxLevel !== want) return null;
    if (level === 1) puz = addGivens(puz, sol, 38);
    else if (level === 2) puz = addGivens(puz, sol, 30);
    return {
      level: level,
      givens: puz.join(''),
      solution: sol.join(''),
      used: Object.keys(S.rate(puz).used)
    };
  }

  NP.Generator = { tryOnce: tryOnce, fullGrid: fullGrid };
})();
