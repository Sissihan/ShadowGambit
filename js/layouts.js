window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const { BLACK } = SC;

  function piece(row, col, type) {
    return { row, col, type };
  }

  function backRank(types) {
    return types.map((type, col) => piece(0, col, type));
  }

  SC.BLACK_LAYOUTS = {
    classic: {
      id: 'classic',
      name: '经典正阵',
      idea: '按传统象棋原位布子。将居中，士象护宫，车马分居两翼，炮在二路和八路，卒在卒林。对应开局里的正兵当敌、先守中路。',
      pieces: [
        ...backRank(['r', 'n', 'b', 'a', 'k', 'a', 'b', 'n', 'r']),
        piece(2, 1, 'c'), piece(2, 7, 'c'),
        piece(3, 0, 'p'), piece(3, 2, 'p'), piece(3, 4, 'p'), piece(3, 6, 'p'), piece(3, 8, 'p'),
      ],
    },
    screen: {
      id: 'screen',
      name: '屏风马',
      idea: '双马预先跳到中卒两侧，护住中路。对应“当头炮，马来跳”和屏风马守中。车仍在底角，待马让路后出动。',
      pieces: [
        piece(0, 0, 'r'), piece(0, 2, 'b'), piece(0, 3, 'a'), piece(0, 4, 'k'),
        piece(0, 5, 'a'), piece(0, 6, 'b'), piece(0, 8, 'r'),
        piece(1, 2, 'n'), piece(1, 6, 'n'),
        piece(2, 1, 'c'), piece(2, 7, 'c'),
        piece(3, 0, 'p'), piece(3, 2, 'p'), piece(3, 4, 'p'), piece(3, 6, 'p'), piece(3, 8, 'p'),
      ],
    },
    centralCannon: {
      id: 'centralCannon',
      name: '当头炮',
      idea: '一炮先占中路，隔卒瞄对方中线。对应中炮抢中、攻其必守。另一炮留在侧翼，避免两翼同时空虚。',
      pieces: [
        ...backRank(['r', 'n', 'b', 'a', 'k', 'a', 'b', 'n', 'r']),
        piece(2, 4, 'c'), piece(2, 7, 'c'),
        piece(3, 0, 'p'), piece(3, 2, 'p'), piece(3, 4, 'p'), piece(3, 6, 'p'), piece(3, 8, 'p'),
      ],
    },
    elephant: {
      id: 'elephant',
      name: '飞相局',
      idea: '一象先飞到中路，连结两翼并加固将前。对应飞相局先守后攻、不动如山。其余大子仍按正阵展开。',
      pieces: [
        piece(0, 0, 'r'), piece(0, 1, 'n'), piece(0, 2, 'b'), piece(0, 3, 'a'),
        piece(0, 4, 'k'), piece(0, 5, 'a'), piece(0, 7, 'n'), piece(0, 8, 'r'),
        piece(1, 4, 'b'),
        piece(2, 1, 'c'), piece(2, 7, 'c'),
        piece(3, 0, 'p'), piece(3, 2, 'p'), piece(3, 4, 'p'), piece(3, 6, 'p'), piece(3, 8, 'p'),
      ],
    },
    hiddenKing: {
      id: 'hiddenKing',
      name: '诡道藏将',
      idea: '将不放在正中，改藏侧翼。对应孙子“能而示之不能”“近而示之远”，以及虚实篇的“形人而我无形”。中路改由车或士顶住。',
      pieces: [
        ...backRank(['k', 'n', 'b', 'a', 'r', 'a', 'b', 'n', 'r']),
        piece(2, 1, 'c'), piece(2, 7, 'c'),
        piece(3, 0, 'p'), piece(3, 2, 'p'), piece(3, 4, 'p'), piece(3, 6, 'p'), piece(3, 8, 'p'),
      ],
    },
    riverPawns: {
      id: 'riverPawns',
      name: '卒林压境',
      idea: '五卒先压到河口。对应“先处战地而待敌者佚”，用卒占前沿，给后续车马留下空间。大子仍守底线。',
      pieces: [
        ...backRank(['r', 'n', 'b', 'a', 'k', 'a', 'b', 'n', 'r']),
        piece(2, 1, 'c'), piece(2, 7, 'c'),
        piece(4, 0, 'p'), piece(4, 2, 'p'), piece(4, 4, 'p'), piece(4, 6, 'p'), piece(4, 8, 'p'),
      ],
    },
    twinRook: {
      id: 'twinRook',
      name: '双车占肋',
      idea: '双车预先升到第二线。对应“车贵神速”和军争篇的先机。底角让出后，马仍守原位。',
      pieces: [
        piece(0, 1, 'n'), piece(0, 2, 'b'), piece(0, 3, 'a'), piece(0, 4, 'k'),
        piece(0, 5, 'a'), piece(0, 6, 'b'), piece(0, 7, 'n'),
        piece(1, 0, 'r'), piece(1, 8, 'r'),
        piece(2, 1, 'c'), piece(2, 7, 'c'),
        piece(3, 0, 'p'), piece(3, 2, 'p'), piece(3, 4, 'p'), piece(3, 6, 'p'), piece(3, 8, 'p'),
      ],
    },
    palaceGuard: {
      id: 'palaceGuard',
      name: '九宫固守',
      idea: '士象紧贴将侧，九宫先成不可胜之形。对应军形篇“先为不可胜”，以及“守而必固者，守其所不攻也”。',
      pieces: [
        piece(0, 0, 'r'), piece(0, 1, 'n'), piece(0, 3, 'a'), piece(0, 4, 'k'),
        piece(0, 5, 'a'), piece(0, 7, 'n'), piece(0, 8, 'r'),
        piece(1, 3, 'b'), piece(1, 5, 'b'),
        piece(2, 1, 'c'), piece(2, 7, 'c'),
        piece(3, 0, 'p'), piece(3, 2, 'p'), piece(3, 4, 'p'), piece(3, 6, 'p'), piece(3, 8, 'p'),
      ],
    },
  };

  SC.BLACK_LAYOUT_ORDER = [
    'classic', 'screen', 'centralCannon', 'elephant',
    'hiddenKing', 'riverPawns', 'twinRook', 'palaceGuard',
  ];

  SC.validateBlackLayout = (layout) => {
    if (!Array.isArray(layout) || layout.length !== 16) return false;
    const counts = { k: 0, a: 0, b: 0, n: 0, r: 0, c: 0, p: 0 };
    const seen = new Set();
    for (const item of layout) {
      if (!item || item.row < 0 || item.row > 4 || item.col < 0 || item.col > 8) return false;
      const key = `${item.row},${item.col}`;
      if (seen.has(key)) return false;
      seen.add(key);
      if (!(item.type in counts)) return false;
      counts[item.type] += 1;
      if (SC.isMajorType(item.type) && !SC.SETUP_ROWS_BLACK.includes(item.row)) return false;
    }
    return counts.k === 1 && counts.a === 2 && counts.b === 2 && counts.n === 2
      && counts.r === 2 && counts.c === 2 && counts.p === 5;
  };

  SC.getBlackLayout = (id) => {
    const spec = SC.BLACK_LAYOUTS[id];
    return spec ? spec.pieces.map((x) => ({ ...x })) : null;
  };

  SC.listBlackLayouts = () => SC.BLACK_LAYOUT_ORDER.map((id) => SC.BLACK_LAYOUTS[id]);

  /** 红方经典布阵、双方同一棋力、每阵 100 局后的黑方得分率 */
  SC.LAYOUT_SIM_RATES = {
    centralCannon: 0.51,
    twinRook: 0.50,
    palaceGuard: 0.43,
    riverPawns: 0.395,
    elephant: 0.365,
    hiddenKing: 0.365,
    screen: 0.33,
    classic: 0.325,
    random: 0.305,
  };

  function pickWeighted(ids) {
    const weights = ids.map((id) => Math.max(0.05, SC.LAYOUT_SIM_RATES[id] || 0.3));
    const total = weights.reduce((sum, w) => sum + w, 0);
    let roll = Math.random() * total;
    for (let i = 0; i < ids.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return ids[i];
    }
    return ids[ids.length - 1];
  }

  SC.chooseBlackLayout = (tier = 8) => {
    const level = SC.getRankByTier ? SC.getRankByTier(tier).aiLevel : 2;
    let pool;
    if (level <= 2) pool = ['classic', 'screen', 'elephant'];
    else if (level <= 5) pool = ['palaceGuard', 'riverPawns', 'classic', 'screen'];
    else pool = ['centralCannon', 'twinRook', 'palaceGuard'];
    const id = pickWeighted(pool);
    const spec = SC.BLACK_LAYOUTS[id];
    return spec ? { id: spec.id, name: spec.name, pieces: spec.pieces.map((x) => ({ ...x })) } : null;
  };
})(window.ShadowChess);
