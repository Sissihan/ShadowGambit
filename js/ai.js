window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const { RED, BLACK, PIECE_VALUES } = SC;

  class AI {
    constructor(tier = 8) {
      this.tier = tier;
      this.rank = SC.getRankByTier(tier);
      this.level = this.rank.aiLevel;
      this.rules = new SC.RuleEngine();
      this.playerLayoutHistory = [];
    }

    setTier(tier, layoutHistory = []) {
      this.tier = tier;
      this.rank = SC.getRankByTier(tier);
      this.level = this.rank.aiLevel;
      this.playerLayoutHistory = layoutHistory || [];
    }

    chooseMove(game) {
      if (game.pendingRevealMove && game.pendingRevealMove.color === BLACK) {
        return this.chooseRevealComboMove(game);
      }
      const moves = this.rules.getLegalMoves(game.board, BLACK);
      if (moves.length === 0) return null;

      const scored = moves.map((m) => ({
        move: m,
        score: this.scoreMove(game, m),
      }));
      scored.sort((a, b) => b.score - a.score);

      const spread = Math.max(5, 25 - this.level * 3);
      const best = scored[0].score;
      const top = scored.filter((s) => s.score >= best - spread);
      return top[Math.floor(Math.random() * top.length)].move;
    }

    chooseRevealComboMove(game) {
      const moves = this.rules.getLegalMoves(game.board, BLACK);
      if (moves.length === 0) return null;
      const scored = moves.map((m) => ({
        move: m,
        score: this.scoreMove(game, m) + (m.capture ? 50 : 20),
      }));
      scored.sort((a, b) => b.score - a.score);
      const best = scored[0].score;
      const top = scored.filter((s) => s.score >= best - 10);
      return top[Math.floor(Math.random() * top.length)].move;
    }

    scoreMove(game, move) {
      let score = 0;
      const { board } = game;
      const piece = move.piece;

      if (move.capture) {
        score += (PIECE_VALUES[move.capture.type] || 0) * (1 + this.level * 0.08);
        if (move.capture.type === 'k') score += 100000;
      }

      if (move.reveal) {
        score += this.level >= 3 ? 4 : 8;
      }

      if (!piece.revealed) {
        score += this.scoreDarkMove(board, move, game);
      } else {
        score += this.scoreRevealedMove(board, move);
      }

      if (this.level >= 3) score += this.deceptionBonus(board, move);
      if (this.level >= 5) score += this.counterLayoutBonus(game, move);
      if (this.level >= 6) score += this.psychBonus(game, move);

      const test = board.clone();
      test.move(move.from, move.to);
      if (move.reveal) {
        const p = test.get(move.to.row, move.to.col);
        if (p) p.revealed = true;
      }
      if (this.rules.isInCheck(test, RED)) score += 30 + this.level * 8;
      if (this.rules.isInCheck(test, BLACK)) score -= 25 + this.level * 5;

      score += Math.random() * (14 - this.level);
      return score;
    }

    scoreDarkMove(board, move) {
      let s = 0;
      const to = move.to;
      if (SC.opponentHalf(to.row, BLACK)) s += 20 + this.level * 3;
      if (move.capture) s += 25 + this.level * 2;

      if (this.level >= 3 && !move.reveal && !move.capture) {
        s += 12;
      }

      const centerDist = Math.abs(to.col - 4) + Math.abs(to.row - 2);
      s += (8 - centerDist) * (1 + this.level * 0.2);
      return s;
    }

    scoreRevealedMove(board, move) {
      let s = 0;
      const piece = move.piece;
      const test = board.clone();
      test.move(move.from, move.to);
      const moved = test.get(move.to.row, move.to.col);
      if (moved) moved.revealed = true;

      s -= this.rules.isInCheck(test, BLACK) ? 60 + this.level * 10 : 0;
      s += this.rules.getLegalMoves(test, BLACK).length * (0.4 + this.level * 0.1);

      if (piece.type === 'r' || piece.type === 'c') {
        s += (4 - Math.abs(move.to.col - 4)) * (2 + this.level * 0.5);
      }
      if (piece.type === 'p' && SC.opponentHalf(move.to.row, BLACK)) {
        s += 12 + this.level * 2;
      }
      if (piece.type === 'k' && this.level >= 4 && SC.opponentHalf(move.to.row, BLACK)) {
        s += 20;
      }
      return s;
    }

    deceptionBonus(board, move) {
      if (move.piece.revealed) return 0;
      if (move.capture) return 15;
      if (!SC.opponentHalf(move.to.row, BLACK)) return 10;
      return 0;
    }

    counterLayoutBonus(game, move) {
      const hist = this.playerLayoutHistory;
      if (!hist.length) return 0;
      const last = hist[0];
      const redHeavyLeft = last.filter((x) => x.col <= 2 && (x.type === 'r' || x.type === 'n')).length;
      if (redHeavyLeft >= 2 && move.to.col >= 5) return 18;
      return 0;
    }

    psychBonus(game, move) {
      let s = 0;
      if (move.piece.type === 'p' && !move.piece.revealed && move.capture) {
        s += 25;
      }
      if (!move.piece.revealed && move.to.row === 4) {
        s += 15;
      }
      return s;
    }
  }

  SC.AI = AI;
})(window.ShadowChess);
