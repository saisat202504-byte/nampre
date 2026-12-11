/* テクニックの解説文（一般的な考え方 + 今の盤面での具体的な理由） */
var NP = (typeof NP !== 'undefined') ? NP : {};

(function () {
  'use strict';
  var S = NP.Solver;
  function cn(c) { return S.cellName(c); }
  function list(ds) { return ds.join('・'); }

  var TECHS = {
    hiddenSingle: {
      name: 'ヒドゥンシングル',
      level: 1,
      short: '「この数字が入れる場所はここしかない」',
      general: 'ある行・列・ブロックの中で、ある数字を入れられるマスが1つしか残っていなければ、その数字はそのマスに決まります。ナンプレでいちばん基本の考え方です。まずはブロック単位で探すのがコツ。',
      explain: function (p) {
        if (p.noOthers) {
          return p.unitName + 'で空いているのは黄色のマス（' + cn(p.cell) + '）だけです。足りない数字は ' + p.digit + ' なので、ここは ' + p.digit + ' に決まります。';
        }
        var why = p.fully
          ? 'ほかの空きマスは、青いマスの ' + p.digit + ' と同じ行・列・ブロックにあるため ' + p.digit + ' が入りません。'
          : 'ほかの空きマスは、青いマスの ' + p.digit + ' と同じ行・列・ブロックにあるか、前の手順で ' + p.digit + ' の候補が消えています。';
        return p.unitName + 'で ' + p.digit + ' が入れられるのは、黄色のマス（' + cn(p.cell) + '）だけです。' +
          why + 'だから ' + cn(p.cell) + ' は ' + p.digit + ' に決まります。';
      }
    },
    nakedSingle: {
      name: 'ネイキッドシングル',
      level: 1,
      short: '「このマスに入る数字はこれしかない」',
      general: 'あるマスについて、同じ行・列・ブロックにすでにある数字を除いていき、入る数字が1つしか残らなければ、そのマスはその数字に決まります。',
      explain: function (p) {
        var msg = '黄色のマス（' + cn(p.cell) + '）と同じ行・列・ブロックには、すでに ' + list(p.others) + ' があります（青いマス）。';
        if (p.others.length === 8) msg += '1〜9のうち残っているのは ' + p.digit + ' だけなので、';
        else msg += 'さらに前の手順で消した候補もあわせると、残る候補は ' + p.digit + ' だけなので、';
        return msg + 'このマスは ' + p.digit + ' に決まります。';
      }
    },
    pointing: {
      name: 'ポインティング',
      level: 3,
      short: 'ブロック内の候補が一直線に並んだら、その線の外から消せる',
      general: 'あるブロックの中で、ある数字の候補が1つの行（または列）にだけ並んでいたら、その数字は必ずその行（列）のどこかに入ります。だから同じ行（列）の、ブロックの外のマスからはその数字の候補を消せます。',
      explain: function (p) {
        return p.boxName + 'では、' + p.digit + ' が入れるマス（黄色）がすべて ' + p.lineName + ' に並んでいます。' +
          'つまり ' + p.lineName + ' の ' + p.digit + ' は必ずこのブロックの中に入ります。' +
          'そのため ' + p.lineName + ' の、ブロックの外のマスからは ' + p.digit + ' の候補を消せます（赤い数字）。';
      }
    },
    boxLine: {
      name: 'ボックスライン（クレーム）',
      level: 3,
      short: '行・列の候補が1つのブロックに収まったら、ブロックの残りから消せる',
      general: 'ある行（または列）の中で、ある数字の候補が1つのブロックの中にだけあるなら、そのブロックのその数字は必ずその行（列）に入ります。だからブロックの他のマスからその数字の候補を消せます。ポインティングの逆向きです。',
      explain: function (p) {
        return p.lineName + 'では、' + p.digit + ' が入れるマス（黄色）がすべて ' + p.boxName + ' の中にあります。' +
          'つまり ' + p.boxName + ' の ' + p.digit + ' は必ず ' + p.lineName + ' に入ります。' +
          'そのため、このブロックの ' + p.lineName + ' 以外のマスからは ' + p.digit + ' の候補を消せます（赤い数字）。';
      }
    },
    nakedPair: {
      name: 'ネイキッドペア',
      level: 3,
      short: '同じ2つの候補だけを持つ2マスがあれば、他から消せる',
      general: '同じ行・列・ブロックの中に、候補がまったく同じ2つの数字だけの2マスがあれば、その2つの数字はその2マスで使い切られます。だから同じグループの他のマスからその2つの数字の候補を消せます。',
      explain: function (p) {
        return p.unitName + 'の黄色い2マス（' + p.cells.map(cn).join('、') + '）には ' + list(p.digits) + ' しか入りません。' +
          'この2マスで ' + list(p.digits) + ' を使い切るので、' + p.unitName + 'の他のマスには ' + list(p.digits) + ' は入りません。' +
          '赤い候補を消しましょう。';
      }
    },
    hiddenPair: {
      name: 'ヒドゥンペア',
      level: 3,
      short: '2つの数字が同じ2マスにしか入れないなら、そのマスの他の候補を消せる',
      general: 'ある行・列・ブロックの中で、2つの数字の入れる場所が同じ2マスに限られていたら、その2マスはその2つの数字で埋まります。だからその2マスの、それ以外の候補はすべて消せます。',
      explain: function (p) {
        return p.unitName + 'で ' + list(p.digits) + ' が入れられるのは、黄色い2マス（' + p.cells.map(cn).join('、') + '）だけです。' +
          'この2マスは ' + list(p.digits) + ' で埋まるので、それ以外の候補（赤い数字）は消せます。';
      }
    },
    nakedTriple: {
      name: 'ネイキッドトリプル',
      level: 4,
      short: '3マスの候補が合わせて3種類なら、他から消せる',
      general: '同じ行・列・ブロックの中で、3つのマスの候補を合わせると3種類の数字しかない場合、その3つの数字はその3マスで使い切られます。グループの他のマスからその3つの数字の候補を消せます。各マスが3つすべてを持っている必要はありません。',
      explain: function (p) {
        return p.unitName + 'の黄色い3マス（' + p.cells.map(cn).join('、') + '）の候補は、合わせても ' + list(p.digits) + ' の3種類だけです。' +
          'この3マスで ' + list(p.digits) + ' を使い切るので、' + p.unitName + 'の他のマスからは ' + list(p.digits) + ' を消せます（赤い数字）。';
      }
    },
    hiddenTriple: {
      name: 'ヒドゥントリプル',
      level: 4,
      short: '3つの数字が同じ3マスにしか入れないなら、そのマスの他の候補を消せる',
      general: 'ある行・列・ブロックで、3つの数字の入れる場所が合わせて3マスに限られていたら、その3マスはその3つの数字で埋まります。その3マスの他の候補は消せます。',
      explain: function (p) {
        return p.unitName + 'で ' + list(p.digits) + ' が入れられるのは、黄色い3マス（' + p.cells.map(cn).join('、') + '）だけです。' +
          'この3マスは ' + list(p.digits) + ' で埋まるので、それ以外の候補（赤い数字）は消せます。';
      }
    },
    xWing: {
      name: 'X-Wing（エックスウィング）',
      level: 4,
      short: '2本の線で候補が長方形を作ったら、交差する線から消せる',
      general: 'ある数字の候補が、2つの行それぞれでちょうど同じ2列にだけある場合、その数字は長方形の対角線のどちらかの組に入ります。どちらにしても、その2列には必ず入るので、2列の他のマスからその数字を消せます（行と列を入れ替えても同じ）。',
      explain: function (p) {
        return p.bases.join('・') + p.baseKind + '目では、' + p.digit + ' の候補がどちらも ' + p.covers.join('・') + p.coverKind + '目の2か所にしかありません（黄色）。' +
          'この4マスは長方形になっていて、' + p.digit + ' は対角線のどちらかの組に入ります。' +
          'どちらの場合も ' + p.covers.join('・') + p.coverKind + '目の ' + p.digit + ' はこの中に入るので、それ以外のマスからは ' + p.digit + ' を消せます（赤い数字）。';
      }
    },
    swordfish: {
      name: 'ソードフィッシュ',
      level: 5,
      short: 'X-Wingの3本版',
      general: 'X-Wingを3本の線に広げたものです。ある数字の候補が、3つの行の中で合わせて3つの列にだけある場合、その3列の他のマスからその数字を消せます。',
      explain: function (p) {
        return p.bases.join('・') + p.baseKind + '目にある ' + p.digit + ' の候補（黄色）は、すべて ' + p.covers.join('・') + p.coverKind + '目の中に収まっています。' +
          '3本の' + p.baseKind + 'それぞれに ' + p.digit + ' が1つずつ入るので、' + p.covers.join('・') + p.coverKind + '目の ' + p.digit + ' はこの中で使い切られます。' +
          'そのため、それ以外のマスからは ' + p.digit + ' を消せます（赤い数字）。';
      }
    },
    xyWing: {
      name: 'XY-Wing（ワイウィング）',
      level: 5,
      short: '3つの2択マスで「どちらでも消える」数字を見つける',
      general: '候補が2つのマス（軸）と、それぞれ軸と1つずつ数字を共有する2つのマス（翼）を使います。軸がどちらの数字になっても、どちらかの翼が共通の数字 Z になります。だから両方の翼から見えるマスには Z が入りません。',
      explain: function (p) {
        return '黄色の軸（' + cn(p.pivot) + '）の候補は ' + p.x + '・' + p.y + '、青い翼は ' + cn(p.a) + '（' + list(p.aDigits) + '）と ' + cn(p.b) + '（' + list(p.bDigits) + '）です。' +
          '軸がどちらの数字になっても、どちらかの翼は必ず ' + p.z + ' になります。' +
          'だから両方の翼と同じ行・列・ブロックにあるマスには ' + p.z + ' が入りません（赤い数字）。';
      }
    }
  };

  var ORDER = ['hiddenSingle', 'nakedSingle', 'pointing', 'boxLine', 'nakedPair', 'hiddenPair',
    'nakedTriple', 'hiddenTriple', 'xWing', 'xyWing', 'swordfish'];

  // techs: そのレベルで新しく覚えるテクニック / drillTime: 一マス問題の制限時間（秒） / drill: 一マス問題で練習すること
  var LEVELS = [null];
  [
    { desc: 'ヒントが多い問題で基本に慣れる', techs: ['hiddenSingle'], drillTime: 30, drill: 'ブロックの中で、数字が入る場所が1つだけのマスを探す' },
    { desc: 'ヒントが少し減る', techs: [], drillTime: 40, drill: 'ブロックの中のヒドゥンシングル（空きマスが多め）' },
    { desc: '行・列にも目を向ける', techs: [], drillTime: 50, drill: '行・列の中で、数字が入る場所が1つだけのマスを探す' },
    { desc: 'マスに入る数字を絞り込む', techs: ['nakedSingle'], drillTime: 60, drill: 'マスに入る数字が1つしか残らないマスを探す' },
    { desc: 'シングルだけで解ける最難関', techs: [], drillTime: 75, drill: 'ネイキッドシングルと行・列のヒドゥンシングル（空きマスが多い）' },
    { desc: '候補を絞り込む第一歩', techs: ['pointing', 'boxLine'], drillTime: 90, drill: 'ポインティング・ボックスラインで候補を消してから決める' },
    { desc: 'ペアで候補を絞る', techs: ['nakedPair', 'hiddenPair'], drillTime: 110, drill: 'ネイキッドペア・ヒドゥンペアで候補を消してから決める' },
    { desc: 'トリプルで候補を絞る', techs: ['nakedTriple', 'hiddenTriple'], drillTime: 130, drill: 'ネイキッドトリプル・ヒドゥントリプルで候補を消してから決める' },
    { desc: '盤面全体を見渡すテクニック', techs: ['xWing', 'xyWing'], drillTime: 150, drill: 'X-Wing・XY-Wing で候補を消してから決める' },
    { desc: '最上級のテクニックに挑む', techs: ['swordfish'], drillTime: 180, drill: 'ソードフィッシュで候補を消してから決める' }
  ].forEach(function (lv, i) { lv.name = 'Level.' + (i + 1); lv.short = 'Lv.' + (i + 1); LEVELS.push(lv); });

  function explainStep(step) {
    var t = TECHS[step.tech];
    return { name: t.name, general: t.general, specific: t.explain(step.params) };
  }

  NP.Tech = { TECHS: TECHS, ORDER: ORDER, LEVELS: LEVELS, explainStep: explainStep };
})();
