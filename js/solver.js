/* 解法エンジン：一意性チェック（バックトラック）と、人間のテクニックによる解法（難易度判定・ヒント） */
var NP = (typeof NP !== 'undefined') ? NP : {};

(function () {
  'use strict';

  // ---------- 盤面の基本構造 ----------
  var ROWS = [], COLS = [], BOXES = [];
  for (var i = 0; i < 9; i++) { ROWS.push([]); COLS.push([]); BOXES.push([]); }
  for (var c = 0; c < 81; c++) {
    var r = Math.floor(c / 9), k = c % 9, b = Math.floor(r / 3) * 3 + Math.floor(k / 3);
    ROWS[r].push(c); COLS[k].push(c); BOXES[b].push(c);
  }
  var BOX_NAMES = ['左上', '上段中央', '右上', '左中段', '中央', '右中段', '左下', '下段中央', '右下'];
  // units: 0-8 = 行, 9-17 = 列, 18-26 = ブロック
  var UNITS = ROWS.concat(COLS, BOXES);
  var rowOf = function (c) { return Math.floor(c / 9); };
  var colOf = function (c) { return c % 9; };
  var boxOf = function (c) { return Math.floor(rowOf(c) / 3) * 3 + Math.floor(colOf(c) / 3); };
  var PEERS = [];
  for (c = 0; c < 81; c++) {
    var set = {};
    ROWS[rowOf(c)].concat(COLS[colOf(c)], BOXES[boxOf(c)]).forEach(function (p) { if (p !== c) set[p] = 1; });
    PEERS.push(Object.keys(set).map(Number));
  }
  var ALL = 0x1FF; // 9ビット
  function bit(d) { return 1 << (d - 1); }
  function popcount(m) { var n = 0; while (m) { m &= m - 1; n++; } return n; }
  function digitsOf(m) { var a = []; for (var d = 1; d <= 9; d++) if (m & bit(d)) a.push(d); return a; }
  function sees(a, b) { return a !== b && (rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || boxOf(a) === boxOf(b)); }

  function unitName(u) {
    if (u < 9) return (u + 1) + '行目';
    if (u < 18) return (u - 8) + '列目';
    return BOX_NAMES[u - 18] + 'のブロック';
  }
  function unitKind(u) { return u < 9 ? '行' : (u < 18 ? '列' : 'ブロック'); }
  function cellName(c) { return (rowOf(c) + 1) + '行' + (colOf(c) + 1) + '列'; }

  // ---------- 一意性チェック・解答 ----------
  function countSolutions(grid, limit) {
    limit = limit || 2;
    var g = grid.slice();
    var rowM = new Array(9).fill(0), colM = new Array(9).fill(0), boxM = new Array(9).fill(0);
    for (var c = 0; c < 81; c++) {
      var v = g[c];
      if (v) {
        var bb = bit(v);
        if ((rowM[rowOf(c)] | colM[colOf(c)] | boxM[boxOf(c)]) & bb) return { count: 0, solution: null };
        rowM[rowOf(c)] |= bb; colM[colOf(c)] |= bb; boxM[boxOf(c)] |= bb;
      }
    }
    var count = 0, solution = null;
    function rec() {
      var best = -1, bestMask = 0, bestN = 10;
      for (var c = 0; c < 81; c++) {
        if (g[c]) continue;
        var m = ALL & ~(rowM[rowOf(c)] | colM[colOf(c)] | boxM[boxOf(c)]);
        var n = popcount(m);
        if (n === 0) return false;
        if (n < bestN) { bestN = n; best = c; bestMask = m; if (n === 1) break; }
      }
      if (best < 0) { count++; if (!solution) solution = g.slice(); return count >= limit; }
      var r = rowOf(best), k = colOf(best), b = boxOf(best);
      for (var d = 1; d <= 9; d++) {
        var bb = bit(d);
        if (!(bestMask & bb)) continue;
        g[best] = d; rowM[r] |= bb; colM[k] |= bb; boxM[b] |= bb;
        if (rec()) return true;
        g[best] = 0; rowM[r] &= ~bb; colM[k] &= ~bb; boxM[b] &= ~bb;
      }
      return false;
    }
    rec();
    return { count: count, solution: solution };
  }

  // ---------- 候補の計算 ----------
  function computeCandidates(values) {
    var cands = new Array(81).fill(0);
    for (var c = 0; c < 81; c++) {
      if (values[c]) continue;
      var m = ALL;
      for (var i = 0; i < PEERS[c].length; i++) { var v = values[PEERS[c][i]]; if (v) m &= ~bit(v); }
      cands[c] = m;
    }
    return cands;
  }

  // ---------- テクニック ----------
  // ステップ形式:
  // { tech, place: {cell, digit} | null, elims: [{cell, digit}], focus:[cells], support:[cells], unit:[cells],
  //   digits:[d], params:{...} }

  function blockersFor(values, cells, d, excludeUnitCells) {
    // cells の各セルに d が入らない理由となる既存の d のセル
    var res = {};
    cells.forEach(function (c) {
      for (var i = 0; i < PEERS[c].length; i++) {
        var p = PEERS[c][i];
        if (values[p] === d && excludeUnitCells.indexOf(p) < 0) { res[p] = 1; break; }
      }
    });
    return Object.keys(res).map(Number);
  }

  function S_seesValue(values, c, d) {
    for (var i = 0; i < PEERS[c].length; i++) if (values[PEERS[c][i]] === d) return true;
    return false;
  }

  function findHiddenSingle(values, cands, unitOrder) {
    for (var ui = 0; ui < unitOrder.length; ui++) {
      var u = unitOrder[ui], cells = UNITS[u];
      for (var d = 1; d <= 9; d++) {
        var bb = bit(d), spots = [], placed = false;
        for (var i = 0; i < 9; i++) {
          var c = cells[i];
          if (values[c] === d) { placed = true; break; }
          if (!values[c] && (cands[c] & bb)) spots.push(c);
        }
        if (placed || spots.length !== 1) continue;
        var target = spots[0];
        var others = cells.filter(function (x) { return !values[x] && x !== target; });
        var fully = others.every(function (x) { return S_seesValue(values, x, d); });
        return {
          tech: 'hiddenSingle', place: { cell: target, digit: d }, elims: [],
          focus: [target], support: blockersFor(values, others, d, cells), unit: cells.slice(),
          digits: [d], params: { unit: u, unitName: unitName(u), unitKind: unitKind(u), cell: target, digit: d, fully: fully, noOthers: others.length === 0 }
        };
      }
    }
    return null;
  }

  function findNakedSingle(values, cands) {
    for (var c = 0; c < 81; c++) {
      if (values[c] || popcount(cands[c]) !== 1) continue;
      var d = digitsOf(cands[c])[0];
      var support = [];
      var seenDigits = [];
      for (var i = 0; i < PEERS[c].length; i++) {
        var p = PEERS[c][i], v = values[p];
        if (v && seenDigits.indexOf(v) < 0) { seenDigits.push(v); support.push(p); }
      }
      seenDigits.sort();
      return {
        tech: 'nakedSingle', place: { cell: c, digit: d }, elims: [],
        focus: [c], support: support,
        unit: ROWS[rowOf(c)].concat(COLS[colOf(c)], BOXES[boxOf(c)]),
        digits: [d], params: { cell: c, digit: d, others: seenDigits }
      };
    }
    return null;
  }

  function findPointing(values, cands) {
    // ブロック内の候補が1行/1列に揃う → その行/列の他から消せる
    for (var b = 0; b < 9; b++) {
      for (var d = 1; d <= 9; d++) {
        var bb = bit(d);
        var spots = BOXES[b].filter(function (c) { return !values[c] && (cands[c] & bb); });
        if (spots.length < 2) continue;
        var lines = [];
        var r0 = rowOf(spots[0]), c0 = colOf(spots[0]);
        if (spots.every(function (c) { return rowOf(c) === r0; })) lines.push(r0);
        if (spots.every(function (c) { return colOf(c) === c0; })) lines.push(9 + c0);
        for (var li = 0; li < lines.length; li++) {
          var lu = lines[li];
          var elims = UNITS[lu].filter(function (c) { return boxOf(c) !== b && !values[c] && (cands[c] & bb); })
            .map(function (c) { return { cell: c, digit: d }; });
          if (elims.length) return {
            tech: 'pointing', place: null, elims: elims, focus: spots, support: [], unit: BOXES[b].slice(),
            digits: [d], params: { digit: d, boxName: unitName(18 + b), lineName: unitName(lu), lineKind: unitKind(lu) }
          };
        }
      }
    }
    return null;
  }

  function findBoxLine(values, cands) {
    // 行/列の候補が1ブロックに収まる → そのブロックの他から消せる
    for (var u = 0; u < 18; u++) {
      for (var d = 1; d <= 9; d++) {
        var bb = bit(d);
        var spots = UNITS[u].filter(function (c) { return !values[c] && (cands[c] & bb); });
        if (spots.length < 2) continue;
        var b = boxOf(spots[0]);
        if (!spots.every(function (c) { return boxOf(c) === b; })) continue;
        var elims = BOXES[b].filter(function (c) { return UNITS[u].indexOf(c) < 0 && !values[c] && (cands[c] & bb); })
          .map(function (c) { return { cell: c, digit: d }; });
        if (elims.length) return {
          tech: 'boxLine', place: null, elims: elims, focus: spots, support: [], unit: UNITS[u].slice(),
          digits: [d], params: { digit: d, boxName: unitName(18 + b), lineName: unitName(u), lineKind: unitKind(u) }
        };
      }
    }
    return null;
  }

  function combinations(arr, n) {
    var res = [];
    (function rec(start, combo) {
      if (combo.length === n) { res.push(combo.slice()); return; }
      for (var i = start; i < arr.length; i++) { combo.push(arr[i]); rec(i + 1, combo); combo.pop(); }
    })(0, []);
    return res;
  }

  function findNakedSubset(values, cands, n) {
    for (var u = 0; u < 27; u++) {
      var empties = UNITS[u].filter(function (c) { return !values[c]; });
      if (empties.length <= n) continue;
      var pool = empties.filter(function (c) { var p = popcount(cands[c]); return p >= 2 && p <= n; });
      var combos = combinations(pool, n);
      for (var i = 0; i < combos.length; i++) {
        var combo = combos[i], mask = 0;
        combo.forEach(function (c) { mask |= cands[c]; });
        if (popcount(mask) !== n) continue;
        var elims = [];
        empties.forEach(function (c) {
          if (combo.indexOf(c) >= 0) return;
          digitsOf(cands[c] & mask).forEach(function (d) { elims.push({ cell: c, digit: d }); });
        });
        if (elims.length) return {
          tech: n === 2 ? 'nakedPair' : 'nakedTriple', place: null, elims: elims, focus: combo, support: [],
          unit: UNITS[u].slice(), digits: digitsOf(mask),
          params: { unitName: unitName(u), unitKind: unitKind(u), digits: digitsOf(mask), cells: combo }
        };
      }
    }
    return null;
  }

  function findHiddenSubset(values, cands, n) {
    for (var u = 0; u < 27; u++) {
      var cells = UNITS[u];
      var empties = cells.filter(function (c) { return !values[c]; });
      if (empties.length <= n) continue;
      var digits = [];
      for (var d = 1; d <= 9; d++) {
        var bb = bit(d);
        if (cells.some(function (c) { return values[c] === d; })) continue;
        var cnt = empties.filter(function (c) { return cands[c] & bb; }).length;
        if (cnt >= 2 && cnt <= n) digits.push(d);
      }
      var combos = combinations(digits, n);
      for (var i = 0; i < combos.length; i++) {
        var ds = combos[i], dm = 0;
        ds.forEach(function (d) { dm |= bit(d); });
        var spots = empties.filter(function (c) { return cands[c] & dm; });
        if (spots.length !== n) continue;
        var elims = [];
        spots.forEach(function (c) {
          digitsOf(cands[c] & ~dm).forEach(function (d) { elims.push({ cell: c, digit: d }); });
        });
        if (elims.length) return {
          tech: n === 2 ? 'hiddenPair' : 'hiddenTriple', place: null, elims: elims, focus: spots, support: [],
          unit: cells.slice(), digits: ds,
          params: { unitName: unitName(u), unitKind: unitKind(u), digits: ds, cells: spots }
        };
      }
    }
    return null;
  }

  function findFish(values, cands, size) {
    // size=2: X-Wing, size=3: ソードフィッシュ
    for (var orient = 0; orient < 2; orient++) {
      var base = orient === 0 ? ROWS : COLS, cover = orient === 0 ? COLS : ROWS;
      var posOf = orient === 0 ? colOf : rowOf;
      for (var d = 1; d <= 9; d++) {
        var bb = bit(d);
        var lines = [];
        for (var i = 0; i < 9; i++) {
          var spots = base[i].filter(function (c) { return !values[c] && (cands[c] & bb); });
          if (spots.length >= 2 && spots.length <= size) lines.push({ idx: i, spots: spots });
        }
        var combos = combinations(lines, size);
        for (var j = 0; j < combos.length; j++) {
          var combo = combos[j], posSet = {}, focus = [];
          combo.forEach(function (l) { l.spots.forEach(function (c) { posSet[posOf(c)] = 1; focus.push(c); }); });
          var poss = Object.keys(posSet).map(Number);
          if (poss.length !== size) continue;
          var baseIdx = combo.map(function (l) { return l.idx; });
          var elims = [];
          poss.forEach(function (p) {
            cover[p].forEach(function (c) {
              var bi = orient === 0 ? rowOf(c) : colOf(c);
              if (baseIdx.indexOf(bi) < 0 && !values[c] && (cands[c] & bb)) elims.push({ cell: c, digit: d });
            });
          });
          if (elims.length) {
            var unitCells = [];
            baseIdx.forEach(function (bi) { unitCells = unitCells.concat(base[bi]); });
            var baseKind = orient === 0 ? '行' : '列', coverKind = orient === 0 ? '列' : '行';
            return {
              tech: size === 2 ? 'xWing' : 'swordfish', place: null, elims: elims, focus: focus, support: [],
              unit: unitCells, digits: [d],
              params: {
                digit: d, baseKind: baseKind, coverKind: coverKind,
                bases: baseIdx.map(function (x) { return x + 1; }), covers: poss.sort().map(function (x) { return x + 1; })
              }
            };
          }
        }
      }
    }
    return null;
  }

  function findXYWing(values, cands) {
    for (var pivot = 0; pivot < 81; pivot++) {
      if (values[pivot] || popcount(cands[pivot]) !== 2) continue;
      var xy = digitsOf(cands[pivot]), x = xy[0], y = xy[1];
      var wings = PEERS[pivot].filter(function (p) { return !values[p] && popcount(cands[p]) === 2 && popcount(cands[p] & cands[pivot]) === 1; });
      for (var i = 0; i < wings.length; i++) {
        for (var j = i + 1; j < wings.length; j++) {
          var a = wings[i], b = wings[j];
          var za = cands[a] & ~cands[pivot], zb = cands[b] & ~cands[pivot];
          if (za !== zb) continue;
          if ((cands[a] & cands[pivot]) === (cands[b] & cands[pivot])) continue; // x と y を1つずつ
          var z = digitsOf(za)[0], zbit = za;
          var elims = [];
          for (var c = 0; c < 81; c++) {
            if (c === a || c === b || c === pivot || values[c]) continue;
            if ((cands[c] & zbit) && sees(c, a) && sees(c, b)) elims.push({ cell: c, digit: z });
          }
          if (elims.length) return {
            tech: 'xyWing', place: null, elims: elims, focus: [pivot], support: [a, b], unit: [],
            digits: [z], params: {
              pivot: pivot, a: a, b: b, x: x, y: y, z: z,
              aDigits: digitsOf(cands[a]), bDigits: digitsOf(cands[b])
            }
          };
        }
      }
    }
    return null;
  }

  var BOX_FIRST = [18, 19, 20, 21, 22, 23, 24, 25, 26];
  var LINES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

  // 各テクニックの段階（tier）。Level.1〜10 の判定に使う
  //   tier1: シングル（Level.1〜5）  tier2: ポインティング等（Level.6）  tier3: ペア（Level.7）
  //   tier4: トリプル（Level.8）     tier5: X-Wing / XY-Wing（Level.9）  tier6: ソードフィッシュ（Level.10）
  var TECH_LEVEL = {
    hiddenSingle: 1, nakedSingle: 1,
    pointing: 2, boxLine: 2,
    nakedPair: 3, hiddenPair: 3,
    nakedTriple: 4, hiddenTriple: 4,
    xWing: 5, xyWing: 5,
    swordfish: 6
  };

  // 候補を消すテクニックだけを探す（数字を置く手は探さない）
  function findElimStep(values, cands) {
    return findPointing(values, cands) ||
      findBoxLine(values, cands) ||
      findNakedSubset(values, cands, 2) ||
      findHiddenSubset(values, cands, 2) ||
      findNakedSubset(values, cands, 3) ||
      findHiddenSubset(values, cands, 3) ||
      findFish(values, cands, 2) ||
      findXYWing(values, cands) ||
      findFish(values, cands, 3);
  }

  // 指定したマスがシングルで決まるか。kind: 'box' | 'line' | 'naked' | null(どれでも)
  function targetSingle(values, cands, target, kind) {
    if (values[target]) return null;
    var units = [18 + boxOf(target), rowOf(target), 9 + colOf(target)];
    if (kind !== 'naked') {
      var order = kind === 'box' ? [units[0]] : (kind === 'line' ? [units[1], units[2]] : units);
      for (var i = 0; i < order.length; i++) {
        var s = hiddenSingleAt(values, cands, order[i], target);
        if (s) return s;
      }
    }
    if (kind !== 'box' && kind !== 'line' && popcount(cands[target]) === 1) {
      var vals = values.slice(), cc = new Array(81).fill(0);
      cc[target] = cands[target];
      var ns = findNakedSingle(vals, cc);
      if (ns && ns.place.cell === target) return ns;
    }
    return null;
  }
  function hiddenSingleAt(values, cands, u, target) {
    var cells = UNITS[u];
    for (var d = 1; d <= 9; d++) {
      if (!(cands[target] & bit(d))) continue;
      var bb = bit(d), only = true;
      for (var i = 0; i < 9; i++) {
        var c = cells[i];
        if (c !== target && (values[c] === d || (!values[c] && (cands[c] & bb)))) { only = false; break; }
      }
      if (!only) continue;
      var others = cells.filter(function (x) { return !values[x] && x !== target; });
      return {
        tech: 'hiddenSingle', place: { cell: target, digit: d }, elims: [],
        focus: [target], support: blockersFor(values, others, d, cells), unit: cells.slice(), digits: [d],
        params: {
          unit: u, unitName: unitName(u), unitKind: unitKind(u), cell: target, digit: d,
          fully: others.every(function (x) { return S_seesValue(values, x, d); }), noOthers: others.length === 0
        }
      };
    }
    return null;
  }

  function findStep(values, cands) {
    return findHiddenSingle(values, cands, BOX_FIRST) ||
      findHiddenSingle(values, cands, LINES) ||
      findNakedSingle(values, cands) ||
      findPointing(values, cands) ||
      findBoxLine(values, cands) ||
      findNakedSubset(values, cands, 2) ||
      findHiddenSubset(values, cands, 2) ||
      findNakedSubset(values, cands, 3) ||
      findHiddenSubset(values, cands, 3) ||
      findFish(values, cands, 2) ||
      findXYWing(values, cands) ||
      findFish(values, cands, 3);
  }

  function applyStep(values, cands, step) {
    if (step.place) {
      var c = step.place.cell, d = step.place.digit;
      values[c] = d; cands[c] = 0;
      PEERS[c].forEach(function (p) { cands[p] &= ~bit(d); });
    }
    step.elims.forEach(function (e) { cands[e.cell] &= ~bit(e.digit); });
  }

  // テクニックだけで解いて難易度を判定
  function rate(grid) {
    var values = grid.slice(), cands = computeCandidates(values);
    var maxLevel = 1, steps = 0, used = {};
    while (true) {
      if (values.every(function (v) { return v; })) break;
      var step = findStep(values, cands);
      if (!step) return { solved: false, maxLevel: 6, steps: steps, used: used };
      used[step.tech] = (used[step.tech] || 0) + 1;
      maxLevel = Math.max(maxLevel, TECH_LEVEL[step.tech]);
      applyStep(values, cands, step);
      steps++;
    }
    return { solved: true, maxLevel: maxLevel, steps: steps, used: used };
  }

  // ヒント：現在の盤面から「次に数字が決まる一手」まで必要な手順を返す
  function hintChain(values) {
    var v = values.slice(), cands = computeCandidates(v);
    var chain = [];
    for (var guard = 0; guard < 40; guard++) {
      var step = findStep(v, cands);
      if (!step) return { chain: chain, final: null };
      // 解説用に、その時点の候補を記録
      step.candsSnapshot = cands.slice();
      step.valuesSnapshot = v.slice();
      if (step.place) return { chain: chain, final: step };
      chain.push(step);
      applyStep(v, cands, step);
    }
    return { chain: chain, final: null };
  }

  NP.Solver = {
    ROWS: ROWS, COLS: COLS, BOXES: BOXES, UNITS: UNITS, PEERS: PEERS,
    rowOf: rowOf, colOf: colOf, boxOf: boxOf, bit: bit, digitsOf: digitsOf, popcount: popcount,
    cellName: cellName, unitName: unitName, BOX_NAMES: BOX_NAMES,
    countSolutions: countSolutions, computeCandidates: computeCandidates,
    findStep: findStep, applyStep: applyStep, rate: rate, hintChain: hintChain, TECH_LEVEL: TECH_LEVEL,
    findElimStep: findElimStep, targetSingle: targetSingle
  };
})();
