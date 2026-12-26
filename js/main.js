window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const {
    GameState, Renderer, AI, RuleEngine, PlayerManager,
    RED, BLACK, getRankTitle, getRankByTier, ACHIEVEMENTS,
  } = SC;

  const t = (key, vars) => SC.t(key, vars);

  const typeLabel = (type) => t('piece.' + type);

  const setupModeHint = (mode) => t('setup.hint' + mode.charAt(0).toUpperCase() + mode.slice(1));

  const setupModeLabel = (mode) => t('setup.' + mode);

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
        console.error(err);
        this.setAuthMsg(t('msg.pageError', { error: err.message }));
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
      if (!this.canvas) throw new Error(t('msg.missingCanvas'));
      this.game = new GameState();
      this.rules = new RuleEngine();
      this.ai = new AI();
      this.renderer = new Renderer(this.canvas, this.game);
      this.fillOpponentOptions();
      this.bindGameUI();
      SC.bindRulesModal?.();
      this.gameReady = true;
    }

    bindLandingUI() {
      const reg = document.getElementById('btn-register');
      const login = document.getElementById('btn-login');
      const input = document.getElementById('auth-username');

      if (!reg || !login) throw new Error(t('msg.missingAuth'));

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
        this.ai.setTier(this.game.opponentTier, this.game.playerLayoutHistory);
        this.updateAiComputeHint();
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
      if (mode === 'local') this.setMessage(t('msg.localTurn'));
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
      if (hint) hint.textContent = t(local ? 'settings.localHint' : 'settings.aiHint');
      const redLabel = document.getElementById('casualties-label-red');
      const blackLabel = document.getElementById('casualties-label-black');
      if (redLabel) redLabel.textContent = local ? t('casualties.red') : t('casualties.mine');
      if (blackLabel) blackLabel.textContent = local ? t('casualties.black') : t('casualties.enemy');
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
        btn.textContent = loading ? t('landing.registering') : t('landing.register');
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
        this.setAuthMsg(t('msg.enterFail', { error: err.message }));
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
        this.setAuthMsg(t('msg.needName'));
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
        this.setAuthMsg(t('msg.registerFail', { error: err.message }));
      } finally {
        this.setRegisterLoading(false);
      }
    }

    login() {
      const name = this.getUsername();
      if (!name) {
        this.setAuthMsg(t('msg.needName'));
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
        this.setAuthMsg(t('msg.loginFail', { error: err.message }));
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
      document.getElementById('player-record').textContent = t('player.record', {
        wins: p.totalWins,
        losses: p.totalLosses,
        streak: p.winStreak,
      });
      this.setSetupMode(p.layoutMode || 'last');
      document.getElementById('opponent-tier').value = String(SC.nearestAiTier(p.opponentTier || p.tier));
      this.updateAiComputeHint();
      const matchMode = p.matchMode === 'local' ? 'local' : 'ai';
      document.querySelectorAll('input[name="match-mode"]').forEach((el) => {
        el.checked = el.value === matchMode;
      });
      this.syncMatchModeUI();

      const promo = SC.promotionRequirement(p.tier);
      document.getElementById('promo-hint').textContent = t('player.promo', {
        streak: promo.streak,
        cumulative: promo.cumulative,
        points: promo.minPoints,
      });

      this.renderAchievements(p);
    }

    renderAchievements(p) {
      const el = document.getElementById('achievements-list');
      el.innerHTML = '';
      const all = Object.values(ACHIEVEMENTS);
      all.forEach((a) => {
        const li = document.createElement('li');
        li.className = p.achievements.includes(a.id) ? 'unlocked' : 'locked';
        li.title = SC.getAchievementDesc(a.id);
        const title = SC.getAchievementTitle(a.id);
        li.textContent = p.achievements.includes(a.id) ? `✓ ${title}` : `○ ${title}`;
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
          empty.textContent = inPlay ? t('casualties.empty') : '—';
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
              '<span class="casualty-chip-face" aria-hidden="true">' + t('badge.back') + '</span>' +
              '<span class="casualty-chip-badge">' + t('badge.hidden') + '</span>';
            chip.title = t('casualties.hiddenTitle');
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
      if (hint) hint.textContent = setupModeHint(mode) || '';
      const confirmBtn = document.getElementById('btn-confirm-start');
      if (confirmBtn && this.game) {
        confirmBtn.disabled = manual && this.game.setupPool.length > 0;
      }
    }

    applySetupMode(mode) {
      const p = this.players.current();
      if (!p || !this.game) return;

      const resolved = mode === 'standard' ? 'classic' : mode;
      const opponentTier = SC.nearestAiTier(parseInt(document.getElementById('opponent-tier').value, 10) || p.opponentTier || 8);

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
        this.setMessage(t('msg.manualStart'));
      } else if (this.game.setupPool.length === 0) {
        this.setMessage(t('msg.loadedConfirm', { mode: setupModeLabel(resolved) }));
      } else {
        this.setMessage(t('msg.loaded', { mode: setupModeLabel(resolved) }));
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
        btn.textContent = `${typeLabel(type)} ×${counts[type]}`;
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
          this.setMessage(t('msg.comboActive'));
          return;
        }
        this.afterHumanMove();
      }
    }

    afterHumanMove() {
      if (!this.isLocalMatch()) this.runAI();
      else if (this.game.turn === BLACK) {
        this.setMessage(t('msg.passBlack'));
      } else {
        this.setMessage(t('msg.playRed'));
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
        this.setMessage(t('msg.swapHint'));
        return;
      }

      if (existing && existing.color === RED && !this.selectedPoolType) {
        this.game.removeSetupPiece(pos.row, pos.col);
        this.renderPool();
        this.updateSetupPanel('manual');
        this.refreshView();
        this.setMessage(t('msg.pickedUp'));
        return;
      }

      const type = this.selectedPoolType;
      if (!type) {
        this.setMessage(t('msg.needPool'));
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
        this.setMessage(t('msg.needHidden'));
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
          this.setMessage(t('msg.revealChoice', { left }));
          this.game.revealMode = false;
          document.getElementById('btn-reveal').classList.remove('active');
          return;
        }
        if (result.revealCombo) {
          this.showComboChoice(false);
          this.setMessage(t('msg.comboLeft', { left: this.game.getRevealComboLeft(side) }));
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
      this.setMessage(t('msg.comboLeft', { left: this.game.getRevealComboLeft(this.game.turn) }));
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
      const sideLabel = this.game.turn === RED ? t('status.red') : t('status.black');
      const comboLeft = this.game.getRevealComboLeft(this.game.turn);
      const comboHint = comboLeft > 0 ? t('msg.comboRemain', { left: comboLeft }) : t('msg.comboUsed');
      this.setMessage(this.game.revealMode ? t('msg.revealMode', { side: sideLabel, combo: comboHint }) : '');
    }

    finishSetup() {
      const p = this.players.current();
      this.game.playerLayoutHistory = p?.layoutHistory || [];
      const opponentTier = SC.nearestAiTier(parseInt(document.getElementById('opponent-tier').value, 10) || p?.opponentTier || 8);
      this.game.opponentTier = opponentTier;
      this.ai.setTier(opponentTier, this.game.playerLayoutHistory);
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
        this.setMessage(t('msg.localStart'));
      } else {
        this.setMessage(t('msg.vsAi', { rank: getRankTitle(this.game.opponentTier) }));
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
      this.setMessage(t('msg.aiThinking', { rank: aiTitle }));
      setTimeout(() => {
        const move = this.ai.chooseMove(this.game);
        let gameOver = false;
        if (move) {
          const flipBefore = move.reveal;
          const result = this.game.applyMove(move.from, move.to);
          if (flipBefore && this.game.lastFlip) {
            this.renderer.triggerFlip(this.game.lastFlip.row, this.game.lastFlip.col);
          }
          this.updateStatus();
          this.refreshView();
          gameOver = !!result.gameOver;
          if (gameOver) this.onGameOver(result);
        }
        this.aiThinking = false;
        if (!gameOver) this.showAiCompute();
      }, 400 + this.ai.level * 80);
    }

    updateAiComputeHint() {
      const el = document.getElementById('ai-compute-hint');
      if (!el) return;
      const tier = parseInt(document.getElementById('opponent-tier').value, 10) || 8;
      const profile = SC.getAiProfile(tier);
      el.textContent = t('settings.computeProfile', {
        rank: getRankTitle(tier),
        depth: profile.depth,
        time: profile.timeMs,
        worlds: profile.worlds,
      });
    }

    showAiCompute() {
      const search = this.ai && this.ai.lastSearch;
      if (!search || this.isLocalMatch()) return;
      const nps = search.ms > 0 ? Math.round(search.nodes * 1000 / search.ms) : search.nodes;
      this.setMessage(t('msg.compute', {
        depth: search.depth,
        target: search.targetDepth,
        nodes: search.nodes,
        ms: search.ms,
        nps,
      }));
    }

    onGameOver(result) {
      const p = this.players.current();
      if (!p) return;

      let msg = '';
      if (this.isLocalMatch()) {
        msg = result.winner === RED ? t('status.endRed') : t('status.endBlack');
        this.setMessage(msg);
        return;
      }

      if (result.winner === RED) {
        const stats = this.game.stats;
        const r = this.players.recordWin(p.id, this.game.opponentTier, stats);
        msg = t('msg.winPoints', { points: r.pointsGained });
        r.events.forEach((ev) => {
          if (ev.type === 'promote') msg += t('msg.promote', { title: ev.title });
          if (ev.type === 'achievement') msg += t('msg.achievement', { title: ev.title });
        });
      } else {
        const r = this.players.recordLoss(p.id, this.game.opponentTier);
        msg = t('msg.losePoints', { points: r.pointsLost });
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
        el.textContent = local ? t('status.setupLocal') : t('status.setup');
      } else if (game.status === 'ended') {
        if (local) {
          el.textContent = game.winner === RED ? t('status.endRed') : t('status.endBlack');
        } else {
          el.textContent =
            game.winner === RED
              ? t('status.winAi', { rank: opp })
              : t('status.loseAi', { rank: opp });
        }
      } else if (game.turn === RED) {
        const comboHint = game.pendingRevealMove ? t('status.combo') : '';
        el.textContent = game.revealMode
          ? t('status.redReveal', { combo: comboHint })
          : t(local ? 'status.redTurnLocal' : 'status.redTurn', { combo: comboHint });
      } else {
        const comboHint = game.pendingRevealMove ? t('status.combo') : '';
        el.textContent = game.revealMode
          ? (local ? t('status.blackRevealLocal', { combo: comboHint }) : t('status.blackRevealAi', { rank: opp, combo: comboHint }))
          : (local ? t('status.blackTurnLocal', { combo: comboHint }) : t('status.blackTurn', { rank: opp, combo: comboHint }));
      }

      document.getElementById('turn-badge').textContent =
        game.phase === 'setup' ? t('status.badgeSetup') : game.turn === RED ? t('status.red') : t('status.black');
      document.getElementById('turn-badge').className =
        'turn-badge ' + (game.turn === RED ? 'red' : 'black');
    }

    fillOpponentOptions() {
      const select = document.getElementById('opponent-tier');
      if (!select) return;
      const current = select.value;
      select.innerHTML = '';
      SC.AI_OPPONENTS.forEach((tier) => {
        const option = document.createElement('option');
        option.value = String(tier);
        option.textContent = getRankTitle(tier);
        select.appendChild(option);
      });
      if (current) select.value = current;
    }

    onLocaleChange() {
      this.fillOpponentOptions();
      if (SC.drawDemoBoard) SC.drawDemoBoard();
      if (!this.players.current()) return;
      this.syncPlayerUI();
      if (!this.game) return;
      this.updateSetupPanel(this.getSetupMode());
      this.renderPool();
      this.updateStatus();
      this.updateAiComputeHint();
      this.refreshView();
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
      await SC.initI18n?.();
      await SC.initStorage?.();
      window.app = new App();
      document.addEventListener('localechange', () => {
        if (window.app) window.app.onLocaleChange();
      });
    } catch (err) {
      console.error(err);
      const msg = document.getElementById('auth-msg');
      if (msg) msg.textContent = (SC.t ? SC.t('msg.bootFail') : '启动失败，请用本地服务器打开: npx serve .');
    }
  });
})(window.ShadowChess);
