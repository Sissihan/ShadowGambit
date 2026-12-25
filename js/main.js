window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const {
    GameState, Renderer, AI, RuleEngine, PlayerManager,
    RED, BLACK, getRankTitle, getRankByTier, ACHIEVEMENTS,
  } = SC;

  const TYPE_LABELS = {
    k: '帅', a: '仕', b: '相', n: '马', r: '车', c: '炮', p: '兵',
  };

  const SETUP_MODE_HINTS = {
    last: '加载上次保存的自定义布局',
    random: '16 枚棋子随机打乱，炮/兵卒可放己方半场任意空位',
    classic: '传统象棋标准开局位置',
    manual: '炮/兵卒可放己方半场任意空位；大子限底线两行',
  };

  const SETUP_MODE_LABELS = {
    last: '上次布阵',
    random: '随机布阵',
    classic: '经典布阵',
    manual: '人工布阵',
  };

  const MATCH_MODE_HINTS = {
    ai: '与电脑 AI 对战，积分与段位计入档案',
    local: '同一设备双人轮流走棋，不计入积分与段位',
  };

  class App {
    constructor() {
      this.players = new PlayerManager();
      this.game = null;
      this.rules = null;
      this.ai = null;
      this.renderer = null;
      this.canvas = null;
      this.selected = null;
      this.selectedPoolType = null;
      this.setupSwapFrom = null;
      this.aiThinking = false;
      this.gameReady = false;

      try {
        this.initHealthWarning();
      } catch (err) {
        console.error('影棋初始化失败:', err);
        this.setAuthMsg('页面加载异常: ' + err.message);
      }
    }

    initHealthWarning() {
      const overlay = document.getElementById('health-warning');
      if (!overlay || sessionStorage.getItem('health-warning-accepted') === '1') {
        overlay?.classList.add('hidden');
        this.boot();
        return;
      }
      overlay.classList.remove('hidden');
      document.getElementById('btn-health-enter')?.addEventListener('click', () => {
        sessionStorage.setItem('health-warning-accepted', '1');
        overlay.classList.add('hidden');
        this.boot();
      });
    }

    boot() {
      this.bindLandingUI();
      if (SC.drawDemoBoard) SC.drawDemoBoard();
      this.checkAuth();
    }

    initGameEngine() {
      if (this.gameReady) return;
      this.canvas = document.getElementById('board');
      if (!this.canvas) throw new Error('找不到棋盘 canvas');
      this.game = new GameState();
      this.rules = new RuleEngine();
      this.ai = new AI();
      this.renderer = new Renderer(this.canvas, this.game);
      this.bindGameUI();
      SC.bindRulesModal?.();
      this.gameReady = true;
    }

    bindLandingUI() {
      const reg = document.getElementById('btn-register');
      const login = document.getElementById('btn-login');
      const input = document.getElementById('auth-username');

      if (!reg || !login) throw new Error('找不到注册/登录按钮');

      SC.bindRulesModal?.();

      reg.addEventListener('click', (e) => {
        e.preventDefault();
        this.register();
      });
      login.addEventListener('click', (e) => {
        e.preventDefault();
        this.login();
      });
      input?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.register();
        }
      });
    }

    bindGameUI() {
      this.canvas.addEventListener('click', (e) => this.onBoardClick(e));
      document.getElementById('btn-undo').addEventListener('click', () => this.undo());
      document.getElementById('btn-new-game').addEventListener('click', () => this.startNewGame());
      document.getElementById('btn-new-game-mobile')?.addEventListener('click', () => this.startNewGame());
      document.getElementById('btn-confirm-start').addEventListener('click', () => this.finishSetup());
      document.getElementById('btn-autofill').addEventListener('click', () => this.autoFill());
      document.getElementById('btn-reveal').addEventListener('click', () => this.toggleRevealMode());
      document.getElementById('btn-reveal-combo')?.addEventListener('click', () => this.confirmRevealCombo());
      document.getElementById('btn-end-turn')?.addEventListener('click', () => this.declineRevealCombo());
      document.getElementById('btn-logout').addEventListener('click', () => this.logout());
      document.querySelectorAll('input[name="setup-mode"]').forEach((el) => {
        el.addEventListener('change', () => {
          if (el.checked && this.game?.phase === 'setup') this.applySetupMode(el.value);
        });
      });
      document.getElementById('opponent-tier').addEventListener('change', (e) => {
        this.game.opponentTier = parseInt(e.target.value, 10);
        if (this.game.phase === 'setup') {
          this.game.previewBlackSetup(this.game.opponentTier, this.game.playerLayoutHistory);
          this.refreshView();
        }
      });
      document.querySelectorAll('input[name="match-mode"]').forEach((el) => {
        el.addEventListener('change', () => {
          if (!el.checked) return;
          this.onMatchModeChange(el.value);
        });
      });
    }

    getMatchMode() {
      const checked = document.querySelector('input[name="match-mode"]:checked');
      return checked?.value === 'local' ? 'local' : 'ai';
    }

    isLocalMatch() {
      return (this.game?.matchMode || this.getMatchMode()) === 'local';
    }

    onMatchModeChange(mode) {
      const p = this.players.current();
      if (p) this.players.update(p.id, { matchMode: mode });
      if (this.game) this.game.matchMode = mode;
      this.syncMatchModeUI();
      if (this.game?.phase === 'setup') {
        this.applySetupMode(this.getSetupMode());
      } else {
        this.updateStatus();
      }
    }

    syncMatchModeUI() {
      const local = this.getMatchMode() === 'local';
      document.getElementById('ai-tier-block')?.classList.toggle('hidden', local);
      document.getElementById('game-wrap')?.classList.toggle('match-local', local);
      const hint = document.getElementById('match-mode-hint');
      if (hint) hint.textContent = MATCH_MODE_HINTS[local ? 'local' : 'ai'];
      const redLabel = document.getElementById('casualties-label-red');
      const blackLabel = document.getElementById('casualties-label-black');
      if (redLabel) redLabel.textContent = local ? '红方损失' : '我方损失';
      if (blackLabel) blackLabel.textContent = local ? '黑方损失' : '敌方损失';
    }

    getSetupMode() {
      const checked = document.querySelector('input[name="setup-mode"]:checked');
      const mode = checked?.value || 'last';
      return mode === 'standard' ? 'classic' : mode;
    }

    setSetupMode(mode) {
      const resolved = mode === 'standard' ? 'classic' : mode;
      document.querySelectorAll('input[name="setup-mode"]').forEach((el) => {
        el.checked = el.value === resolved;
      });
    }

    getUsername() {
      const el = document.getElementById('auth-username');
      return (el?.value || '').replace(/^undefined/i, '').trim();
    }

    setRegisterLoading(loading) {
      const btn = document.getElementById('btn-register');
      if (btn) {
        btn.disabled = loading;
        btn.textContent = loading ? '注册中…' : '注册入局';
      }
    }

    checkAuth() {
      const p = this.players.current();
      if (!p) {
        this.showLanding(true);
      } else {
        this.enterGame();
      }
    }

    enterGame() {
      try {
        this.initGameEngine();
        this.showLanding(false);
        this.syncPlayerUI();
        this.startNewGame();
      } catch (err) {
        console.error(err);
        this.setAuthMsg('进入游戏失败: ' + err.message);
        this.showLanding(true);
      }
    }

    showLanding(show) {
      const landing = document.getElementById('landing');
      const gameWrap = document.getElementById('game-wrap');
      if (landing) landing.classList.toggle('hidden', !show);
      if (gameWrap) {
        gameWrap.classList.toggle('hidden', show);
        gameWrap.style.display = show ? 'none' : 'block';
      }
      if (show && SC.drawDemoBoard) SC.drawDemoBoard();
    }

    register() {
      const name = this.getUsername();
      if (!name) {
        this.setAuthMsg('请输入棋手名');
        document.getElementById('auth-username')?.focus();
        return;
      }
      this.setRegisterLoading(true);
      try {
        const res = this.players.createPlayer(name);
        if (!res.ok) {
          this.setAuthMsg(res.msg);
          return;
        }
        this.setAuthMsg('');
        this.enterGame();
      } catch (err) {
        console.error(err);
        this.setAuthMsg('注册失败: ' + err.message);
      } finally {
        this.setRegisterLoading(false);
      }
    }

    login() {
      const name = this.getUsername();
      if (!name) {
        this.setAuthMsg('请输入棋手名');
        return;
      }
      try {
        const res = this.players.loginByName(name);
        if (!res.ok) {
          this.setAuthMsg(res.msg);
          return;
        }
        this.setAuthMsg('');
        this.enterGame();
      } catch (err) {
        console.error(err);
        this.setAuthMsg('登录失败: ' + err.message);
      }
    }

    logout() {
      this.players.logout();
      this.showLanding(true);
      document.getElementById('auth-username').value = '';
    }

    setAuthMsg(msg) {
      document.getElementById('auth-msg').textContent = msg || '';
    }

    syncPlayerUI() {
      const p = this.players.current();
      if (!p) return;

      document.getElementById('player-name').textContent = p.username;
      const avatar = document.getElementById('player-avatar');
      if (avatar) avatar.textContent = (p.username || '—').slice(0, 1);
      document.getElementById('player-rank').textContent = getRankTitle(p.tier);
      document.getElementById('player-points').textContent = p.points;
      document.getElementById('player-record').textContent = `${p.totalWins}胜 ${p.totalLosses}负 · ${p.winStreak}连胜`;
      this.setSetupMode(p.layoutMode || 'last');
      document.getElementById('opponent-tier').value = String(p.opponentTier || p.tier);
      const matchMode = p.matchMode === 'local' ? 'local' : 'ai';
      document.querySelectorAll('input[name="match-mode"]').forEach((el) => {
        el.checked = el.value === matchMode;
      });
      this.syncMatchModeUI();

      const promo = SC.promotionRequirement(p.tier);
      document.getElementById('promo-hint').textContent =
        `晋升：${promo.streak}连胜 或 累计${promo.cumulative}胜（积分≥${promo.minPoints}）`;

      this.renderAchievements(p);
    }

    renderAchievements(p) {
      const el = document.getElementById('achievements-list');
      el.innerHTML = '';
      const all = Object.values(ACHIEVEMENTS);
      all.forEach((a) => {
        const li = document.createElement('li');
        li.className = p.achievements.includes(a.id) ? 'unlocked' : 'locked';
        li.title = a.desc;
        li.textContent = p.achievements.includes(a.id) ? `✓ ${a.title}` : `○ ${a.title}`;
        el.appendChild(li);
      });
    }

    refreshView() {
      this.renderer?.draw();
      this.renderCasualties();
    }

    renderCasualties() {
      const redEl = document.getElementById('casualties-red');
      const blackEl = document.getElementById('casualties-black');
      const panel = document.querySelector('.panel-casualties');
      if (!redEl || !blackEl || !this.game) return;

      const inPlay = this.game.phase === 'playing' || this.game.status === 'ended';
      if (panel) panel.classList.toggle('hidden', this.game.phase === 'setup');

      const fillList = (el, list) => {
        el.innerHTML = '';
        if (!inPlay || list.length === 0) {
          const empty = document.createElement('span');
          empty.className = 'casualties-empty';
          empty.textContent = inPlay ? '暂无' : '—';
          el.appendChild(empty);
          return;
        }
        list.forEach((entry) => {
          const chip = document.createElement('span');
          const sideClass = entry.color === RED ? 'red' : 'black';
          chip.className = `casualty-chip casualty-${sideClass}`;
          const label = SC.casualtyLabel(entry);
          if (label === null) {
            chip.classList.add('casualty-unknown');
            chip.innerHTML =
              '<span class="casualty-chip-face" aria-hidden="true">背</span>' +
              '<span class="casualty-chip-badge">暗</span>';
            chip.title = '被吃时仍为暗子';
          } else {
            chip.textContent = label;
          }
          el.appendChild(chip);
        });
      };

      fillList(redEl, this.game.casualties?.red || []);
      fillList(blackEl, this.game.casualties?.black || []);
    }

    updateSetupPanel(mode) {
      const manual = mode === 'manual';
      document.getElementById('setup-panel').classList.toggle('hidden', !manual);
      const hint = document.getElementById('setup-mode-hint');
      if (hint) hint.textContent = SETUP_MODE_HINTS[mode] || '';
      const confirmBtn = document.getElementById('btn-confirm-start');
      if (confirmBtn && this.game) {
        confirmBtn.disabled = manual && this.game.setupPool.length > 0;
      }
    }

    applySetupMode(mode) {
      const p = this.players.current();
      if (!p || !this.game) return;

      const resolved = mode === 'standard' ? 'classic' : mode;
      const opponentTier = parseInt(document.getElementById('opponent-tier').value, 10) || p.opponentTier || 8;

      this.selected = null;
      this.setupSwapFrom = null;
      this.selectedPoolType = null;
      this.game.revealMode = false;

      this.game.opponentTier = opponentTier;
      this.game.matchMode = this.getMatchMode();
      this.game.playerLayoutHistory = p.layoutHistory || [];
      this.game.layoutMode = resolved;

      this.ai.setTier(opponentTier, p.layoutHistory || []);

      if (resolved === 'manual') {
        this.game.reset();
        this.game.opponentTier = opponentTier;
        this.game.playerLayoutHistory = p.layoutHistory || [];
        this.game.layoutMode = resolved;
      } else {
        this.game.loadLayoutMode(resolved, p.savedLayout);
        this.game.opponentTier = opponentTier;
        this.game.playerLayoutHistory = p.layoutHistory || [];
      }

      this.game.previewBlackSetup(opponentTier, p.layoutHistory || []);
      this.players.update(p.id, { layoutMode: resolved, opponentTier, matchMode: this.getMatchMode() });

      this.updateSetupPanel(resolved);
      this.renderPool();
      this.updateStatus();
      this.renderer.clearSelection();
      this.refreshView();

      if (resolved === 'manual') {
        this.setMessage('人工布阵：从棋子池放置，或点击底线两子交换');
      } else if (this.game.setupPool.length === 0) {
        this.setMessage(`已加载${SETUP_MODE_LABELS[resolved]}，点击「确认开局」开始`);
      } else {
        this.setMessage(`已加载${SETUP_MODE_LABELS[resolved]}`);
      }
    }

    startNewGame() {
      const p = this.players.current();
      if (!p) return;
      this.applySetupMode(this.getSetupMode());
      document.getElementById('btn-reveal').disabled = true;
      document.getElementById('btn-reveal').classList.remove('active');
      this.showComboChoice(false);
    }

    renderPool() {
      const pool = document.getElementById('piece-pool');
      if (!pool) return;
      pool.innerHTML = '';
      const counts = {};
      this.game.setupPool.forEach((t) => {
        counts[t] = (counts[t] || 0) + 1;
      });
      Object.keys(counts).forEach((type) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pool-piece' + (this.selectedPoolType === type ? ' selected' : '');
        btn.textContent = `${TYPE_LABELS[type]} ×${counts[type]}`;
        btn.addEventListener('click', () => {
          this.selectedPoolType = this.selectedPoolType === type ? null : type;
          this.renderPool();
        });
        pool.appendChild(btn);
      });
    }

    onBoardClick(e) {
      if (this.aiThinking) return;
      const pos = this.renderer.eventToBoard(e);
      if (!pos) return;

      if (this.game.phase === 'setup') {
        this.handleSetupClick(pos);
        return;
      }

      if (this.game.status !== 'playing') return;

      const side = this.game.turn;

      if (this.game.revealMode) {
        this.doReveal(pos);
        return;
      }

      const piece = this.game.board.get(pos.row, pos.col);

      if (!this.selected) {
        if (piece && piece.color === side) {
          this.selected = pos;
          const moves = this.rules.getLegalMoves(this.game.board, side)
            .filter((m) => m.from.row === pos.row && m.from.col === pos.col)
            .map((m) => m.to);
          this.renderer.setSelection(pos, moves);
        }
        return;
      }

      if (piece && piece.color === side && (pos.row !== this.selected.row || pos.col !== this.selected.col)) {
        this.selected = pos;
        const moves = this.rules.getLegalMoves(this.game.board, side)
          .filter((m) => m.from.row === pos.row && m.from.col === pos.col)
          .map((m) => m.to);
        this.renderer.setSelection(pos, moves);
        return;
      }

      if (pos.row === this.selected.row && pos.col === this.selected.col) {
        this.selected = null;
        this.renderer.clearSelection();
        return;
      }

      const result = this.game.applyMove(this.selected, pos);
      if (result.ok) {
        if (this.game.lastFlip) this.renderer.triggerFlip(this.game.lastFlip.row, this.game.lastFlip.col);
        this.selected = null;
        this.renderer.clearSelection();
        this.updateStatus();
        this.refreshView();
        if (result.gameOver) {
          this.onGameOver(result);
          return;
        }
        if (result.revealComboActive) {
          this.showComboChoice(false);
          this.setMessage('亮阵连击生效！请继续行棋');
          return;
        }
        this.afterHumanMove();
      }
    }

    afterHumanMove() {
      if (!this.isLocalMatch()) this.runAI();
      else if (this.game.turn === BLACK) {
        this.setMessage('请传递设备给执黑方');
      } else {
        this.setMessage('请执红方走棋');
      }
    }

    handleSetupClick(pos) {
      if (this.getSetupMode() !== 'manual') return;

      const existing = this.game.board.get(pos.row, pos.col);

      if (this.setupSwapFrom) {
        const from = this.setupSwapFrom;
        if (from.row === pos.row && from.col === pos.col) {
          this.setupSwapFrom = null;
          this.renderer.clearSelection();
          return;
        }
        if (existing && existing.color === RED) {
          const res = this.game.swapRedPieces(from, pos);
          this.setupSwapFrom = null;
          this.renderer.clearSelection();
          if (!res.ok) this.setMessage(res.msg);
          else this.refreshView();
          return;
        }
      }

      if (existing && existing.color === RED && SC.RED_MAJOR_ROWS.includes(pos.row)) {
        this.setupSwapFrom = pos;
        this.renderer.setSelection(pos, []);
        this.setMessage('已选中，再点击另一枚底线棋子交换');
        return;
      }

      if (existing && existing.color === RED && !this.selectedPoolType) {
        this.game.removeSetupPiece(pos.row, pos.col);
        this.renderPool();
        this.updateSetupPanel('manual');
        this.refreshView();
        this.setMessage('已收回棋子，可重新摆放');
        return;
      }

      const type = this.selectedPoolType;
      if (!type) {
        this.setMessage('请先从棋子池选择要摆放的棋子，或点击已放棋子收回');
        return;
      }

      const res = this.game.placeSetupPiece(pos.row, pos.col, type);
      if (res.ok) {
        this.selectedPoolType = null;
        this.setupSwapFrom = null;
        this.renderPool();
        this.updateSetupPanel('manual');
        this.refreshView();
      } else {
        this.setMessage(res.msg);
      }
    }

    doReveal(pos) {
      const side = this.game.turn;
      const piece = this.game.board.get(pos.row, pos.col);
      if (!piece || piece.color !== side || piece.revealed) {
        this.setMessage('请选择当前行棋方未亮的暗子');
        return;
      }
      const result = this.game.applyMove(pos, pos, { revealOnly: true, revealCombo: false });
      if (result.ok) {
        this.renderer.triggerFlip(pos.row, pos.col);
        this.updateStatus();
        this.refreshView();
        if (result.gameOver) {
          this.onGameOver(result);
          return;
        }
        if (result.awaitComboChoice) {
          this.showComboChoice(true);
          const left = this.game.getRevealComboLeft(side);
          this.setMessage(`亮阵成功！剩余 ${left} 次连击机会，请选择「连击行棋」或「结束回合」`);
          this.game.revealMode = false;
          document.getElementById('btn-reveal').classList.remove('active');
          return;
        }
        if (result.revealCombo) {
          this.showComboChoice(false);
          this.setMessage(`亮阵连击！剩余${this.game.getRevealComboLeft(side)}次，请继续行棋`);
          this.game.revealMode = false;
          document.getElementById('btn-reveal').classList.remove('active');
          return;
        }
        this.showComboChoice(false);
        this.game.revealMode = false;
        document.getElementById('btn-reveal').classList.remove('active');
        this.afterHumanMove();
      }
    }

    showComboChoice(show) {
      document.getElementById('btn-reveal-combo')?.classList.toggle('hidden', !show);
      document.getElementById('btn-end-turn')?.classList.toggle('hidden', !show);
    }

    confirmRevealCombo() {
      const result = this.game.confirmRevealCombo();
      if (!result.ok) {
        this.setMessage(result.msg);
        return;
      }
      this.showComboChoice(false);
      this.updateStatus();
      this.refreshView();
      this.setMessage(`亮阵连击！剩余${this.game.getRevealComboLeft(this.game.turn)}次，请继续行棋`);
    }

    declineRevealCombo() {
      const result = this.game.declineRevealCombo();
      if (!result.ok) {
        this.setMessage(result.msg);
        return;
      }
      this.showComboChoice(false);
      this.updateStatus();
      this.refreshView();
      if (result.gameOver) {
        this.onGameOver(result);
        return;
      }
      this.afterHumanMove();
    }

    toggleRevealMode() {
      if (this.game.phase !== 'playing' || this.game.status !== 'playing') return;
      this.game.revealMode = !this.game.revealMode;
      document.getElementById('btn-reveal').classList.toggle('active', this.game.revealMode);
      const sideLabel = this.game.turn === RED ? '红方' : '黑方';
      const comboLeft = this.game.getRevealComboLeft(this.game.turn);
      const comboHint = comboLeft > 0 ? `（剩余${comboLeft}次连击，亮阵后可选择继续行棋）` : '（连击已用完，亮阵后由对方行棋）';
      this.setMessage(this.game.revealMode ? `${sideLabel}亮阵模式：点击己方暗子将其翻开（消耗一步）${comboHint}` : '');
    }

    finishSetup() {
      const p = this.players.current();
      this.game.playerLayoutHistory = p?.layoutHistory || [];
      const res = this.game.finishSetup();
      if (!res.ok) {
        this.setMessage(res.msg);
        return;
      }

      if (p && res.layout) {
        this.players.saveLayout(p.id, res.layout, this.getSetupMode());
      }

      document.getElementById('setup-panel').classList.add('hidden');
      document.getElementById('btn-reveal').disabled = false;
      const confirmBtn = document.getElementById('btn-confirm-start');
      if (confirmBtn) confirmBtn.disabled = false;
      this.updateStatus();
      this.refreshView();
      if (this.isLocalMatch()) {
        this.setMessage('双人对阵：红方先手，请执红方走棋');
      } else {
        this.setMessage(`对战 ${getRankTitle(this.game.opponentTier)} 级 AI`);
      }
    }

    autoFill() {
      this.game.autoFillSetup();
      this.renderPool();
      this.updateSetupPanel('manual');
      this.refreshView();
    }

    runAI() {
      if (this.game.status !== 'playing' || this.game.turn !== BLACK) return;
      this.aiThinking = true;
      const aiTitle = getRankTitle(this.game.opponentTier);
      this.setMessage(`${aiTitle} AI 思考中…`);
      setTimeout(() => {
        const move = this.ai.chooseMove(this.game);
        if (move) {
          const flipBefore = move.reveal;
          const result = this.game.applyMove(move.from, move.to);
          if (flipBefore && this.game.lastFlip) {
            this.renderer.triggerFlip(this.game.lastFlip.row, this.game.lastFlip.col);
          }
          this.updateStatus();
          this.refreshView();
          if (result.gameOver) this.onGameOver(result);
        }
        this.aiThinking = false;
      }, 400 + this.ai.level * 80);
    }

    onGameOver(result) {
      const p = this.players.current();
      if (!p) return;

      let msg = '';
      if (this.isLocalMatch()) {
        msg = result.winner === RED ? '游戏结束：红方获胜' : '游戏结束：黑方获胜';
        this.setMessage(msg);
        return;
      }

      if (result.winner === RED) {
        const stats = this.game.stats;
        const r = this.players.recordWin(p.id, this.game.opponentTier, stats);
        msg = `胜利！+${r.pointsGained} 积分`;
        r.events.forEach((ev) => {
          if (ev.type === 'promote') msg += ` · 晋升「${ev.title}」`;
          if (ev.type === 'achievement') msg += ` · 解锁「${ev.title}」`;
        });
      } else {
        const r = this.players.recordLoss(p.id, this.game.opponentTier);
        msg = `失败… -${r.pointsLost} 积分`;
      }
      this.syncPlayerUI();
      this.setMessage(msg);
    }

    undo() {
      if (this.game.phase === 'setup') return;
      if (this.game.undo()) {
        if (!this.isLocalMatch() && this.game.turn === BLACK && this.game.status === 'playing') {
          this.game.undo();
        }
        this.selected = null;
        this.game.revealMode = false;
        document.getElementById('btn-reveal').classList.remove('active');
        this.showComboChoice(false);
        this.renderer.clearSelection();
        this.updateStatus();
        this.refreshView();
      }
    }

    updateStatus() {
      const el = document.getElementById('status-text');
      const { game } = this;
      const opp = getRankTitle(game.opponentTier);
      const local = game.matchMode === 'local';

      if (game.phase === 'setup') {
        el.textContent = local ? '布阵阶段 · 双人对阵' : '布阵阶段';
      } else if (game.status === 'ended') {
        if (local) {
          el.textContent = game.winner === RED ? '游戏结束：红方获胜' : '游戏结束：黑方获胜';
        } else {
          el.textContent =
            game.winner === RED
              ? `游戏结束：你击败了 ${opp} AI！`
              : `游戏结束：${opp} AI 获胜`;
        }
      } else if (game.turn === RED) {
        const comboHint = game.pendingRevealMove ? '【连击中】' : '';
        el.textContent = game.revealMode
          ? (local ? `红方走棋 · 亮阵模式${comboHint}` : `红方走棋 · 亮阵模式${comboHint}`)
          : (local ? `红方走棋（双人模式）${comboHint}` : `红方走棋（你的回合）${comboHint}`);
      } else {
        const comboHint = game.pendingRevealMove ? '【连击中】' : '';
        el.textContent = game.revealMode
          ? (local ? `黑方走棋 · 亮阵模式${comboHint}` : `${opp} AI · 亮阵模式${comboHint}`)
          : (local ? `黑方走棋（双人模式）${comboHint}` : `黑方走棋（${opp} AI）${comboHint}`);
      }

      document.getElementById('turn-badge').textContent =
        game.phase === 'setup' ? '布阵' : game.turn === RED ? '红方' : '黑方';
      document.getElementById('turn-badge').className =
        'turn-badge ' + (game.turn === RED ? 'red' : 'black');
    }

    setMessage(msg) {
      const el = document.getElementById('hint-text');
      if (el) el.textContent = msg || '';
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    try {
      if (window.Capacitor?.isNativePlatform?.()) {
        document.body.classList.add('native-mobile');
      }
      await SC.initStorage?.();
      window.app = new App();
    } catch (err) {
      console.error(err);
      const msg = document.getElementById('auth-msg');
      if (msg) msg.textContent = '启动失败，请用本地服务器打开: npx serve .';
    }
  });
})(window.ShadowChess);
