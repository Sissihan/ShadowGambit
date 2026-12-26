window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  SC.BOARD = { W: 9, H: 10 };
  SC.RED = 'r';
  SC.BLACK = 'b';

  SC.PIECE_NAMES = {
    rk: '帅', rr: '车', rn: '马', rc: '炮', rb: '相', ra: '仕', rp: '兵',
    bk: '将', br: '车', bn: '马', bc: '炮', bb: '象', ba: '士', bp: '卒',
  };

  SC.PIECE_VALUES = { k: 10000, r: 500, n: 300, c: 300, b: 200, a: 200, p: 100 };

  /** 红方布阵半场（第 5–9 行）；炮、兵卒可放此区域任意空位 */
  SC.RED_SETUP_TERRITORY = [5, 6, 7, 8, 9];
  /** 黑方布阵半场（第 0–4 行） */
  SC.BLACK_SETUP_TERRITORY = [0, 1, 2, 3, 4];
  /** @deprecated 保留兼容；炮兵不再固定槽位 */
  SC.RED_PAWN_SLOTS = [[6, 0], [6, 2], [6, 4], [6, 6], [6, 8]];
  SC.RED_CANNON_SLOTS = [[7, 1], [7, 7]];
  SC.BLACK_PAWN_SLOTS = [[3, 0], [3, 2], [3, 4], [3, 6], [3, 8]];
  SC.BLACK_CANNON_SLOTS = [[2, 1], [2, 7]];

  SC.isMajorType = (type) => type !== 'p' && type !== 'c';
  SC.isRedSetupRow = (row) => row >= 5;
  SC.isBlackSetupRow = (row) => row <= 4;

  /** 炮、兵卒在己方半场内的可放置空位 */
  SC.listSetupSlots = (color, occupied) => {
    const rows = color === SC.RED ? SC.RED_SETUP_TERRITORY : SC.BLACK_SETUP_TERRITORY;
    const slots = [];
    for (const row of rows) {
      for (let col = 0; col < SC.BOARD.W; col++) {
        const key = `${row},${col}`;
        if (!occupied.has(key)) slots.push([row, col]);
      }
    }
    return slots;
  };

  SC.SETUP_PIECES = ['k', 'a', 'a', 'b', 'b', 'n', 'n', 'r', 'r'];
  SC.FULL_SETUP_POOL = [
    'k', 'a', 'a', 'b', 'b', 'n', 'n', 'r', 'r',
    'p', 'p', 'p', 'p', 'p', 'c', 'c',
  ];
  /** 红方底线（标准开局大子仅放此行） */
  SC.RED_BACK_RANK = 9;
  /** 人工布阵时大子可放 8、9 两行 */
  SC.SETUP_ROWS_RED = [8, 9];
  SC.SETUP_ROWS_BLACK = [0, 1];
  SC.RED_MAJOR_ROWS = [8, 9];

  SC.isRedHalf = (row) => row >= 5;
  SC.isBlackHalf = (row) => row <= 4;
  SC.ownHalf = (row, color) => (color === SC.RED ? SC.isRedHalf(row) : SC.isBlackHalf(row));
  SC.opponentHalf = (row, color) => !SC.ownHalf(row, color);

  SC.makePiece = (color, type, revealed = false) => ({
    color,
    type,
    revealed,
    id: `${color}${type}_${Math.random().toString(36).slice(2, 9)}`,
  });

  SC.pieceCode = (piece) => (piece ? piece.color + piece.type : null);
  SC.pieceLabel = (piece) => {
    const code = SC.pieceCode(piece);
    if (SC.t) {
      const translated = SC.t('piece.' + code);
      if (translated && translated !== 'piece.' + code) return translated;
    }
    return SC.PIECE_NAMES[code] || '?';
  };

  /** 战损条目显示名；敌方暗子被吃时返回 null（UI 显示「背+暗」） */
  SC.casualtyLabel = (entry) => {
    if (!entry) return '?';
    if (entry.color === SC.BLACK && !entry.revealedAtCapture) return null;
    return SC.pieceLabel({ color: entry.color, type: entry.type });
  };
})(window.ShadowChess);
