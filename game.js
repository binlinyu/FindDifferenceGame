// 抖音小游戏入口
var _canvas = tt.createCanvas();
var _sysInfo = tt.getSystemInfoSync();
_canvas.width = _sysInfo.windowWidth;
_canvas.height = _sysInfo.windowHeight;

GameGlobal.canvas = _canvas;

// ★ 侧边栏复访监听 — 必须在入口尽早注册，审核强制要求
try {
  tt.onShow(function(res) {
    console.log('[game.js] tt.onShow, scene:', res && res.scene);
    // 场景值 021036 = 抖音首页侧边栏
    if (res && res.scene === '021036') {
      tt.setStorageSync('sidebar_launch', true);
      console.log('[game.js] sidebar launch detected — reward flag set');
    }
  });
} catch (e) {
  console.warn('[game.js] tt.onShow registration failed:', e.message);
}

console.log('[game.js] Canvas:', _canvas.width + 'x' + _canvas.height);

import Main from './src/main';
new Main(_canvas, _sysInfo);
