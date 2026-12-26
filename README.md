# 影棋·暗阵 / Shadow Gambit

中国象棋变体。棋盘仍是 9×10，棋子种类与传统象棋相同；开局可以重新布阵，对局中棋子分「暗」「明」两种状态。己方始终看得见兵种，对方未亮明时只显示背面。

在线演示：[http://114.55.232.117/shadow-chess/](http://114.55.232.117/shadow-chess/)

软件著作权：影棋暗阵双人对战游戏软件 · 2026SR0951994

## 玩法要点

- 布阵：上次布阵、随机布阵、经典布阵、人工布阵
- 暗子：只在己方半场起步，走法为直走一格、横走一格或斜向前走一格，移动本身不暴露兵种
- 变明：过河、吃子，或主动「亮阵」
- 亮阵连击：每方每局 2 次；亮阵后可选择再走一步，或结束回合
- 明子：车、炮、马、兵与中国象棋相同；帅/将、仕/士、相/象不受九宫和河界限制
- 胜负：吃掉对方将/帅，或对方无合法着法
- 模式：人机对阵（计入积分与段位）或同机双人（不计分）
- 人机对手八档：十二级棋士、九级棋士、六级棋士、一级棋士、地方大师、棋协大师、国家大师、特级大师。各档绑定不同搜索深度、思考时限和暗子局面数
- 界面语言通过 `locales/zh-CN.json` 与 `locales/zh-TW.json` 切换，当前支持简体中文和繁体中文

## 本地运行

这是纯前端页面，用任意静态服务器打开即可。档案默认写在浏览器 `localStorage`。如果本地提供 `/api/player-data`，会改存到该接口。

```bash
python -m http.server 8080
```

然后访问 `http://127.0.0.1:8080/`。

## 目录

```
index.html          页面结构
css/style.css       界面样式
js/constants.js     棋盘、棋子与布阵范围
js/rules.js         明暗子走法与胜负
js/game.js          对局状态
js/game-rules.js    规则说明
js/layouts.js       黑方具名布局
js/ai.js            人机对手
js/player.js        棋手档案、积分与成就
js/ranks.js         段位与晋升
js/renderer.js      Canvas 绘制
js/board.js         棋盘数据
js/piece-art.js     棋子外观
js/demo.js          首页明暗子示意
js/main.js          界面与操作
js/i18n.js          语言加载与切换
locales/zh-CN.json  简体中文资源
locales/zh-TW.json  繁体中文资源
```
