window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const { BOARD, RED, BLACK, PieceArt } = SC;

  class Renderer {
    constructor(canvas, game, perspective = RED) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.game = game;
      this.perspective = perspective;
      this.cellW = 52;
      this.cellH = 52;
      this.ox = 24;
      this.oy = 24;
      this.selected = null;
      this.validMoves = [];
      this.flipAnim = null;
      this.resize();
    }

    resize() {
      this.canvas.width = this.ox * 2 + (BOARD.W - 1) * this.cellW;
      this.canvas.height = this.oy * 2 + (BOARD.H - 1) * this.cellH;
    }

    toCanvas(row, col) {
      return { x: this.ox + col * this.cellW, y: this.oy + row * this.cellH };
    }

    toBoard(x, y) {
      const col = Math.round((x - this.ox) / this.cellW);
      const row = Math.round((y - this.oy) / this.cellH);
      if (row >= 0 && row < BOARD.H && col >= 0 && col < BOARD.W) {
        return { row, col };
      }
      return null;
    }

    eventToBoard(e) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = this.canvas.width / rect.width;
      const sy = this.canvas.height / rect.height;
      return this.toBoard(
        (e.clientX - rect.left) * sx,
        (e.clientY - rect.top) * sy
      );
    }

    setSelection(pos, moves = []) {
      this.selected = pos;
      this.validMoves = moves;
      this.draw();
    }

    clearSelection() {
      this.selected = null;
      this.validMoves = [];
      this.draw();
    }

    triggerFlip(row, col) {
      this.flipAnim = { row, col, start: performance.now() };
      this.draw();
      requestAnimationFrame(() => this.animateFlip());
    }

    animateFlip() {
      if (!this.flipAnim) return;
      this.draw();
      if (performance.now() - this.flipAnim.start < 450) {
        requestAnimationFrame(() => this.animateFlip());
      } else {
        this.flipAnim = null;
        this.draw();
      }
    }

    markFullRedraw() {}

    draw() {
      const { ctx } = this;
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.drawBoard();
      this.drawFogLayer();
      this.drawMoveTrails();
      this.drawHighlights();
      this.drawPieces();
    }

    drawBoard() {
      const { ctx, ox, oy, cellW: cw, cellH: ch } = this;

      const bg = ctx.createLinearGradient(0, 0, 0, this.canvas.height);
      bg.addColorStop(0, '#1a1410');
      bg.addColorStop(0.48, '#2d2419');
      bg.addColorStop(0.52, '#3d2e1e');
      bg.addColorStop(1, '#2a1f14');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

      ctx.strokeStyle = 'rgba(212, 175, 120, 0.55)';
      ctx.lineWidth = 1.5;

      for (let i = 0; i < 10; i++) {
        ctx.beginPath();
        ctx.moveTo(ox, oy + i * ch);
        ctx.lineTo(ox + 8 * cw, oy + i * ch);
        ctx.stroke();
      }
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        if (i === 0 || i === 8) {
          ctx.moveTo(ox + i * cw, oy);
          ctx.lineTo(ox + i * cw, oy + 9 * ch);
        } else {
          ctx.moveTo(ox + i * cw, oy);
          ctx.lineTo(ox + i * cw, oy + 4 * ch);
          ctx.moveTo(ox + i * cw, oy + 5 * ch);
          ctx.lineTo(ox + i * cw, oy + 9 * ch);
        }
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(212, 175, 120, 0.7)';
      ctx.beginPath();
      ctx.moveTo(ox + 3 * cw, oy);
      ctx.lineTo(ox + 5 * cw, oy + 2 * ch);
      ctx.moveTo(ox + 5 * cw, oy);
      ctx.lineTo(ox + 3 * cw, oy + 2 * ch);
      ctx.moveTo(ox + 3 * cw, oy + 7 * ch);
      ctx.lineTo(ox + 5 * cw, oy + 9 * ch);
      ctx.moveTo(ox + 5 * cw, oy + 7 * ch);
      ctx.lineTo(ox + 3 * cw, oy + 9 * ch);
      ctx.stroke();

      ctx.fillStyle = 'rgba(167, 139, 250, 0.7)';
      ctx.font = 'bold 15px KaiTi, serif';
      ctx.fillText(SC.t ? SC.t('board.chu') : '楚  河', ox + 1.5 * cw, oy + 4.55 * ch);
      ctx.fillStyle = 'rgba(252, 165, 165, 0.75)';
      ctx.fillText(SC.t ? SC.t('board.han') : '汉  界', ox + 5.2 * cw, oy + 4.55 * ch);
    }

    drawFogLayer() {
      if (this.game.phase === 'setup') return;
      const { ctx, ox, oy, cellW: cw, cellH: ch } = this;

      const fog = ctx.createLinearGradient(0, oy, 0, oy + 4.5 * ch);
      fog.addColorStop(0, 'rgba(15, 10, 30, 0.42)');
      fog.addColorStop(1, 'rgba(15, 10, 30, 0.08)');
      ctx.fillStyle = fog;
      ctx.fillRect(ox - 4, oy - 4, cw * 8 + 8, ch * 4.6);

      ctx.fillStyle = 'rgba(167, 139, 250, 0.12)';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(SC.t ? SC.t('board.fogChar1') : '暗', ox + 4 * cw, oy + 1.8 * ch);
      ctx.fillText(SC.t ? SC.t('board.fogChar2') : '雾', ox + 4 * cw, oy + 2.4 * ch);
    }

    drawMoveTrails() {
      if (this.game.phase === 'setup') return;
      const trails = this.game.moveTrails;
      if (!trails) return;

      this.drawOneMoveTrail(trails[RED], {
        line: 'rgba(248, 113, 113, 0.88)',
        from: 'rgba(248, 113, 113, 0.35)',
        to: 'rgba(251, 191, 36, 0.55)',
      });
      this.drawOneMoveTrail(trails[BLACK], {
        line: 'rgba(148, 163, 184, 0.9)',
        from: 'rgba(148, 163, 184, 0.35)',
        to: 'rgba(167, 139, 250, 0.55)',
      });
    }

    drawOneMoveTrail(trail, colors) {
      if (!trail) return;
      const { ctx } = this;
      const from = this.toCanvas(trail.from.row, trail.from.col);
      const to = this.toCanvas(trail.to.row, trail.to.col);

      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.strokeStyle = colors.line;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.setLineDash([]);

      for (const [pt, fill, stroke] of [[from, colors.from, colors.line], [to, colors.to, colors.line]]) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    drawHighlights() {
      const { ctx } = this;
      if (this.selected) {
        const { x, y } = this.toCanvas(this.selected.row, this.selected.col);
        ctx.beginPath();
        ctx.arc(x, y, this.cellW * 0.44, 0, Math.PI * 2);
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#a855f7';
        ctx.shadowBlur = 8;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      for (const m of this.validMoves) {
        const { x, y } = this.toCanvas(m.row, m.col);
        const target = this.game.board.get(m.row, m.col);
        if (target) {
          ctx.beginPath();
          ctx.arc(x, y, this.cellW * 0.4, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.95)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(x, y, 7, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(167, 139, 250, 0.9)';
          ctx.fill();
        }
      }

      if (this.game.phase === 'setup') {
        const cw = this.cellW;
        const ch = this.cellH;
        ctx.fillStyle = 'rgba(239, 68, 68, 0.1)';
        for (let r = 5; r < BOARD.H; r++) {
          for (let c = 0; c < BOARD.W; c++) {
            if (this.game.isSetupSlot(r, c)) {
              const { x, y } = this.toCanvas(r, c);
              ctx.fillRect(x - cw / 2, y - ch / 2, cw, ch);
            }
          }
        }
      }
    }

    drawPieces() {
      const setup = this.game.phase === 'setup';
      for (let r = 0; r < BOARD.H; r++) {
        for (let c = 0; c < BOARD.W; c++) {
          const piece = this.game.board.get(r, c);
          if (piece) this.drawPiece(piece, r, c, setup);
        }
      }
    }

    drawPiece(piece, row, col, setupPhase) {
      const { ctx } = this;
      const { x, y } = this.toCanvas(row, col);
      const R = this.cellW * 0.38;
      const flipping =
        this.flipAnim &&
        this.flipAnim.row === row &&
        this.flipAnim.col === col;
      let flipScale = 1;
      if (flipping) {
        const t = (performance.now() - this.flipAnim.start) / 450;
        flipScale = Math.max(0.08, Math.abs(Math.cos(t * Math.PI)));
      }

      PieceArt.draw(ctx, piece, x, y, R, {
        flipping,
        flipScale,
        setupPhase,
      });
    }
  }

  SC.Renderer = Renderer;
})(window.ShadowChess);
