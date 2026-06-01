/**
 * 游戏主入口
 *
 * 负责：Canvas 初始化、场景切换、游戏主循环。
 */

import HomeScene from './scenes/homeScene';
import WorldScene from './scenes/worldScene';
import GameScene from './scenes/gameScene';
import ResultScene from './scenes/resultScene';

import { registerLevels } from './core/levelManager';
import { startBGM } from './core/platformAPI';
import { LEVELS } from './data/levels/index';



// ---- Canvas + 屏幕信息 ----
// 写入 GameGlobal，所有场景通过 theme.js 的 sw()/sh()/baseEdge() 读取


registerLevels(LEVELS);
let ctx = null;

// ---- 主类 ----

export default class Main {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ windowWidth: number, windowHeight: number }} sysInfo
   */
  constructor(canvas, sysInfo) {
    // ★ 写入 GameGlobal，场景通过 theme.js 读取
    GameGlobal.SCREEN_WIDTH = sysInfo.windowWidth;
    GameGlobal.SCREEN_HEIGHT = sysInfo.windowHeight;

    // 安全区
    var safeArea = sysInfo.safeArea || {};
    GameGlobal.SAFE_TOP = safeArea.top || 0;
    GameGlobal.SAFE_BOTTOM = (sysInfo.windowHeight - (safeArea.bottom || sysInfo.windowHeight)) || 0;

    // 胶囊按钮位置（抖音右上角系统按钮）
    try {
      var capsule = tt.getMenuButtonBoundingClientRect();
      GameGlobal.CAPSULE_LEFT = capsule.left;
      GameGlobal.CAPSULE_TOP = capsule.top;
      GameGlobal.CAPSULE_BOTTOM = capsule.bottom;
      GameGlobal.CAPSULE_WIDTH = capsule.width;
      GameGlobal.CAPSULE_HEIGHT = capsule.height;
      GameGlobal.CAPSULE_CY = (capsule.top + capsule.bottom) / 2;
    } catch (e) {
      GameGlobal.CAPSULE_LEFT = sysInfo.windowWidth;
      GameGlobal.CAPSULE_CY = 0;
    }

    ctx = canvas.getContext('2d');
    if (!ctx) {
      console.error('[Main] FATAL: getContext("2d") returned null');
      throw new Error('Cannot get 2D context');
    }
    ctx.scale(GameGlobal.DPR || 1, GameGlobal.DPR || 1);

    console.log('[Main] Canvas:', canvas.width + 'x' + canvas.height,
      'safe:', GameGlobal.SAFE_TOP + '/' + GameGlobal.SAFE_BOTTOM,
      'capsule:', GameGlobal.CAPSULE_LEFT);

    this.currentScene = null;
    this.aniId = 0;

    // 暴露到全局，供场景调用 switchTo
    GameGlobal.main = this;

    this._boot();
  }

  /**
   * 启动：进入首页
   */
  _boot() {
    startBGM();
    this.switchTo('home');
    this._startLoop();
  }

  /**
   * 场景切换
   *
   * 支持 async init()：若场景的 init 返回 Promise 则 await 完成后再返回。
   *
   * @param {'home'|'game'|'result'} sceneName
   * @param {object} params - 传递给场景构造函数的参数
   */
  async switchTo(sceneName, params = {}) {
    if (this.currentScene && this.currentScene.destroy) {
      this.currentScene.destroy();
    }

    switch (sceneName) {
      case 'home':
        this.currentScene = new HomeScene();
        break;
      case 'world':
        this.currentScene = new WorldScene(params);
        break;
      case 'game':
        this.currentScene = new GameScene(params);
        break;
      case 'result':
        this.currentScene = new ResultScene(params);
        break;
      default:
        console.warn('[Main] Unknown scene:', sceneName);
        return;
    }

    if (this.currentScene && this.currentScene.init) {
      await this.currentScene.init();
    }
  }

  /**
   * 启动帧循环
   */
  _startLoop() {
    const loop = () => {
      if (this.currentScene) {
        try {
          this.currentScene.update();
          this.currentScene.render(ctx);
        } catch (e) {
          console.error('[Main] Frame error:', e.message);
        }
      }
      this.aniId = requestAnimationFrame(loop);
    };

    this.aniId = requestAnimationFrame(loop);
  }
}
