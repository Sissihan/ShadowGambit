window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const { PieceArt, makePiece, RED, BLACK } = SC;

  function drawDemoBoard() {
    const canvas = document.getElementById('demo-board');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    ctx.fillStyle = '#0c1220';
    ctx.fillRect(0, 0, W, H);

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(88, 28, 135, 0.25)');
    grad.addColorStop(0.45, 'rgba(0,0,0,0)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(220, 38, 38, 0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(16, 16, W - 32, H - 32);

    ctx.fillStyle = 'rgba(148,163,184,0.5)';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(SC.t ? SC.t('demo.river') : '— 楚河汉界 —', W / 2, H / 2 + 4);

    const R = 28;
    const samples = [
      { x: 70, y: 70, piece: makePiece(BLACK, 'n', false) },
      { x: 170, y: 55, piece: makePiece(BLACK, 'r', false) },
      { x: 270, y: 70, piece: makePiece(BLACK, 'c', true) },
      { x: 120, y: 190, piece: makePiece(RED, 'k', false) },
      { x: 220, y: 190, piece: makePiece(RED, 'r', true) },
      { x: 70, y: 310, piece: makePiece(RED, 'p', false) },
      { x: 170, y: 330, piece: makePiece(RED, 'n', true) },
      { x: 270, y: 310, piece: makePiece(BLACK, 'k', true) },
    ];

    ctx.fillStyle = 'rgba(147,51,234,0.15)';
    ctx.fillRect(16, 16, W - 32, H / 2 - 24);
    ctx.fillStyle = 'rgba(239,68,68,0.08)';
    ctx.fillRect(16, H / 2 + 8, W - 32, H / 2 - 24);

    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#a78bfa';
    ctx.textAlign = 'left';
    ctx.fillText(SC.t ? SC.t('demo.enemy') : '敌方暗雾区', 24, 32);
    ctx.fillStyle = '#fca5a5';
    ctx.fillText(SC.t ? SC.t('demo.home') : '己方阵地', 24, H / 2 + 28);

    samples.forEach(({ x, y, piece }) => {
      PieceArt.draw(ctx, piece, x, y, R, { setupPhase: false });
    });

      ctx.fillStyle = 'rgba(251,191,36,0.85)';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(SC.t ? SC.t('demo.legend') : '↑ 己方见字+角标 / 敌方见背+角标', W / 2, H - 12);
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (SC.i18n && SC.i18n.ready) drawDemoBoard();
  });
  document.addEventListener('localechange', drawDemoBoard);
  SC.drawDemoBoard = drawDemoBoard;
})(window.ShadowChess);
