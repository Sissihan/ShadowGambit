window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const { RED, BLACK, PIECE_VALUES, BOARD } = SC;
  const TYPE_INDEX = { k: 0, a: 1, b: 2, n: 3, r: 4, c: 5, p: 6 };
  const INF = 1000000;
  const MATE = 100000;
  const TT_EXACT = 0;
  const TT_LOWER = 1;
  const TT_UPPER = 2;
  const FULL_COUNTS = { k: 1, a: 2, b: 2, n: 2, r: 2, c: 2, p: 5 };

  SC.AI_WEIGHTS = {
    hiddenKeep: 8,
    hiddenHome: 4,
    center: 2,
    lineRook: 3,
    lineCannon: 2,
    majorCenter: 3,
    pawnAdvance: 4,
    pawnCross: 18,
    kingCross: 12,
    mobility: 2,
    selfCheck: 70,
    oppCheck: 55,
    kingFace: 40,
    kingAttacked: 50,
    kingGuard: 6,
    kingMissing: 400,
  };

  function nowMs() {
    return Date.now();
  }

  function rand32() {
    return (Math.random() * 0x100000000) >>> 0;
  }

  function cloneWeights(src) {
    return { ...SC.AI_WEIGHTS, ...(src || {}) };
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  class AI {
    constructor(tier = 8, weights = null) {
      this.tier = tier;
      this.rank = SC.getRankByTier(tier);
      this.level = this.rank.aiLevel;
      this.rules = new SC.RuleEngine();
      this.playerLayoutHistory = [];
      this.weights = cloneWeights(weights);
      this.lastSearch = null;
      this.timeLimitOverride = 0;
      this.worldOverride = 0;
      this.initZobrist();
    }

    setTier(tier, layoutHistory = []) {
      this.tier = tier;
      this.rank = SC.getRankByTier(tier);
      this.level = this.rank.aiLevel;
      this.playerLayoutHistory = layoutHistory || [];
    }

    setWeights(weights) {
      this.weights = cloneWeights(weights);
    }

    initZobrist() {
      this.zPiece = [];
      this.zPiece2 = [];
      for (let r = 0; r < BOARD.H; r++) {
        this.zPiece[r] = [];
        this.zPiece2[r] = [];
        for (let c = 0; c < BOARD.W; c++) {
          this.zPiece[r][c] = [];
          this.zPiece2[r][c] = [];
          for (let color = 0; color < 2; color++) {
            this.zPiece[r][c][color] = [];
            this.zPiece2[r][c][color] = [];
            for (let t = 0; t < 7; t++) {
              this.zPiece[r][c][color][t] = [rand32(), rand32()];
              this.zPiece2[r][c][color][t] = [rand32(), rand32()];
            }
          }
        }
      }
      this.zSide = rand32();
      this.zSide2 = rand32();
    }

    chooseMove(game) {
      return this.chooseMoveFor(game, BLACK);
    }

    chooseMoveFor(game, color) {
      return this.selectMove(game, color);
    }

    selectMove(game, color) {
      const realMoves = this.rules.getLegalMoves(game.board, color);
      if (realMoves.length === 0) return null;

      const depth = this.targetDepth();
      const timeLimit = this.timeLimitOverride || this.timeLimitMs();
      const started = nowMs();
      const worlds = this.buildBeliefWorlds(game, color);
      this.searchState = {
        nodes: 0,
        deadline: started + timeLimit,
        timedOut: false,
        killers: Array.from({ length: 16 }, () => [null, null]),
        tt: new Map(),
        worldTT: worlds.map(() => new Map()),
        history: {},
        knownGone: this.knownGoneFromGame(game, color),
        maxNodes: this.profile().maxNodes,
        viewer: color,
        beliefMode: true,
      };

      let bestMove = realMoves[0];
      let bestScore = -INF;
      let reachedDepth = 0;

      if (this.profile().weaken) {
        const scored = realMoves.map((move) => {
          let total = 0;
          for (const world of worlds) {
            const board = world.clone();
            const local = this.coordMove(board, move.from, move.to);
            this.makeMove(board, local);
            total += this.evaluate(board, color);
            this.unmakeMove(board, local);
          }
          return { move, score: total / worlds.length + this.shallowNoise() };
        });
        scored.sort((a, b) => b.score - a.score);
        const spread = Math.max(8, 28 - this.level * 6);
        const top = scored.filter((s) => s.score >= scored[0].score - spread);
        bestMove = top[Math.floor(Math.random() * top.length)].move;
        bestScore = scored[0].score;
        reachedDepth = 1;
      } else {
        let lastDepthMs = 0;
        for (let d = 1; d <= depth; d++) {
          const remain = this.searchState.deadline - nowMs();
          if (d > 1 && lastDepthMs > 0 && remain < Math.max(180, lastDepthMs * 0.7)) break;
          const depthStarted = nowMs();
          const result = this.searchRootBelief(worlds, realMoves, d, bestMove, color);
          lastDepthMs = nowMs() - depthStarted;
          if (!result.complete && d > 1) break;
          if (result.move) {
            bestMove = result.move;
            bestScore = result.score;
            reachedDepth = d;
          }
          if (this.searchState.timedOut) break;
          if (Math.abs(bestScore) > MATE - 200) break;
        }
      }

      this.lastSearch = {
        depth: reachedDepth,
        targetDepth: depth,
        worlds: worlds.length,
        nodes: this.searchState.nodes,
        ms: nowMs() - started,
        score: bestScore,
        timedOut: this.searchState.timedOut,
      };

      return this.toPublicMove(bestMove);
    }

    searchRootBelief(worlds, realMoves, depth, pvMove, color) {
      const totals = realMoves.map(() => 0);
      let complete = true;
      let played = 0;

      for (let w = 0; w < worlds.length; w++) {
        const world = worlds[w];
        this.searchState.tt = this.searchState.worldTT[w] || new Map();
        this.searchState.killers = Array.from({ length: 16 }, () => [null, null]);
        const board = world.clone();
        const localMoves = realMoves.map((m) => this.coordMove(board, m.from, m.to));
        this.orderMoves(board, localMoves, color, 0, pvMove ? this.coordMove(board, pvMove.from, pvMove.to) : null);

        for (const local of localMoves) {
          const idx = realMoves.findIndex((m) => this.sameMove(m, local));
          this.makeMove(board, local);
          let score;
          if (local.capture && local.capture.type === 'k') {
            score = MATE - 1;
          } else {
            const next = color === RED ? BLACK : RED;
            score = -this.alphabeta(board, depth - 1, -INF, INF, next, 1);
          }
          this.unmakeMove(board, local);
          if (this.searchState.timedOut) {
            complete = false;
            break;
          }
          totals[idx] += score;
        }
        if (!complete) break;
        played++;
      }

      if (played === 0) return { move: realMoves[0], score: -INF, complete: false };

      let bestIdx = 0;
      let bestScore = -INF;
      for (let i = 0; i < realMoves.length; i++) {
        const avg = totals[i] / played;
        if (avg > bestScore) {
          bestScore = avg;
          bestIdx = i;
        }
      }
      return { move: realMoves[bestIdx], score: bestScore, complete };
    }

    profile() {
      return SC.getAiProfile(this.tier);
    }

    targetDepth() {
      return this.profile().depth;
    }

    timeLimitMs() {
      return this.profile().timeMs;
    }

    worldCount() {
      if (this.worldOverride) return this.worldOverride;
      return this.profile().worlds;
    }

    shallowNoise() {
      return Math.random() * (16 - this.level * 3);
    }

    toPublicMove(move) {
      if (!move) return null;
      return {
        from: { row: move.from.row, col: move.from.col },
        to: { row: move.to.row, col: move.to.col },
        reveal: !!move.reveal,
        capture: move.capture || null,
      };
    }

    buildBeliefWorlds(game, viewer) {
      const worlds = [];
      const n = this.worldCount();
      for (let i = 0; i < n; i++) {
        worlds.push(this.buildBeliefBoard(game, viewer));
      }
      return worlds;
    }

    buildBeliefBoard(game, viewer) {
      const board = game.board.clone();
      const opp = viewer === RED ? BLACK : RED;
      const hidden = [];
      const counts = { ...FULL_COUNTS };
      let onBoard = 0;

      for (let r = 0; r < BOARD.H; r++) {
        for (let c = 0; c < BOARD.W; c++) {
          const p = board.get(r, c);
          if (!p || p.color !== opp) continue;
          onBoard++;
          if (p.revealed) counts[p.type] = Math.max(0, counts[p.type] - 1);
          else hidden.push({ row: r, col: c });
        }
      }

      const bags = game.casualties || { red: [], black: [] };
      const oppBag = opp === RED ? bags.red || [] : bags.black || [];
      let knownCaptured = 0;
      oppBag.forEach((entry) => {
        if (entry.revealedAtCapture) {
          counts[entry.type] = Math.max(0, counts[entry.type] - 1);
          knownCaptured++;
        }
      });

      const unknownCaptured = Math.max(0, 16 - onBoard - knownCaptured);
      let pool = [];
      Object.keys(counts).forEach((type) => {
        for (let i = 0; i < counts[type]; i++) pool.push(type);
      });

      const kingHidden = pool.includes('k') && hidden.length > 0;
      if (kingHidden) pool = pool.filter((t) => t !== 'k');
      pool = shuffle(pool);
      const capturedGuess = [];
      for (let i = 0; i < unknownCaptured && pool.length; i++) capturedGuess.push(pool.pop());
      let assigned = shuffle(pool);
      if (kingHidden) {
        const slot = Math.floor(Math.random() * (assigned.length + 1));
        assigned.splice(slot, 0, 'k');
      }
      while (assigned.length < hidden.length && capturedGuess.length) assigned.push(capturedGuess.pop());
      assigned = shuffle(assigned);

      hidden.forEach((sq, idx) => {
        const piece = board.get(sq.row, sq.col);
        if (piece && assigned[idx]) piece.type = assigned[idx];
      });
      return board;
    }

    coordMove(board, from, to) {
      const piece = board.get(from.row, from.col);
      const capture = board.get(to.row, to.col);
      return this.buildMove(board, from, to, piece, capture);
    }

    timeUp() {
      if (!this.searchState || this.searchState.timedOut) return true;
      if (this.searchState.nodes >= this.searchState.maxNodes || nowMs() >= this.searchState.deadline) {
        this.searchState.timedOut = true;
        return true;
      }
      return false;
    }

    alphabeta(board, depth, alpha, beta, color, ply) {
      this.searchState.nodes++;
      if (this.timeUp()) return 0;

      const kingPos = board.findKing(color);
      if (!kingPos) return -MATE + ply;

      const hash = this.hashBoard(board, color);
      const ttHit = this.searchState.tt.get(hash);
      if (ttHit && ttHit.depth >= depth) {
        if (ttHit.flag === TT_EXACT) return ttHit.score;
        if (ttHit.flag === TT_LOWER && ttHit.score > alpha) alpha = ttHit.score;
        else if (ttHit.flag === TT_UPPER && ttHit.score < beta) beta = ttHit.score;
        if (alpha >= beta) return ttHit.score;
      }

      const inCheck = this.inCheckFast(board, color);
      if (depth <= 0) {
        return this.quiesce(board, alpha, beta, color, ply, inCheck);
      }
      if (inCheck && depth === 1 && ply < 8) depth += 1;

      const moves = this.generateLegalMoves(board, color, false);
      if (moves.length === 0) return -MATE + ply;

      const pvMove = ttHit && ttHit.move ? ttHit.move : null;
      this.orderMoves(board, moves, color, ply, pvMove);

      let bestScore = -INF;
      let bestMove = null;
      let flag = TT_UPPER;
      const alphaOrig = alpha;
      const next = color === RED ? BLACK : RED;
      let searched = 0;

      for (const move of moves) {
        this.makeMove(board, move);
        let score;
        if (move.capture && move.capture.type === 'k') {
          score = MATE - ply;
        } else if (searched === 0) {
          score = -this.alphabeta(board, depth - 1, -beta, -alpha, next, ply + 1);
        } else {
          let reduction = 0;
          if (depth >= 3 && searched >= 3 && !move.capture && !move.reveal && !inCheck) {
            reduction = 1;
          }
          score = -this.alphabeta(board, depth - 1 - reduction, -alpha - 1, -alpha, next, ply + 1);
          if (score > alpha && reduction > 0) {
            score = -this.alphabeta(board, depth - 1, -alpha - 1, -alpha, next, ply + 1);
          }
          if (score > alpha && score < beta) {
            score = -this.alphabeta(board, depth - 1, -beta, -alpha, next, ply + 1);
          }
        }
        this.unmakeMove(board, move);
        searched++;

        if (this.searchState.timedOut) return 0;

        if (score > bestScore) {
          bestScore = score;
          bestMove = move;
        }
        if (score > alpha) {
          alpha = score;
          flag = TT_EXACT;
        }
        if (alpha >= beta) {
          this.storeKiller(ply, move);
          flag = TT_LOWER;
          break;
        }
      }

      if (bestScore <= alphaOrig) flag = TT_UPPER;
      this.searchState.tt.set(hash, {
        depth,
        score: bestScore,
        flag,
        move: bestMove,
      });
      return bestScore;
    }

    quiesce(board, alpha, beta, color, ply, inCheck) {
      this.searchState.nodes++;
      if (this.timeUp()) return 0;
      if (ply >= 7) return this.evaluate(board, color);

      if (!inCheck) {
        const stand = this.evaluate(board, color);
        if (stand >= beta) return stand;
        if (stand > alpha) alpha = stand;
      }

      const moves = this.generateLegalMoves(board, color, !inCheck);
      if (moves.length === 0) {
        if (inCheck) return -MATE + ply;
        return this.evaluate(board, color);
      }

      this.orderMoves(board, moves, color, ply, null);
      for (const move of moves) {
        this.makeMove(board, move);
        let score;
        if (move.capture && move.capture.type === 'k') {
          score = MATE - ply;
        } else {
          const next = color === RED ? BLACK : RED;
          score = -this.quiesce(board, -beta, -alpha, next, ply + 1, this.inCheckFast(board, next));
        }
        this.unmakeMove(board, move);
        if (this.searchState.timedOut) return 0;
        if (score >= beta) return score;
        if (score > alpha) alpha = score;
      }
      return alpha;
    }

    generateLegalMoves(board, color, capturesOnly) {
      const moves = [];
      for (let r = 0; r < BOARD.H; r++) {
        for (let c = 0; c < BOARD.W; c++) {
          const piece = board.get(r, c);
          if (!piece || piece.color !== color) continue;
          const from = { row: r, col: c };
          const dests = this.candidateSquares(board, from, piece);
          for (const to of dests) {
            const target = board.get(to.row, to.col);
            if (target && target.color === color) continue;
            if (capturesOnly && !target) continue;
            if (!this.matchesPattern(board, from, to, piece)) continue;
            const move = this.buildMove(board, from, to, piece, target);
            this.makeMove(board, move);
            const legal = !this.isKingFacingFast(board) && !this.inCheckFast(board, color);
            this.unmakeMove(board, move);
            if (legal) moves.push(move);
          }
        }
      }
      return moves;
    }

    candidateSquares(board, from, piece) {
      const dests = [];
      if (!piece.revealed) {
        const forward = piece.color === RED ? -1 : 1;
        const raw = [
          [from.row + forward, from.col],
          [from.row, from.col - 1],
          [from.row, from.col + 1],
          [from.row + forward, from.col - 1],
          [from.row + forward, from.col + 1],
        ];
        for (const [r, c] of raw) {
          if (r >= 0 && r < BOARD.H && c >= 0 && c < BOARD.W) dests.push({ row: r, col: c });
        }
        return dests;
      }

      switch (piece.type) {
        case 'k':
          [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => {
            const r = from.row + dr;
            const c = from.col + dc;
            if (r >= 0 && r < BOARD.H && c >= 0 && c < BOARD.W) dests.push({ row: r, col: c });
          });
          break;
        case 'a':
          [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([dr, dc]) => {
            const r = from.row + dr;
            const c = from.col + dc;
            if (r >= 0 && r < BOARD.H && c >= 0 && c < BOARD.W) dests.push({ row: r, col: c });
          });
          if (from.row === 4 || from.row === 5) {
            [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => {
              const r = from.row + dr;
              const c = from.col + dc;
              if ((r === 4 || r === 5) && r >= 0 && r < BOARD.H && c >= 0 && c < BOARD.W) {
                dests.push({ row: r, col: c });
              }
            });
          }
          break;
        case 'b':
          [[2, 2], [2, -2], [-2, 2], [-2, -2]].forEach(([dr, dc]) => {
            const r = from.row + dr;
            const c = from.col + dc;
            if (r >= 0 && r < BOARD.H && c >= 0 && c < BOARD.W) dests.push({ row: r, col: c });
          });
          break;
        case 'n':
          [[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]].forEach(([dr, dc]) => {
            const r = from.row + dr;
            const c = from.col + dc;
            if (r >= 0 && r < BOARD.H && c >= 0 && c < BOARD.W) dests.push({ row: r, col: c });
          });
          break;
        case 'p': {
          const forward = piece.color === RED ? -1 : 1;
          const crossed = piece.color === RED ? from.row <= 4 : from.row >= 5;
          const raw = [[from.row + forward, from.col]];
          if (crossed) {
            raw.push([from.row, from.col - 1], [from.row, from.col + 1]);
          }
          for (const [r, c] of raw) {
            if (r >= 0 && r < BOARD.H && c >= 0 && c < BOARD.W) dests.push({ row: r, col: c });
          }
          break;
        }
        case 'r':
        case 'c':
          return this.slideSquares(board, from, piece.type);
        default:
          for (let r = 0; r < BOARD.H; r++) {
            for (let c = 0; c < BOARD.W; c++) {
              if (r !== from.row || c !== from.col) dests.push({ row: r, col: c });
            }
          }
      }
      return dests;
    }

    slideSquares(board, from, type) {
      const dests = [];
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dr, dc] of dirs) {
        let r = from.row + dr;
        let c = from.col + dc;
        let screened = false;
        while (r >= 0 && r < BOARD.H && c >= 0 && c < BOARD.W) {
          const occupant = board.get(r, c);
          if (type === 'r') {
            dests.push({ row: r, col: c });
            if (occupant) break;
          } else if (!screened) {
            if (!occupant) dests.push({ row: r, col: c });
            else screened = true;
          } else if (occupant) {
            dests.push({ row: r, col: c });
            break;
          }
          r += dr;
          c += dc;
        }
      }
      return dests;
    }

    matchesPattern(board, from, to, piece) {
      if (!piece.revealed) return this.rules.checkDarkMove(board, from, to, piece.color);
      return this.rules.checkRevealedMove(board, from, to, piece.type, piece.color, false);
    }

    buildMove(board, from, to, piece, capture) {
      return {
        from: { row: from.row, col: from.col },
        to: { row: to.row, col: to.col },
        piece,
        capture: capture || null,
        reveal: piece ? this.rules.willReveal(piece, from, to, !!capture) : false,
        prevRevealed: piece ? !!piece.revealed : false,
        captureRevealed: capture ? !!capture.revealed : false,
      };
    }

    makeMove(board, move) {
      board.set(move.to.row, move.to.col, move.piece);
      board.set(move.from.row, move.from.col, null);
      if (move.reveal) move.piece.revealed = true;
      if (move.capture) move.capture.revealed = true;
    }

    unmakeMove(board, move) {
      board.set(move.from.row, move.from.col, move.piece);
      board.set(move.to.row, move.to.col, move.capture);
      move.piece.revealed = move.prevRevealed;
      if (move.capture) move.capture.revealed = move.captureRevealed;
    }

    knownGoneFromGame(game, viewer) {
      const gone = { r: { k: 0, a: 0, b: 0, n: 0, r: 0, c: 0, p: 0 }, b: { k: 0, a: 0, b: 0, n: 0, r: 0, c: 0, p: 0 } };
      const bags = game && game.casualties ? game.casualties : { red: [], black: [] };
      const own = viewer;
      const ownBag = own === RED ? bags.red || [] : bags.black || [];
      const oppBag = own === RED ? bags.black || [] : bags.red || [];
      ownBag.forEach((entry) => {
        gone[own][entry.type] += 1;
      });
      oppBag.forEach((entry) => {
        if (entry.revealedAtCapture) gone[entry.color][entry.type] += 1;
      });
      return gone;
    }

    orderMoves(board, moves, color, ply, pvMove) {
      const killers = this.searchState.killers[ply] || [null, null];
      for (const move of moves) {
        let score = 0;
        if (pvMove && this.sameMove(move, pvMove)) score += 1000000;
        if (move.capture) {
          score += 100000 + this.captureValue(board, move.capture) * 16 - this.pieceValue(board, move.piece);
        }
        if (move.reveal) score += 1200;
        if (killers[0] && this.sameMove(move, killers[0])) score += 80000;
        else if (killers[1] && this.sameMove(move, killers[1])) score += 70000;
        score += this.searchState.history[this.moveKey(move)] || 0;
        if (SC.opponentHalf(move.to.row, color)) score += 40;
        move._order = score;
      }
      moves.sort((a, b) => b._order - a._order);
    }

    storeKiller(ply, move) {
      if (move.capture) return;
      const slot = this.searchState.killers[ply] || [null, null];
      if (!slot[0] || !this.sameMove(slot[0], move)) {
        slot[1] = slot[0];
        slot[0] = move;
      }
      this.searchState.killers[ply] = slot;
      const key = this.moveKey(move);
      this.searchState.history[key] = (this.searchState.history[key] || 0) + 1;
    }

    sameMove(a, b) {
      return a && b && a.from.row === b.from.row && a.from.col === b.from.col
        && a.to.row === b.to.row && a.to.col === b.to.col;
    }

    moveKey(move) {
      return `${move.from.row}${move.from.col}${move.to.row}${move.to.col}`;
    }

    knowsType(piece) {
      if (!piece) return false;
      if (piece.revealed) return true;
      if (this.searchState && this.searchState.beliefMode) return true;
      if (this.searchState && piece.color === this.searchState.viewer) return true;
      return piece.color === BLACK;
    }

    pieceValue(board, piece) {
      if (!piece) return 0;
      if (this.knowsType(piece)) return PIECE_VALUES[piece.type] || 0;
      return this.hiddenExpectedValue(board, piece.color);
    }

    captureValue(board, piece) {
      return this.pieceValue(board, piece);
    }

    hiddenExpectedValue(board, color) {
      const remain = this.unknownPool(board, color);
      if (!remain.count) return 180;
      return remain.value / remain.count;
    }

    unknownPool(board, color) {
      const counts = { ...FULL_COUNTS };
      let hidden = 0;
      for (let r = 0; r < BOARD.H; r++) {
        for (let c = 0; c < BOARD.W; c++) {
          const p = board.get(r, c);
          if (!p || p.color !== color) continue;
          if (p.revealed) counts[p.type] = Math.max(0, counts[p.type] - 1);
          else hidden++;
        }
      }
      const gone = this.searchState && this.searchState.knownGone
        ? this.searchState.knownGone[color]
        : null;
      if (gone) {
        Object.keys(counts).forEach((type) => {
          counts[type] = Math.max(0, counts[type] - (gone[type] || 0));
        });
      }
      let value = 0;
      let count = 0;
      Object.keys(counts).forEach((type) => {
        value += counts[type] * (PIECE_VALUES[type] || 0);
        count += counts[type];
      });
      if (count < hidden) return { value: 180 * hidden, count: hidden };
      return { value, count };
    }

    evaluate(board, color) {
      const opp = color === RED ? BLACK : RED;
      const w = this.weights;
      let score = 0;

      for (let r = 0; r < BOARD.H; r++) {
        for (let c = 0; c < BOARD.W; c++) {
          const p = board.get(r, c);
          if (!p) continue;
          const sign = p.color === color ? 1 : -1;
          score += sign * this.pieceValue(board, p);
          score += sign * this.positionalBonus(board, r, c, p);
        }
      }

      score += (this.mobilityScore(board, color) - this.mobilityScore(board, opp)) * (w.mobility / 2);
      if (this.inCheckFast(board, color)) score -= w.selfCheck;
      if (this.inCheckFast(board, opp)) score += w.oppCheck;
      if (this.isKingFacingFast(board)) score -= w.kingFace;
      score += this.kingSafety(board, color) - this.kingSafety(board, opp);
      return score;
    }

    positionalBonus(board, row, col, piece) {
      const w = this.weights;
      let s = 0;
      const center = 4 - Math.abs(col - 4);
      const known = this.knowsType(piece);
      if (!piece.revealed) {
        s += w.hiddenKeep;
        if (SC.ownHalf(row, piece.color)) s += w.hiddenHome;
        if (!known) return s;
      }

      s += center * w.center;
      if (piece.type === 'r' || piece.type === 'c') {
        s += this.lineFreedom(board, row, col) * (piece.type === 'r' ? w.lineRook : w.lineCannon);
        s += center * w.majorCenter;
      }
      if (piece.type === 'n') s += center * w.majorCenter;
      if (piece.type === 'p') {
        const advanced = piece.color === RED ? 9 - row : row;
        s += advanced * w.pawnAdvance;
        if (SC.opponentHalf(row, piece.color)) s += w.pawnCross;
      }
      if (piece.type === 'k' && SC.opponentHalf(row, piece.color)) s += w.kingCross;
      return s;
    }

    lineFreedom(board, row, col) {
      let free = 0;
      for (let c = 0; c < BOARD.W; c++) if (c !== col && !board.get(row, c)) free++;
      for (let r = 0; r < BOARD.H; r++) if (r !== row && !board.get(r, col)) free++;
      return free;
    }

    mobilityScore(board, color) {
      let n = 0;
      for (let r = 0; r < BOARD.H; r++) {
        for (let c = 0; c < BOARD.W; c++) {
          const piece = board.get(r, c);
          if (!piece || piece.color !== color) continue;
          const from = { row: r, col: c };
          const dests = this.candidateSquares(board, from, piece);
          for (const to of dests) {
            const target = board.get(to.row, to.col);
            if (target && target.color === color) continue;
            if (this.matchesPattern(board, from, to, piece)) n++;
          }
        }
      }
      return n * 2;
    }

    kingSafety(board, color) {
      const w = this.weights;
      const king = board.findKing(color);
      if (!king) return -w.kingMissing;
      let s = 0;
      const opp = color === RED ? BLACK : RED;
      if (this.isAttackedFast(board, king, opp)) s -= w.kingAttacked;
      let guards = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const p = board.get(king.row + dr, king.col + dc);
          if (p && p.color === color) guards++;
        }
      }
      s += guards * w.kingGuard;
      return s;
    }

    inCheckFast(board, color) {
      const king = board.findKing(color);
      if (!king) return true;
      const opp = color === RED ? BLACK : RED;
      return this.isAttackedFast(board, king, opp);
    }

    isKingFacingFast(board) {
      const rk = board.findKing(RED);
      const bk = board.findKing(BLACK);
      if (!rk || !bk || rk.col !== bk.col) return false;
      const min = Math.min(rk.row, bk.row);
      const max = Math.max(rk.row, bk.row);
      for (let r = min + 1; r < max; r++) {
        if (board.get(r, rk.col)) return false;
      }
      return true;
    }

    isAttackedFast(board, pos, byColor) {
      for (let r = 0; r < BOARD.H; r++) {
        for (let c = 0; c < BOARD.W; c++) {
          const p = board.get(r, c);
          if (!p || p.color !== byColor) continue;
          if (!p.revealed) {
            if (this.rules.checkDarkMove(board, { row: r, col: c }, pos, byColor)) return true;
            continue;
          }
          if (this.rules.checkRevealedMove(board, { row: r, col: c }, pos, p.type, byColor, true)) return true;
        }
      }
      return false;
    }

    hashBoard(board, color) {
      let h1 = color === BLACK ? this.zSide : 0;
      let h2 = color === BLACK ? this.zSide2 : 0;
      for (let r = 0; r < BOARD.H; r++) {
        for (let c = 0; c < BOARD.W; c++) {
          const p = board.get(r, c);
          if (!p) continue;
          const ci = p.color === RED ? 0 : 1;
          const ti = TYPE_INDEX[p.type] || 0;
          const revealed = p.revealed ? 1 : 0;
          h1 ^= this.zPiece[r][c][ci][ti][revealed];
          h2 ^= this.zPiece2[r][c][ci][ti][revealed];
        }
      }
      return `${h1 >>> 0}:${h2 >>> 0}`;
    }
  }

  SC.AI = AI;
})(window.ShadowChess);
