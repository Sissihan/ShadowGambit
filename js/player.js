window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const STORAGE_KEY = 'yingqi_players_v1';
  const CURRENT_KEY = 'yingqi_current_player_v1';

  const memoryStore = {};
  let fileEntries = null;
  let persistTimer = null;

  function flushFileEntries() {
    if (!fileEntries) return;
    const payload = { ...fileEntries };
    fetch('/api/player-data', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }

  function schedulePersist() {
    if (!fileEntries) return;
    clearTimeout(persistTimer);
    persistTimer = setTimeout(flushFileEntries, 250);
  }

  SC.storage = {
    _fileMode: false,
    get(key) {
      if (fileEntries) return fileEntries[key] ?? null;
      try {
        return localStorage.getItem(key);
      } catch {
        return memoryStore[key] ?? null;
      }
    },
    set(key, val) {
      if (fileEntries) {
        fileEntries[key] = val;
        schedulePersist();
        return;
      }
      try {
        localStorage.setItem(key, val);
      } catch {
        memoryStore[key] = val;
      }
    },
    remove(key) {
      if (fileEntries) {
        delete fileEntries[key];
        schedulePersist();
        return;
      }
      try {
        localStorage.removeItem(key);
      } catch {
        delete memoryStore[key];
      }
    },
  };

  /** exe 模式下从本地 JSON 载入；浏览器开发模式回退 localStorage */
  SC.initStorage = async () => {
    try {
      const res = await fetch('/api/player-data');
      if (!res.ok) return;
      const data = await res.json();
      fileEntries = data && typeof data === 'object' ? { ...data } : {};
      SC.storage._fileMode = true;
    } catch {
      /* 无 API：npx serve 等开发环境 */
    }
  };

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  class PlayerManager {
    constructor() {
      this.players = this.loadAll();
      this.currentId = SC.storage.get(CURRENT_KEY);
    }

    loadAll() {
      try {
        const raw = SC.storage.get(STORAGE_KEY);
        return raw ? JSON.parse(raw) : {};
      } catch {
        return {};
      }
    }

    saveAll() {
      SC.storage.set(STORAGE_KEY, JSON.stringify(this.players));
    }

    createPlayer(username) {
      const name = String(username || '').trim();
      if (!name) return { ok: false, msg: SC.t('msg.needName') };
      if (this.findByName(name)) return { ok: false, msg: SC.t('msg.nameTaken') };

      const id = `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const player = {
        id,
        username: name,
        tier: 8,
        points: 0,
        totalWins: 0,
        totalLosses: 0,
        winStreak: 0,
        promoStreak: 0,
        promoWins: 0,
        layoutMode: 'last',
        savedLayout: null,
        layoutHistory: [],
        achievements: [],
        opponentTier: 8,
        matchMode: 'ai',
        createdAt: Date.now(),
      };
      this.players[id] = player;
      this.saveAll();
      this.login(id);
      return { ok: true, player };
    }

    findByName(name) {
      return Object.values(this.players).find((p) => p.username === name) || null;
    }

    login(id) {
      if (!this.players[id]) return false;
      this.currentId = id;
      SC.storage.set(CURRENT_KEY, id);
      return true;
    }

    loginByName(name) {
      const trimmed = String(name || '').trim();
      const p = this.findByName(trimmed);
      if (!p) return { ok: false, msg: SC.t('msg.noPlayer') };
      this.login(p.id);
      return { ok: true, player: p };
    }

    logout() {
      this.currentId = null;
      SC.storage.remove(CURRENT_KEY);
    }

    current() {
      return this.currentId ? this.players[this.currentId] : null;
    }

    update(id, patch) {
      const p = this.players[id];
      if (!p) return null;
      Object.assign(p, patch);
      this.saveAll();
      return p;
    }

    recordWin(playerId, aiTier, gameStats) {
      const p = this.players[playerId];
      if (!p) return null;
      const rank = SC.getRankByTier(aiTier);
      p.totalWins++;
      p.winStreak++;
      p.promoStreak++;
      p.promoWins++;
      p.points += rank.pointsWin;

      const events = [];
      if (SC.canPromote(p)) {
        p.tier = Math.min(20, p.tier + 1);
        p.promoStreak = 0;
        p.promoWins = 0;
        events.push({ type: 'promote', tier: p.tier, title: SC.getRankTitle(p.tier) });
      }

      this.checkAchievements(p, gameStats, events, true);
      this.saveAll();
      return { player: p, events, pointsGained: rank.pointsWin };
    }

    recordLoss(playerId, aiTier) {
      const p = this.players[playerId];
      if (!p) return null;
      const rank = SC.getRankByTier(aiTier);
      p.totalLosses++;
      p.winStreak = 0;
      p.promoStreak = 0;
      p.points = Math.max(0, p.points - rank.pointsLoss);
      this.saveAll();
      return { player: p, pointsLost: rank.pointsLoss };
    }

    checkAchievements(p, stats, events, won) {
      const unlock = (id) => {
        if (!p.achievements.includes(id)) {
          p.achievements.push(id);
          const ach = SC.ACHIEVEMENTS[id];
          if (ach) events.push({ type: 'achievement', id, title: SC.getAchievementTitle(id) });
        }
      };

      if (won) {
        if (stats.flyingKingWin) unlock('flying_king');
        if (stats.riverPawnWin) unlock('river_pawn');
        if (stats.darkPiecesAtEnd >= 3) unlock('dark_master');
        if (p.winStreak >= 5) unlock('streak_5');
        if (stats.opponentTier >= 18) unlock('master_slayer');
      }
      if (stats.revealedEnemy >= 3) unlock('reveal_hunter');
    }

    saveLayout(playerId, layout, mode) {
      const p = this.players[playerId];
      if (!p) return;
      p.savedLayout = layout;
      p.layoutMode = mode;
      p.layoutHistory.unshift(layout);
      if (p.layoutHistory.length > 10) p.layoutHistory.length = 10;
      this.saveAll();
    }

    getLayoutMode(playerId) {
      return this.players[playerId]?.layoutMode || 'last';
    }
  }

  SC.STANDARD_RED_LAYOUT = [
    [9, 0, 'r'], [9, 1, 'n'], [9, 2, 'b'], [9, 3, 'a'], [9, 4, 'k'],
    [9, 5, 'a'], [9, 6, 'b'], [9, 7, 'n'], [9, 8, 'r'],
    [7, 1, 'c'], [7, 7, 'c'],
    [6, 0, 'p'], [6, 2, 'p'], [6, 4, 'p'], [6, 6, 'p'], [6, 8, 'p'],
  ];

  SC.getClassicLayout = () =>
    SC.STANDARD_RED_LAYOUT.map(([r, c, t]) => ({ row: r, col: c, type: t }));

  /** 将错放在第 8 行的大子归位到第 9 行底线 */
  SC.normalizeRedLayout = (layout) => {
    const out = layout.map((x) => ({ ...x }));
    const major = (t) => t !== 'p' && t !== 'c';
    const row9Cols = new Set(out.filter((x) => x.row === SC.RED_BACK_RANK).map((x) => x.col));

    for (const piece of out) {
      if (piece.row !== 8 || !major(piece.type)) continue;
      if (!row9Cols.has(piece.col)) {
        piece.row = SC.RED_BACK_RANK;
        row9Cols.add(piece.col);
        continue;
      }
      for (let c = 0; c < SC.BOARD.W; c++) {
        if (!row9Cols.has(c)) {
          piece.row = SC.RED_BACK_RANK;
          piece.col = c;
          row9Cols.add(c);
          break;
        }
      }
    }
    return out;
  };

  SC.buildRandomLayout = () => {
    const pool = shuffle(SC.SETUP_PIECES.slice());
    const layout = [];
    for (let c = 0; c < SC.BOARD.W; c++) {
      layout.push({ row: SC.RED_BACK_RANK, col: c, type: pool[c] });
    }
    const minorPool = shuffle(['c', 'c', 'p', 'p', 'p', 'p', 'p']);
    const occupied = new Set(layout.map((x) => `${x.row},${x.col}`));
    const slots = shuffle(SC.listSetupSlots(SC.RED, occupied));
    minorPool.forEach((type, i) => {
      const [row, col] = slots[i];
      layout.push({ row, col, type });
    });
    return layout;
  };

  SC.layoutToKey = (layout) =>
    layout
      .slice()
      .sort((a, b) => a.row - b.row || a.col - b.col)
      .map((x) => `${x.row},${x.col},${x.type}`)
      .join('|');

  SC.PlayerManager = PlayerManager;
})(window.ShadowChess);
