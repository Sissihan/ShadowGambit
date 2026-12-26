window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const { pieceLabel, RED } = SC;

  const PieceArt = {
    draw(ctx, piece, x, y, R, options = {}) {
      const { flipping = false, flipScale = 1, setupPhase = false } = options;
      const isRed = piece.color === RED;
      const revealed = setupPhase ? false : !!piece.revealed;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(flipScale, 1);

      if (isRed) {
        this.drawRedFace(ctx, R, piece);
      } else if (revealed) {
        this.drawBlackFace(ctx, R, piece);
      } else {
        this.drawEnemyBack(ctx, R);
      }

      this.drawBadge(ctx, R, revealed);

      if (flipping) {
        ctx.beginPath();
        ctx.arc(0, 0, R + 4, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 215, 0, 0.95)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      ctx.restore();
    },

    drawRedFace(ctx, R, piece) {
      const grad = ctx.createRadialGradient(0, -R * 0.35, 0, 0, 0, R);
      grad.addColorStop(0, '#ef4444');
      grad.addColorStop(1, '#991b1b');
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#fcd34d';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.font = `bold ${Math.floor(R * 1.05)}px KaiTi, STKaiti, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff7ed';
      ctx.fillText(pieceLabel(piece), 0, 0);
    },

    drawBlackFace(ctx, R, piece) {
      const grad = ctx.createRadialGradient(0, -R * 0.3, 0, 0, 0, R);
      grad.addColorStop(0, '#475569');
      grad.addColorStop(1, '#1e293b');
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.font = `bold ${Math.floor(R * 1.05)}px KaiTi, STKaiti, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(pieceLabel(piece), 0, 0);
    },

    drawEnemyBack(ctx, R) {
      const grad = ctx.createLinearGradient(-R, -R, R, R);
      grad.addColorStop(0, '#334155');
      grad.addColorStop(1, '#0f172a');
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = `bold ${Math.floor(R * 0.85)}px KaiTi, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(SC.t ? SC.t('badge.back') : '背', 0, 0);
    },

    /** 右上角明暗徽标 */
    drawBadge(ctx, R, revealed) {
      const bx = R * 0.62;
      const by = -R * 0.62;
      const bw = R * 0.52;
      const bh = R * 0.36;
      const text = SC.t ? SC.t(revealed ? 'badge.open' : 'badge.hidden') : (revealed ? '明' : '暗');

      ctx.beginPath();
      ctx.rect(bx - bw / 2, by - bh / 2, bw, bh);
      if (revealed) {
        ctx.fillStyle = '#ca8a04';
      } else {
        ctx.fillStyle = '#1e3a5f';
      }
      ctx.fill();
      ctx.strokeStyle = revealed ? '#fde047' : '#475569';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = `bold ${Math.floor(R * 0.32)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = revealed ? '#fef9c3' : '#cbd5e1';
      ctx.fillText(text, bx, by + 1);
    },
  };

  SC.PieceArt = PieceArt;
})(window.ShadowChess);
