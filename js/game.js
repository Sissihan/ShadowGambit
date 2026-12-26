window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const { RED, BLACK, RuleEngine, Board, makePiece, SETUP_PIECES } = SC;

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  class GameState {
    constructor() {
      this.board = new Board();
      this.rules = new RuleEngine();
      this.phase = 'setup';
      this.turn = RED;
      this.status = 'setup';
      this.winner = null;
      this.history = [];
      this.setupPool = SC.FULL_SETUP_POOL.slice();
      this.selectedPoolPiece = null;
      this.revealMode = false;
      this.lastFlip = null;
      this.layoutMode = 'manual';
      this.opponentTier = 8;
      this.matchMode = 'ai';
      this.playerLayoutHistory = [];
      this.stats = this.freshStats();
    this.moveTrails = { r: null, b: null };
    this.casualties = this.emptyCasualties();
    this.revealCombo = { r: 2, b: 2 };
    this.revealComboUsed = { r: 0, b: 0 };
    this.pendingRevealMove = null;
  }

    emptyCasualties() {
      return { red: [], black: [] };
    }

    cloneCasualties(source) {
      return {
        red: source.red.map((x) => ({ ...x })),
        black: source.black.map((x) => ({ ...x })),
      };
    }

    recordCasualty(piece, wasRevealedAtCapture) {
      const entry = {
        color: piece.color,
        type: piece.type,
        revealedAtCapture: wasRevealedAtCapture,
      };
      if (piece.color === RED) {
        this.casualties.red.push(entry);
      } else {
        this.casualties.black.push(entry);
      }
    }

    emptyMoveTrails() {
      return { r: null, b: null };
    }

    recordMoveTrail(from, to, color) {
      if (from.row === to.row && from.col === to.col) return;
      this.moveTrails[color] = {
        from: { row: from.row, col: from.col },
        to: { row: to.row, col: to.col },
      };
    }

    freshStats() {
      return {
        flyingKingWin: false,
        riverPawnWin: false,
        darkPiecesAtEnd: 0,
        revealedEnemy: 0,
        opponentTier: 8,
        kingCrossedRiver: false,
        lastMove: null,
      };
    }

    getRevealComboLeft(color) {
      return this.revealCombo[color] - this.revealComboUsed[color];
    }

    canRevealCombo(color) {
      return this.getRevealComboLeft(color) > 0;
    }

    useRevealCombo(color) {
      if (this.canRevealCombo(color)) {
        this.revealComboUsed[color]++;
        return true;
      }
      return false;
    }

    snapshot() {
      return {
        board: this.board.clone(),
        phase: this.phase,
        turn: this.turn,
        status: this.status,
        winner: this.winner,
        setupPool: this.setupPool.slice(),
        matchMode: this.matchMode,
        stats: { ...this.stats },
        moveTrails: {
          r: this.moveTrails.r ? { ...this.moveTrails.r, from: { ...this.moveTrails.r.from }, to: { ...this.moveTrails.r.to } } : null,
          b: this.moveTrails.b ? { ...this.moveTrails.b, from: { ...this.moveTrails.b.from }, to: { ...this.moveTrails.b.to } } : null,
        },
        casualties: this.cloneCasualties(this.casualties),
      };
    }

    restore(snap) {
      this.board = snap.board.clone();
      this.phase = snap.phase;
      this.turn = snap.turn;
      this.status = snap.status;
      this.winner = snap.winner;
      this.setupPool = snap.setupPool.slice();
      if (snap.matchMode) this.matchMode = snap.matchMode;
      if (snap.stats) this.stats = { ...snap.stats };
      if (snap.moveTrails) {
        this.moveTrails = {
          r: snap.moveTrails.r ? { from: { ...snap.moveTrails.r.from }, to: { ...snap.moveTrails.r.to } } : null,
          b: snap.moveTrails.b ? { from: { ...snap.moveTrails.b.from }, to: { ...snap.moveTrails.b.to } } : null,
        };
      }
      if (snap.casualties) {
        this.casualties = this.cloneCasualties(snap.casualties);
      } else {
        this.casualties = this.emptyCasualties();
      }
    }

    pushHistory() {
      this.history.push(this.snapshot());
      if (this.history.length > 80) this.history.shift();
    }

    undo() {
      if (this.history.length === 0) return false;
      const snap = this.history.pop();
      this.restore(snap);
      this.revealMode = false;
      this.lastFlip = null;
      return true;
    }

    reset() {
      this.board = new Board();
      this.phase = 'setup';
      this.turn = RED;
      this.status = 'setup';
      this.winner = null;
      this.history = [];
      this.setupPool = SC.FULL_SETUP_POOL.slice();
      this.selectedPoolPiece = null;
      this.revealMode = false;
      this.lastFlip = null;
      this.matchMode = 'ai';
      this.stats = this.freshStats();
      this.moveTrails = this.emptyMoveTrails();
      this.casualties = this.emptyCasualties();
      this.revealCombo = { r: 2, b: 2 };
      this.revealComboUsed = { r: 0, b: 0 };
      this.pendingRevealMove = null;
    }

    exportRedLayout() {
      const layout = [];
      for (let r = 5; r < SC.BOARD.H; r++) {
        for (let c = 0; c < SC.BOARD.W; c++) {
          const p = this.board.get(r, c);
          if (p && p.color === RED) {
            layout.push({ row: r, col: c, type: p.type });
          }
        }
      }
      return layout;
    }

    clearRedPieces() {
      for (let r = 0; r < SC.BOARD.H; r++) {
        for (let c = 0; c < SC.BOARD.W; c++) {
          const p = this.board.get(r, c);
          if (p && p.color === RED) this.board.set(r, c, null);
        }
      }
      this.setupPool = SC.FULL_SETUP_POOL.slice();
    }

    clearBlackPieces() {
      for (let r = 0; r < SC.BOARD.H; r++) {
        for (let c = 0; c < SC.BOARD.W; c++) {
          const p = this.board.get(r, c);
          if (p && p.color === BLACK) this.board.set(r, c, null);
        }
      }
    }

    applyLayout(layout) {
      this.clearRedPieces();
      for (const { row, col, type } of layout) {
        const idx = this.setupPool.indexOf(type);
        if (idx >= 0) {
          this.setupPool.splice(idx, 1);
          this.board.set(row, col, makePiece(RED, type, false));
        }
      }
    }

    loadLayoutMode(mode, savedLayout) {
      this.layoutMode = mode === 'standard' ? 'classic' : mode;
      this.reset();
      let layout = null;
      const resolved = this.layoutMode;

      if (resolved === 'classic') {
        layout = SC.getClassicLayout();
      } else if (resolved === 'random') {
        layout = SC.buildRandomLayout();
      } else if (resolved === 'last') {
        if (savedLayout && savedLayout.length === 16) {
          layout = SC.normalizeRedLayout(savedLayout);
        } else {
          layout = SC.getClassicLayout();
        }
      }

      if (layout) {
        this.applyLayout(layout);
        return { auto: true, layout };
      }
      return { auto: false };
    }

    isSetupSlot(row, col) {
      return SC.isRedSetupRow(row);
    }

    canPlaceAt(row, col, type = null) {
      if (!SC.isRedSetupRow(row)) return false;
      if (this.board.get(row, col)) return false;
      const pieceType = type || this.selectedPoolPiece;
      if (pieceType && SC.isMajorType(pieceType)) {
        return SC.SETUP_ROWS_RED.includes(row);
      }
      if (pieceType === 'p' || pieceType === 'c') return true;
      return SC.SETUP_ROWS_RED.includes(row);
    }

    getRequiredType() {
      return null;
    }

    placeSetupPiece(row, col, type) {
      if (!this.canPlaceAt(row, col, type)) {
        return { ok: false, msg: SC.isMajorType(type) ? SC.t('err.majorBack') : SC.t('err.cannotPlace') };
      }

      const idx = this.setupPool.indexOf(type);
      if (idx === -1) return { ok: false, msg: SC.t('err.pieceUsed') };

      this.setupPool.splice(idx, 1);
      this.board.set(row, col, makePiece(RED, type, false));
      return { ok: true };
    }

    swapRedPieces(from, to) {
      const p1 = this.board.get(from.row, from.col);
      const p2 = this.board.get(to.row, to.col);
      if (!p1 || p1.color !== RED) return { ok: false, msg: SC.t('err.needOwn') };

      if (SC.isMajorType(p1.type) && !SC.SETUP_ROWS_RED.includes(to.row)) {
        return { ok: false, msg: SC.t('err.majorBack') };
      }
      if (p2) {
        if (p2.color !== RED) return { ok: false, msg: SC.t('err.swapOwn') };
        if (SC.isMajorType(p2.type) && !SC.SETUP_ROWS_RED.includes(from.row)) {
          return { ok: false, msg: SC.t('err.majorBack') };
        }
      }

      if (SC.isMajorType(p1.type) || (p2 && SC.isMajorType(p2.type))) {
        if (!SC.SETUP_ROWS_RED.includes(from.row) || !SC.SETUP_ROWS_RED.includes(to.row)) {
          return { ok: false, msg: SC.t('err.swapMajor') };
        }
      }

      this.board.set(from.row, from.col, p2 || null);
      this.board.set(to.row, to.col, p1);
      return { ok: true };
    }

    removeSetupPiece(row, col) {
      const p = this.board.get(row, col);
      if (!p || p.color !== RED) return false;
      this.setupPool.push(p.type);
      this.board.set(row, col, null);
      return true;
    }

    autoFillSetup() {
      const majorRows = [SC.RED_BACK_RANK, 8];
      const fillMinors = () => {
        for (const req of ['p', 'c']) {
          const idx = this.setupPool.indexOf(req);
          if (idx === -1) continue;
          const occupied = new Set();
          for (let r = 0; r < SC.BOARD.H; r++) {
            for (let c = 0; c < SC.BOARD.W; c++) {
              if (this.board.get(r, c)) occupied.add(`${r},${c}`);
            }
          }
          const slots = SC.listSetupSlots(RED, occupied);
          if (!slots.length) return false;
          const [r, c] = slots[0];
          this.setupPool.splice(idx, 1);
          this.board.set(r, c, makePiece(RED, req, false));
          return true;
        }
        return false;
      };

      while (this.setupPool.length) {
        if (fillMinors()) continue;

        let placed = false;
        for (const row of majorRows) {
          for (let c = 0; c < SC.BOARD.W; c++) {
            if (this.board.get(row, c)) continue;
            const type = this.setupPool.find((t) => SC.isMajorType(t));
            if (type) {
              const idx = this.setupPool.indexOf(type);
              this.setupPool.splice(idx, 1);
              this.board.set(row, c, makePiece(RED, type, false));
              placed = true;
              break;
            }
          }
          if (placed) break;
        }
        if (!placed) break;
      }
    }

    finishSetup() {
      if (this.setupPool.length > 0) {
        return { ok: false, msg: SC.t('err.unplaced', { count: this.setupPool.length }) };
      }
      for (const { piece } of this.board.allPieces(RED)) {
        piece.revealed = false;
      }
      this.setupAI(this.opponentTier, this.playerLayoutHistory);
      this.phase = 'playing';
      this.status = 'playing';
      this.turn = RED;
      this.stats = this.freshStats();
      this.stats.opponentTier = this.opponentTier;
      this.moveTrails = this.emptyMoveTrails();
      this.casualties = this.emptyCasualties();
      this.pushHistory();
      return { ok: true, layout: this.exportRedLayout() };
    }

    buildBlackLayoutPool(tier = 8, playerLayoutHistory = []) {
      const rank = SC.getRankByTier(tier);
      let pool = shuffle(SETUP_PIECES.slice());

      if (rank.aiLevel >= 6 && playerLayoutHistory.length > 0) {
        const last = playerLayoutHistory[0];
        if (last) pool = this.counterLayoutPool(last);
      } else if (rank.aiLevel >= 3) {
        pool = this.deceptiveLayoutPool();
      }
      return pool;
    }

    applyBlackLayout(layout) {
      if (!SC.validateBlackLayout || !SC.validateBlackLayout(layout)) return false;
      this.clearBlackPieces();
      for (const { row, col, type } of layout) {
        this.board.set(row, col, makePiece(BLACK, type, false));
      }
      return true;
    }

    previewBlackSetup(tier = 8, playerLayoutHistory = []) {
      const chosen = SC.chooseBlackLayout ? SC.chooseBlackLayout(tier, playerLayoutHistory) : null;
      if (chosen && this.applyBlackLayout(chosen.pieces)) {
        this.blackLayoutId = chosen.id;
        this.blackLayoutName = chosen.name;
        return;
      }

      this.clearBlackPieces();
      this.blackLayoutId = 'random';
      this.blackLayoutName = '现行随机';
      const pool = this.buildBlackLayoutPool(tier, playerLayoutHistory);
      const majors = pool.slice();
      const minorTypes = ['c', 'c', 'p', 'p', 'p', 'p', 'p'];

      const majorSlots = [];
      SC.SETUP_ROWS_BLACK.forEach((row) => {
        for (let c = 0; c < SC.BOARD.W; c++) majorSlots.push([row, c]);
      });

      let i = 0;
      for (const [r, c] of majorSlots) {
        if (i >= majors.length) break;
        this.board.set(r, c, makePiece(BLACK, majors[i++], false));
      }

      const occupied = new Set();
      for (let r = 0; r < SC.BOARD.H; r++) {
        for (let c = 0; c < SC.BOARD.W; c++) {
          if (this.board.get(r, c)) occupied.add(`${r},${c}`);
        }
      }
      const minorSlots = shuffle(SC.listSetupSlots(BLACK, occupied));
      minorTypes.forEach((type, idx) => {
        const [r, c] = minorSlots[idx];
        this.board.set(r, c, makePiece(BLACK, type, false));
      });
    }

    setupAI(tier = 8, playerLayoutHistory = []) {
      this.previewBlackSetup(tier, playerLayoutHistory);
    }

    deceptiveLayoutPool() {
      const pool = SETUP_PIECES.slice();
      const kingIdx = pool.indexOf('k');
      if (kingIdx >= 0) {
        pool.splice(kingIdx, 1);
        pool.push('k');
      }
      return shuffle(pool);
    }

    counterLayoutPool(playerLayout) {
      const types = playerLayout.filter((x) => x.row >= 8).map((x) => x.type);
      const heavy = ['r', 'r', 'n', 'n', 'c', 'c'];
      const pool = shuffle(SETUP_PIECES.slice());
      if (types.filter((t) => t === 'r').length >= 2) {
        const ki = pool.indexOf('k');
        if (ki >= 0) [pool[ki], pool[pool.indexOf('a')]] = [pool[pool.indexOf('a')], pool[ki]];
      }
      return pool;
    }

    trackMoveStats(from, to, piece, captured) {
      this.stats.lastMove = { from, to, piece: { ...piece }, captured: captured ? { ...captured } : null };

      if (piece.color === RED && piece.type === 'k' && SC.opponentHalf(to.row, RED)) {
        this.stats.kingCrossedRiver = true;
      }
      if (piece.color === RED && piece.type === 'p' && SC.opponentHalf(to.row, RED) && captured) {
        this.stats.riverPawnWin = false;
        this.stats._riverPawnCapture = true;
      }
      if (captured && captured.color === BLACK && !captured.revealed) {
        this.stats.revealedEnemy++;
      }
    }

    finalizeStats(winner) {
      if (winner !== RED) return this.stats;
      let darkCount = 0;
      for (const { piece } of this.board.allPieces(RED)) {
        if (!piece.revealed) darkCount++;
      }
      this.stats.darkPiecesAtEnd = darkCount;

      const lm = this.stats.lastMove;
      if (lm && lm.piece.type === 'k' && this.stats.kingCrossedRiver) {
        this.stats.flyingKingWin = true;
      }
      if (this.rules.isKingFacing(this.board)) {
        this.stats.flyingKingWin = true;
      }
      if (lm && lm.piece.type === 'p' && lm.captured && lm.captured.type === 'k') {
        this.stats.riverPawnWin = true;
      }
      if (this.stats._riverPawnCapture && lm && lm.piece.type === 'p') {
        this.stats.riverPawnWin = true;
      }
      return this.stats;
    }

    applyMove(from, to, options = {}) {
      const { revealOnly = false, revealCombo = false } = options;
      const piece = this.board.get(from.row, from.col);
      if (!piece) return { ok: false, msg: SC.t('err.noPiece') };

      if (revealOnly) {
        if (piece.revealed) return { ok: false, msg: SC.t('err.alreadyOpen') };
        if (piece.color !== this.turn) return { ok: false, msg: SC.t('err.revealOwn') };
        this.pushHistory();
        piece.revealed = true;
        this.lastFlip = { row: from.row, col: from.col };

        if (revealCombo && this.canRevealCombo(this.turn)) {
          this.useRevealCombo(this.turn);
          this.pendingRevealMove = { color: this.turn, fromFlip: { row: from.row, col: from.col } };
          return { ok: true, revealCombo: true, msg: SC.t('err.revealCombo') };
        }

        if (this.canRevealCombo(this.turn)) {
          return { ok: true, awaitComboChoice: true, msg: SC.t('err.revealOk') };
        }

        this.turn = this.turn === RED ? BLACK : RED;
        return this.afterTurn();
      }

      if (!this.rules.isValidMove(this.board, from, to, this.turn)) {
        return { ok: false, msg: SC.t('err.illegal') };
      }

      this.pushHistory();
      const captured = this.board.get(to.row, to.col);
      const willReveal = this.rules.willReveal(piece, from, to, !!captured);

      if (captured) {
        const wasRevealed = !!captured.revealed;
        this.recordCasualty(captured, wasRevealed);
      }

      this.board.move(from, to);
      if (willReveal) {
        piece.revealed = true;
        this.lastFlip = { row: to.row, col: to.col };
      }
      if (captured) {
        captured.revealed = true;
      }

      this.trackMoveStats(from, to, piece, captured);
      this.recordMoveTrail(from, to, piece.color);

      if (captured && captured.type === 'k') {
        this.winner = this.turn;
        this.status = 'ended';
        this.finalizeStats(this.turn);
        return { ok: true, gameOver: true, winner: this.turn };
      }

      const isCombo = this.pendingRevealMove && this.pendingRevealMove.color === this.turn;
      if (isCombo) {
        this.pendingRevealMove = null;
        return this.afterTurn();
      }

      return this.afterTurn();
    }

    confirmRevealCombo() {
      if (!this.canRevealCombo(this.turn)) {
        return { ok: false, msg: SC.t('err.comboUsed') };
      }
      this.useRevealCombo(this.turn);
      this.pendingRevealMove = { color: this.turn };
      return { ok: true, revealCombo: true, msg: SC.t('err.revealCombo') };
    }

    declineRevealCombo() {
      if (this.pendingRevealMove) {
        return { ok: false, msg: SC.t('err.comboFirst') };
      }
      this.turn = this.turn === RED ? BLACK : RED;
      return this.afterTurn();
    }

    afterTurn() {
      const next = this.turn === RED ? BLACK : RED;
      if (!this.board.findKing(next)) {
        this.winner = this.turn;
        this.status = 'ended';
        this.finalizeStats(this.turn);
        return { ok: true, gameOver: true, winner: this.turn };
      }
      if (!this.rules.hasLegalMoves(this.board, next)) {
        this.winner = this.turn;
        this.status = 'ended';
        this.finalizeStats(this.turn);
        return { ok: true, gameOver: true, winner: this.turn, reason: SC.t('err.stalemate') };
      }

      if (this.pendingRevealMove && this.pendingRevealMove.color === this.turn) {
        return { ok: true, revealComboActive: true };
      }

      this.turn = next;
      return { ok: true };
    }
  }

  SC.GameState = GameState;
})(window.ShadowChess);
