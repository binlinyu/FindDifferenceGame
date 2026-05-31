// 抖音小游戏入口
import Main from './src/main';

var _canvas = tt.createCanvas();
var _sysInfo = tt.getSystemInfoSync();
var _dpr = _sysInfo.pixelRatio || 1;
_canvas.width = _sysInfo.windowWidth * _dpr;
_canvas.height = _sysInfo.windowHeight * _dpr;

GameGlobal.canvas = _canvas;
GameGlobal.DPR = _dpr;

// ★ 侧边栏复访监听 — 必须在入口尽早注册，审核强制要求
try {
  tt.onShow(function(res) {
    console.log('[game.js] tt.onShow, scene:', res && res.scene);
    if (res && res.scene === '021036') {
      tt.setStorageSync('sidebar_launch', true);
      console.log('[game.js] sidebar launch detected — reward flag set');
    }
  });
} catch (e) {
  console.warn('[game.js] tt.onShow registration failed:', e.message);
}

console.log('[game.js] Canvas:', _canvas.width + 'x' + _canvas.height);

new Main(_canvas, _sysInfo);
