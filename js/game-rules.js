window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const GAME_RULES_SECTIONS = [
    {
      title: '游戏简介',
      items: [
        '《影棋·暗阵》是中国象棋变体：开局可自定义布阵，对局中棋子分「暗」「明」两种状态。',
        '己方棋子始终可见兵种；敌方未亮时只显示背面，无法直接得知品种。',
        '单机对战 AI，击败更高段位 AI 可晋升棋士等级并解锁成就。',
      ],
    },
    {
      title: '布阵阶段',
      items: [
        '开局前选择布阵模式：上次布阵、随机、经典或人工布阵。',
        '炮、兵卒可摆放在己方半场（红方第 5–9 行 / 黑方第 0–4 行）任意空位。',
        '帅、仕、相、马、车等大子仅可摆放在底线区域（红方第 8–9 行）。',
        '确认开局后锁定布局并保存，随后进入对局。',
      ],
    },
    {
      title: '暗子走法',
      items: [
        '暗子仅能在己方半场（红方第 5–9 行 / 黑方第 0–4 行）起始移动。',
        '暗子统一走法：直走一格、横走一格、或斜向前走一格（可过河）。',
        '暗子移动时不暴露真实兵种，走法与真实棋子无关。',
      ],
    },
    {
      title: '变为明子',
      items: [
        '以下情况暗子变为明子，角标由「暗」变为「明」：',
        '① 过河：走入对方半场；',
        '② 吃子：吃掉对方棋子；',
        '③ 亮阵：主动点击「亮阵」后选择己方暗子（消耗一步）。',
        '变为明子后，按该棋子真实品种的明子走法行动。',
      ],
    },
    {
      title: '亮阵连击',
      items: [
        '每方每局拥有 2 次「亮阵连击」机会。',
        '主动亮阵后，若仍有连击次数，系统询问是否继续行棋：选择「连击行棋」则亮牌后可再行动一步；选择「结束回合」则交由对方行棋。',
        '累计使用 2 次连击后，此后亮阵不再提供继续行棋选择，亮阵后直接结束回合。',
        '亮阵连击是制造爆发攻势的核心机制。',
      ],
    },
    {
      title: '明子走法（本变体）',
      items: [
        '车、炮、马、兵：与中国象棋相同。',
        '帅 / 将、仕 / 士、象 / 相：不受九宫与河界限制，可在全盘按各自规则移动。',
        '仕在河界区域还可横向走一格。',
        '明子走完后仍须满足不能送将、不能飞将等安全约束。',
      ],
    },
    {
      title: '胜负判定',
      items: [
        '吃掉对方将 / 帅立即获胜。',
        '对方无合法着法（困毙）时，当前行棋方获胜。',
        '帅 / 将照面（飞将）为非法局面，不能走出导致飞将的着法。',
      ],
    },
    {
      title: '其他操作',
      items: [
        '悔棋：撤销最近一轮（己方 + AI 各一步，若适用）。',
        '棋盘虚线：显示双方最近一步行动路线，该方再次走子后更新。',
        '对局结束后可开始新对局，积分与段位按胜负结算。',
      ],
    },
  ];

  function renderRulesBody(container) {
    if (!container) return;
    container.innerHTML = '';
    GAME_RULES_SECTIONS.forEach((section) => {
      const block = document.createElement('section');
      block.className = 'rules-section';
      const h3 = document.createElement('h3');
      h3.textContent = section.title;
      block.appendChild(h3);
      const ul = document.createElement('ul');
      ul.className = 'rules';
      section.items.forEach((text) => {
        const li = document.createElement('li');
        li.textContent = text;
        ul.appendChild(li);
      });
      block.appendChild(ul);
      container.appendChild(block);
    });
  }

  function openRulesModal() {
    const modal = document.getElementById('rules-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    document.body.classList.add('modal-open');
  }

  function closeRulesModal() {
    const modal = document.getElementById('rules-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    document.body.classList.remove('modal-open');
  }

  function bindRulesModal() {
    const modal = document.getElementById('rules-modal');
    const body = document.getElementById('rules-modal-body');
    if (!modal || modal.dataset.bound) return;
    modal.dataset.bound = '1';

    renderRulesBody(body);

    document.querySelectorAll('[data-action="show-rules"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        openRulesModal();
      });
    });

    document.getElementById('btn-close-rules')?.addEventListener('click', closeRulesModal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeRulesModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
        closeRulesModal();
      }
    });
  }

  SC.GAME_RULES_SECTIONS = GAME_RULES_SECTIONS;
  SC.bindRulesModal = bindRulesModal;
  SC.openRulesModal = openRulesModal;
  SC.closeRulesModal = closeRulesModal;
})(window.ShadowChess);
