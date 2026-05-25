/**
 * 游戏主入口
 *
 * 负责：Canvas 初始化、场景切换、游戏主循环。
 */

import HomeScene from './scenes/homeScene';
import GameScene from './scenes/gameScene';
import ResultScene from './scenes/resultScene';

import { registerLevel } from './core/levelManager';

// ---- 注册关卡数据 ----
import level001 from './data/levels/level-001';
import level002 from './data/levels/level-002';
import level003 from './data/levels/level-003';
import level004 from './data/levels/level-004';
import level005 from './data/levels/level-005';
import level006 from './data/levels/level-006';
import level007 from './data/levels/level-007';
import level008 from './data/levels/level-008';
import level009 from './data/levels/level-009';
import level010 from './data/levels/level-010';
import level011 from './data/levels/level-011';
import level012 from './data/levels/level-012';
import level013 from './data/levels/level-013';
import level014 from './data/levels/level-014';
import level015 from './data/levels/level-015';
import level016 from './data/levels/level-016';
import level017 from './data/levels/level-017';
import level018 from './data/levels/level-018';
import level019 from './data/levels/level-019';
import level020 from './data/levels/level-020';

registerLevel('level-001', level001);
registerLevel('level-002', level002);
registerLevel('level-003', level003);
registerLevel('level-004', level004);
registerLevel('level-005', level005);
registerLevel('level-006', level006);
registerLevel('level-007', level007);
registerLevel('level-008', level008);
registerLevel('level-009', level009);
registerLevel('level-010', level010);
registerLevel('level-011', level011);
registerLevel('level-012', level012);
registerLevel('level-013', level013);
registerLevel('level-014', level014);
registerLevel('level-015', level015);
registerLevel('level-016', level016);
registerLevel('level-017', level017);
registerLevel('level-018', level018);
registerLevel('level-019', level019);
registerLevel('level-020', level020);

// ---- Canvas + 屏幕信息 ----
// 写入 GameGlobal，所有场景通过 theme.js 的 sw()/sh()/baseEdge() 读取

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
