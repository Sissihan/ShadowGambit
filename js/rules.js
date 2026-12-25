window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const { BOARD, RED, BLACK } = SC;

  class RuleEngine {
    countBetween(board, from, to) {
      let n = 0;
      if (from.row === to.row) {
        const step = from.col < to.col ? 1 : -1;
        for (let c = from.col + step; c !== to.col; c += step) {
          if (board.get(from.row, c)) n++;
        }
      } else if (from.col === to.col) {
        const step = from.row < to.row ? 1 : -1;
        for (let r = from.row + step; r !== to.row; r += step) {
          if (board.get(r, from.col)) n++;
        }
      } else return Infinity;
      return n;
    }

    isClearPath(board, from, to) {
      return this.countBetween(board, from, to) === 0;
    }

    isKingFacing(board) {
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

    isInCheck(board, color) {
      const king = board.findKing(color);
      if (!king) return true;
      const opp = color === RED ? BLACK : RED;
      return this.isSquareAttacked(board, king, opp);
    }

    isSquareAttacked(board, pos, byColor) {
      for (let r = 0; r < BOARD.H; r++) {
        for (let c = 0; c < BOARD.W; c++) {
          const p = board.get(r, c);
          if (p && p.color === byColor) {
            if (this.canAttack(board, { row: r, col: c }, pos, p)) return true;
          }
        }
      }
      return false;
    }

    canAttack(board, from, to, piece) {
      if (piece.revealed) {
        return this.checkRevealedMove(board, from, to, piece.type, piece.color, true);
      }
      return this.checkDarkMove(board, from, to, piece.color);
    }

    /** 暗子：从己方半场出发的统一走法（可过河，过河即亮） */
    checkDarkMove(board, from, to, color) {
      if (!SC.ownHalf(from.row, color)) return false;

      const dr = to.row - from.row;
      const dc = to.col - from.col;
      const adr = Math.abs(dr);
      const adc = Math.abs(dc);
      const forward = color === RED ? -1 : 1;

      if (dr === forward && dc === 0) return true;
      if (dr === 0 && adc === 1) return true;
      if (dr === forward && adc === 1) return true;
      return false;
    }

    /** 明子走法（含魔改：帅士象无九宫/河界限制） */
    checkRevealedMove(board, from, to, type, color, forAttack = false) {
      const dr = to.row - from.row;
      const dc = to.col - from.col;
      const adr = Math.abs(dr);
      const adc = Math.abs(dc);
      const target = board.get(to.row, to.col);
      if (target && target.color === color && !forAttack) return false;

      switch (type) {
        case 'k':
          return adr + adc === 1;

        case 'a':
          if (adr === 1 && adc === 1) return true;
          if ((from.row === 4 || from.row === 5) && (to.row === 4 || to.row === 5)) {
            if (adr + adc === 1) return true;
          }
          return false;

        case 'b':
          if (adr !== 2 || adc !== 2) return false;
          return !board.get(from.row + dr / 2, from.col + dc / 2);

        case 'n':
          if (adr === 2 && adc === 1) {
            return !board.get(from.row + dr / 2, from.col);
          }
          if (adr === 1 && adc === 2) {
            return !board.get(from.row, from.col + dc / 2);
          }
          return false;

        case 'r':
          if (from.row !== to.row && from.col !== to.col) return false;
          return this.isClearPath(board, from, to);

        case 'c': {
          const hasTarget = !!board.get(to.row, to.col);
          const between = this.countBetween(board, from, to);
          if (!hasTarget) return between === 0;
          return between === 1;
        }

        case 'p': {
          const forward = color === RED ? -1 : 1;
          const crossed = color === RED ? from.row <= 4 : from.row >= 5;
          if (dr === forward && dc === 0) return true;
          if (crossed && dr === 0 && adc === 1) return true;
          return false;
        }
        default:
          return false;
      }
    }

    getMovePattern(board, from, piece) {
      if (!piece.revealed) {
        return (to) => this.checkDarkMove(board, from, to, piece.color);
      }
      return (to) =>
        this.checkRevealedMove(board, from, to, piece.type, piece.color, false);
    }

    willReveal(piece, from, to, isCapture) {
      if (piece.revealed) return false;
      if (isCapture) return true;
      if (SC.opponentHalf(to.row, piece.color)) return true;
      return false;
    }

    isSafeAfterMove(board, from, to, color) {
      const test = board.clone();
      test.move(from, to);
      if (this.isKingFacing(test)) return false;
      return !this.isInCheck(test, color);
    }

    isValidMove(board, from, to, color) {
      const piece = board.get(from.row, from.col);
      if (!piece || piece.color !== color) return false;
      if (from.row === to.row && from.col === to.col) return false;

      const target = board.get(to.row, to.col);
      if (target && target.color === color) return false;

      const pattern = this.getMovePattern(board, from, piece);
      if (!pattern(to)) return false;
      return this.isSafeAfterMove(board, from, to, color);
    }

    getLegalMoves(board, color) {
      const moves = [];
      for (let r = 0; r < BOARD.H; r++) {
        for (let c = 0; c < BOARD.W; c++) {
          const piece = board.get(r, c);
          if (!piece || piece.color !== color) continue;
          const from = { row: r, col: c };
          for (let tr = 0; tr < BOARD.H; tr++) {
            for (let tc = 0; tc < BOARD.W; tc++) {
              const to = { row: tr, col: tc };
              if (this.isValidMove(board, from, to, color)) {
                const cap = board.get(tr, tc);
                moves.push({
                  from,
                  to,
                  piece,
                  capture: cap,
                  reveal: this.willReveal(piece, from, to, !!cap),
                });
              }
            }
          }
        }
      }
      return moves;
    }

    hasLegalMoves(board, color) {
      return this.getLegalMoves(board, color).length > 0;
    }
  }

  SC.RuleEngine = RuleEngine;
})(window.ShadowChess);
