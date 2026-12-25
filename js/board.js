window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  function emptyGrid() {
    return Array.from({ length: SC.BOARD.H }, () => Array(SC.BOARD.W).fill(null));
  }

  class Board {
    constructor() {
      this.grid = emptyGrid();
    }

    clone() {
      const b = new Board();
      b.grid = this.grid.map((row) => row.map((p) => (p ? { ...p } : null)));
      return b;
    }

    get(r, c) {
      if (r < 0 || r >= SC.BOARD.H || c < 0 || c >= SC.BOARD.W) return null;
      return this.grid[r][c];
    }

    set(r, c, piece) {
      if (r < 0 || r >= SC.BOARD.H || c < 0 || c >= SC.BOARD.W) return;
      this.grid[r][c] = piece;
    }

    findKing(color) {
      for (let r = 0; r < SC.BOARD.H; r++) {
        for (let c = 0; c < SC.BOARD.W; c++) {
          const p = this.get(r, c);
          if (p && p.color === color && p.type === 'k') return { row: r, col: c };
        }
      }
      return null;
    }

    move(from, to) {
      const piece = this.get(from.row, from.col);
      const captured = this.get(to.row, to.col);
      this.set(to.row, to.col, piece);
      this.set(from.row, from.col, null);
      return captured;
    }

    allPieces(color) {
      const list = [];
      for (let r = 0; r < SC.BOARD.H; r++) {
        for (let c = 0; c < SC.BOARD.W; c++) {
          const p = this.get(r, c);
          if (p && p.color === color) list.push({ row: r, col: c, piece: p });
        }
      }
      return list;
    }
  }

  SC.Board = Board;
  SC.emptyGrid = emptyGrid;
})(window.ShadowChess);
