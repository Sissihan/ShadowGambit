window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  /** tier 1=十六级 … tier 16=一级棋士 → 17+ 大师段 */
  SC.RANK_TIERS = [
    { tier: 0, title: '无称号', short: '无', aiLevel: 1, pointsWin: 5, pointsLoss: 0 },
    { tier: 1, title: '十六级棋士', short: '16级', aiLevel: 1, pointsWin: 8, pointsLoss: 1 },
    { tier: 2, title: '十五级棋士', short: '15级', aiLevel: 1, pointsWin: 10, pointsLoss: 1 },
    { tier: 3, title: '十四级棋士', short: '14级', aiLevel: 1, pointsWin: 12, pointsLoss: 2 },
    { tier: 4, title: '十三级棋士', short: '13级', aiLevel: 1, pointsWin: 14, pointsLoss: 2 },
    { tier: 5, title: '十二级棋士', short: '12级', aiLevel: 1, pointsWin: 16, pointsLoss: 3 },
    { tier: 6, title: '十一级棋士', short: '11级', aiLevel: 2, pointsWin: 18, pointsLoss: 3 },
    { tier: 7, title: '十级棋士', short: '10级', aiLevel: 2, pointsWin: 20, pointsLoss: 4 },
    { tier: 8, title: '九级棋士', short: '9级', aiLevel: 2, pointsWin: 22, pointsLoss: 4 },
    { tier: 9, title: '八级棋士', short: '8级', aiLevel: 3, pointsWin: 25, pointsLoss: 5 },
    { tier: 10, title: '七级棋士', short: '7级', aiLevel: 3, pointsWin: 28, pointsLoss: 5 },
    { tier: 11, title: '六级棋士', short: '6级', aiLevel: 3, pointsWin: 32, pointsLoss: 6 },
    { tier: 12, title: '五级棋士', short: '5级', aiLevel: 4, pointsWin: 36, pointsLoss: 6 },
    { tier: 13, title: '四级棋士', short: '4级', aiLevel: 4, pointsWin: 40, pointsLoss: 8 },
    { tier: 14, title: '三级棋士', short: '3级', aiLevel: 4, pointsWin: 45, pointsLoss: 8 },
    { tier: 15, title: '二级棋士', short: '2级', aiLevel: 5, pointsWin: 50, pointsLoss: 10 },
    { tier: 16, title: '一级棋士', short: '1级', aiLevel: 5, pointsWin: 55, pointsLoss: 10 },
    { tier: 17, title: '地方大师', short: '地方', aiLevel: 6, pointsWin: 65, pointsLoss: 15 },
    { tier: 18, title: '棋协大师', short: '棋协', aiLevel: 6, pointsWin: 75, pointsLoss: 18 },
    { tier: 19, title: '国家大师', short: '国家', aiLevel: 7, pointsWin: 90, pointsLoss: 22 },
    { tier: 20, title: '特级大师', short: '特级', aiLevel: 8, pointsWin: 100, pointsLoss: 25 },
  ];

  SC.AI_OPPONENTS = [5, 8, 11, 16, 17, 18, 19, 20];

  SC.AI_PROFILES = {
    1: { depth: 1, timeMs: 220, maxNodes: 8000, worlds: 1, weaken: true },
    2: { depth: 2, timeMs: 400, maxNodes: 16000, worlds: 1, weaken: true },
    3: { depth: 2, timeMs: 700, maxNodes: 28000, worlds: 1, weaken: true },
    4: { depth: 3, timeMs: 1100, maxNodes: 50000, worlds: 1, weaken: false },
    5: { depth: 3, timeMs: 1600, maxNodes: 80000, worlds: 2, weaken: false },
    6: { depth: 4, timeMs: 2400, maxNodes: 120000, worlds: 2, weaken: false },
    7: { depth: 4, timeMs: 3200, maxNodes: 180000, worlds: 2, weaken: false },
    8: { depth: 5, timeMs: 4200, maxNodes: 260000, worlds: 3, weaken: false },
  };

  SC.ACHIEVEMENTS = {
    flying_king: { id: 'flying_king', title: '飞将杀手', desc: '运用帅过河或飞将规则完成绝杀' },
    river_pawn: { id: 'river_pawn', title: '过河奇兵', desc: '过河兵完成关键吃子或绝杀' },
    dark_master: { id: 'dark_master', title: '暗阵大师', desc: '全场保持3枚以上暗子直至胜利' },
    reveal_hunter: { id: 'reveal_hunter', title: '破阵先锋', desc: '单次吃子亮明对方3枚以上暗子' },
    streak_5: { id: 'streak_5', title: '连胜之星', desc: '取得5连胜' },
    master_slayer: { id: 'master_slayer', title: '大师克星', desc: '击败棋协大师及以上AI' },
  };

  SC.getRankByTier = (tier) =>
    SC.RANK_TIERS.find((r) => r.tier === tier) || SC.RANK_TIERS[0];

  SC.getRankTitle = (tier) => {
    const rank = SC.getRankByTier(tier);
    if (SC.t) {
      const translated = SC.t('rank.' + rank.tier + '.title');
      if (translated && translated !== 'rank.' + rank.tier + '.title') return translated;
    }
    return rank.title;
  };

  SC.getAchievementTitle = (id) => {
    if (SC.t) {
      const translated = SC.t('ach.' + id + '.title');
      if (translated && translated !== 'ach.' + id + '.title') return translated;
    }
    return (SC.ACHIEVEMENTS[id] && SC.ACHIEVEMENTS[id].title) || id;
  };

  SC.getAchievementDesc = (id) => {
    if (SC.t) {
      const translated = SC.t('ach.' + id + '.desc');
      if (translated && translated !== 'ach.' + id + '.desc') return translated;
    }
    return (SC.ACHIEVEMENTS[id] && SC.ACHIEVEMENTS[id].desc) || '';
  };

  SC.getAiProfile = (tier) => {
    const level = SC.getRankByTier(tier).aiLevel || 1;
    return SC.AI_PROFILES[level] || SC.AI_PROFILES[1];
  };

  SC.nearestAiTier = (tier) => {
    const value = Number(tier) || 8;
    return SC.AI_OPPONENTS.reduce((best, item) =>
      Math.abs(item - value) < Math.abs(best - value) ? item : best
    , SC.AI_OPPONENTS[0]);
  };

  /** 初期棋士段：3连胜或累计10胜升一级；大师段提高门槛 */
  SC.promotionRequirement = (tier) => {
    if (tier >= 17) return { streak: 5, cumulative: 25, minPoints: 200 + (tier - 17) * 150 };
    if (tier >= 13) return { streak: 4, cumulative: 15, minPoints: 80 };
    if (tier >= 8) return { streak: 3, cumulative: 12, minPoints: 40 };
    return { streak: 3, cumulative: 10, minPoints: 0 };
  };

  SC.canPromote = (player) => {
    if (player.tier >= 20) return false;
    const req = SC.promotionRequirement(player.tier);
    if (player.points < req.minPoints) return false;
    const streakOk = player.promoStreak >= req.streak;
    const cumOk = player.promoWins >= req.cumulative;
    return streakOk || cumOk;
  };
})(window.ShadowChess);
