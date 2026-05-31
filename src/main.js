/**
 * 游戏主入口
 *
 * 负责：Canvas 初始化、场景切换、游戏主循环。
 */

import HomeScene from './scenes/homeScene';
import WorldScene from './scenes/worldScene';
import GameScene from './scenes/gameScene';
import ResultScene from './scenes/resultScene';

import { registerLevel } from './core/levelManager';
import { startBGM } from './core/platformAPI';
import l1_1 from './data/levels/chapter-1/level-1';
import l1_2 from './data/levels/chapter-1/level-2';
import l1_3 from './data/levels/chapter-1/level-3';
import l1_4 from './data/levels/chapter-1/level-4';
import l1_5 from './data/levels/chapter-1/level-5';
import l1_6 from './data/levels/chapter-1/level-6';
import l1_7 from './data/levels/chapter-1/level-7';
import l1_8 from './data/levels/chapter-1/level-8';
import l1_9 from './data/levels/chapter-1/level-9';
import l1_10 from './data/levels/chapter-1/level-10';
import l1_11 from './data/levels/chapter-1/level-11';
import l1_12 from './data/levels/chapter-1/level-12';
import l2_1 from './data/levels/chapter-2/level-1';
import l2_2 from './data/levels/chapter-2/level-2';
import l2_3 from './data/levels/chapter-2/level-3';
import l2_4 from './data/levels/chapter-2/level-4';
import l2_5 from './data/levels/chapter-2/level-5';
import l2_6 from './data/levels/chapter-2/level-6';
import l2_7 from './data/levels/chapter-2/level-7';
import l2_8 from './data/levels/chapter-2/level-8';
import l2_9 from './data/levels/chapter-2/level-9';
import l2_10 from './data/levels/chapter-2/level-10';
import l2_11 from './data/levels/chapter-2/level-11';
import l2_12 from './data/levels/chapter-2/level-12';


// ---- 第一章 萌宠乐园 ----
import ch1_l1 from './data/levels/chapter-1/level-1';
import ch1_l2 from './data/levels/chapter-1/level-2';
import ch1_l3 from './data/levels/chapter-1/level-3';
import ch1_l4 from './data/levels/chapter-1/level-4';
import ch1_l5 from './data/levels/chapter-1/level-5';
import ch1_l6 from './data/levels/chapter-1/level-6';
import ch1_l7 from './data/levels/chapter-1/level-7';
import ch1_l8 from './data/levels/chapter-1/level-8';
import ch1_l9 from './data/levels/chapter-1/level-9';
import ch1_l10 from './data/levels/chapter-1/level-10';
import ch1_l11 from './data/levels/chapter-1/level-11';
import ch1_l12 from './data/levels/chapter-1/level-12';

// ---- 第二章 蔬菜小镇 ----
import ch2_l1 from './data/levels/chapter-2/level-1';
import ch2_l2 from './data/levels/chapter-2/level-2';
import ch2_l3 from './data/levels/chapter-2/level-3';
import ch2_l4 from './data/levels/chapter-2/level-4';
import ch2_l5 from './data/levels/chapter-2/level-5';
import ch2_l6 from './data/levels/chapter-2/level-6';
import ch2_l7 from './data/levels/chapter-2/level-7';
import ch2_l8 from './data/levels/chapter-2/level-8';
import ch2_l9 from './data/levels/chapter-2/level-9';
import ch2_l10 from './data/levels/chapter-2/level-10';
import ch2_l11 from './data/levels/chapter-2/level-11';
import ch2_l12 from './data/levels/chapter-2/level-12';

// ---- 第三章 妙趣小镇 ----
import ch3_l1 from './data/levels/chapter-3/level-1';
import ch3_l2 from './data/levels/chapter-3/level-2';
import ch3_l3 from './data/levels/chapter-3/level-3';
import ch3_l4 from './data/levels/chapter-3/level-4';
import ch3_l5 from './data/levels/chapter-3/level-5';
import ch3_l6 from './data/levels/chapter-3/level-6';
import ch3_l7 from './data/levels/chapter-3/level-7';
import ch3_l8 from './data/levels/chapter-3/level-8';
import ch3_l9 from './data/levels/chapter-3/level-9';
import ch3_l10 from './data/levels/chapter-3/level-10';
import ch3_l11 from './data/levels/chapter-3/level-11';
import ch3_l12 from './data/levels/chapter-3/level-12';



// ---- Canvas + 屏幕信息 ----
// 写入 GameGlobal，所有场景通过 theme.js 的 sw()/sh()/baseEdge() 读取


registerLevel('chapter-1/level-1', l1_1);
registerLevel('chapter-1/level-2', l1_2);
registerLevel('chapter-1/level-3', l1_3);
registerLevel('chapter-1/level-4', l1_4);
registerLevel('chapter-1/level-5', l1_5);
registerLevel('chapter-1/level-6', l1_6);
registerLevel('chapter-1/level-7', l1_7);
registerLevel('chapter-1/level-8', l1_8);
registerLevel('chapter-1/level-9', l1_9);
registerLevel('chapter-1/level-10', l1_10);
registerLevel('chapter-1/level-11', l1_11);
registerLevel('chapter-1/level-12', l1_12);
registerLevel('chapter-2/level-1', l2_1);
registerLevel('chapter-2/level-2', l2_2);
registerLevel('chapter-2/level-3', l2_3);
registerLevel('chapter-2/level-4', l2_4);
registerLevel('chapter-2/level-5', l2_5);
registerLevel('chapter-2/level-6', l2_6);
registerLevel('chapter-2/level-7', l2_7);
registerLevel('chapter-2/level-8', l2_8);
registerLevel('chapter-2/level-9', l2_9);
registerLevel('chapter-2/level-10', l2_10);
registerLevel('chapter-2/level-11', l2_11);
registerLevel('chapter-2/level-12', l2_12);

registerLevel('chapter-3/level-1', ch3_l1);
registerLevel('chapter-3/level-2', ch3_l2);
registerLevel('chapter-3/level-3', ch3_l3);
registerLevel('chapter-3/level-4', ch3_l4);
registerLevel('chapter-3/level-5', ch3_l5);
registerLevel('chapter-3/level-6', ch3_l6);
registerLevel('chapter-3/level-7', ch3_l7);
registerLevel('chapter-3/level-8', ch3_l8);
registerLevel('chapter-3/level-9', ch3_l9);
registerLevel('chapter-3/level-10', ch3_l10);
registerLevel('chapter-3/level-11', ch3_l11);
registerLevel('chapter-3/level-12', ch3_l12);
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
