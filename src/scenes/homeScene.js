/**
 * 首页 — 关卡选择网格
 */

import { baseEdge, sw, sh, safeTop, safeBot, clamp, guard, C, MIN_TOUCH, roundRect } from '../config/theme';
import { getLevelList } from '../core/levelManager';
import { getProgress, checkSidebarScene, getSidebarRewardState, claimSidebarReward, navigateToSidebar } from '../core/platformAPI';

function sc() { return GameGlobal.SCALE; }

export default class HomeScene {
  constructor() {
    this.cells = [];
    this.progress = null;
    this.initDone = false;
    // 侧边栏复访
    this._sidebarSupported = false;
    this._sidebarClaimed = false;
    this._sidebarNeedGuide = false;
    this._sidebarBonus = 0;
    this._sidebarClaimSuccess = false;
    this._sidebarAnim = 0;
    this._sidebarBounds = null;
    this._guideBounds = null;
    this._guideShown = false;
    this._successBounds = null;
    this._guideCloseBounds = null;
    this._onTouch = this._onTouch.bind(this);
  }

  async init() {
    var levels = getLevelList();
    this.progress = getProgress();

    // 侧边栏复访检测（审核强制）
    try {
      this._sidebarSupported = await checkSidebarScene();
      if (this._sidebarSupported) {
        var state = getSidebarRewardState();
        this._sidebarClaimed = state.claimed;
        this._sidebarNeedGuide = !state.claimed && !state.sidebarLaunch;
        if (!state.claimed && state.sidebarLaunch) {
          var result = claimSidebarReward();
          if (result.success) {
            this._sidebarClaimed = true;
            this._sidebarBonus = result.bonus;
            this._sidebarClaimSuccess = true;
          }
        }
      }
    } catch (e) {}

    var B = baseEdge();
    var W = sw(), H = sh();

    // 网格：4列×5行，撑满标题+进度条下方的80%区域
    var GRID_COLS = 4, GRID_ROWS = 5;
    var gap = Math.round(B * 0.03);
    var gridTop = safeTop() + H * 0.20;
    this._gridTop = gridTop;
    var gridH = H - gridTop - safeBot() - 4;
    var cellSize = Math.floor((W - gap * (GRID_COLS + 1)) / GRID_COLS);
    cellSize = clamp(cellSize, 60, 110);
    var actualCellH = cellSize;
    var totalGridH = actualCellH * GRID_ROWS + gap * (GRID_ROWS - 1);
    var gridY = gridTop + (gridH - totalGridH) / 2;
    var gridW = cellSize * GRID_COLS + gap * (GRID_COLS - 1);
    var gridX = (W - gridW) / 2;

    this.cells = [];
    for (var i = 0; i < levels.length; i++) {
      var row = Math.floor(i / GRID_COLS);
      var col = i % GRID_COLS;
      var levelNum = i + 1;
      this.cells.push({
        x: gridX + col * (cellSize + gap),
        y: gridY + row * (actualCellH + gap),
        w: cellSize,
        h: actualCellH,
        levelId: levels[i].id,
        levelNum: levelNum,
        name: levels[i].name,
        difficulty: levels[i].difficulty,
        unlocked: levelNum <= this.progress.unlockedLevel,
      });
    }

    this.initDone = true;
    tt.onTouchStart(this._onTouch);
    console.log('[homeScene] init done, cells:', this.cells.length, 'base:', B, 'cell:', cellSize);
  }

  update() {}

  render(ctx) {
    var B = baseEdge(), W = sw(), H = sh();

    // 背景
    ctx.fillStyle = '#FFF8F0';
    ctx.fillRect(0, 0, W, H);

    // ---- 标题（从安全区顶部开始）----
    var st = safeTop();
    var titleSize = clamp(Math.round(B * 0.07), 22, 36);
    var titleY = st + H * 0.06;
    ctx.fillStyle = C.text;
    ctx.font = 'bold ' + titleSize + 'px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('眼力大挑战', W / 2, titleY);

    // ---- 进度条 ----
    var progressY = st + H * 0.14;
    var unlockedCount = this.progress ? this.progress.unlockedLevel : 1;
    var totalCount = 20;
    var barW = W * 0.7;
    var barH = clamp(Math.round(B * 0.04), 20, 36);
    var barX = (W - barW) / 2;

    // 背景轨道
    ctx.fillStyle = '#E0E0E0';
    roundRect(ctx, barX, progressY - barH / 2, barW, barH, barH / 2);
    ctx.fill();

    // 填充
    var ratio = Math.min(1, unlockedCount / totalCount);
    if (ratio > 0) {
      var fillW = barW * ratio;
      var gx1 = guard(barX), gy1 = guard(0), gx2 = guard(barX + fillW), gy2 = guard(0);
      var grad = ctx.createLinearGradient(gx1, gy1, gx2, gy2);
      grad.addColorStop(0, C.primary);
      grad.addColorStop(1, '#FF8E8E');
      ctx.fillStyle = grad;
      roundRect(ctx, barX, progressY - barH / 2, fillW, barH, barH / 2);
      ctx.fill();
    }

    // 进度文字
    var progressFontSize = clamp(Math.round(B * 0.03), 11, 16);
    ctx.fillStyle = C.textLight;
    ctx.font = progressFontSize + 'px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('已通关 ' + unlockedCount + '/' + totalCount, W / 2, progressY + barH / 2 + 4);

    if (!this.initDone) return;

    // ---- 侧边栏复访礼包入口 ----
    this._renderSidebarEntry(ctx, W, B, this._gridTop);

    // ---- 关卡网格 ----
    for (var ci = 0; ci < this.cells.length; ci++) {
      this._renderCell(ctx, this.cells[ci], B);
    }
  }

  _renderCell(ctx, cell, B) {
    var s = sc();
    var x = cell.x, y = cell.y, w = cell.w, h = cell.h;
    var levelNum = cell.levelNum, unlocked = cell.unlocked;
    var r = 12;

    if (!unlocked) {
      // 锁定卡片
      ctx.fillStyle = C.disabled;
      roundRect(ctx, x, y, w, h, r);
      ctx.fill();
      ctx.fillStyle = C.textWhite;
      ctx.font = Math.round(clamp(B * 0.04, 16, 24)) + 'px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔒', x + w / 2, y + h / 2);
      return;
    }

    // 卡片阴影
    ctx.fillStyle = C.cardShadow;
    roundRect(ctx, x + 2, y + 2, w, h, r);
    ctx.fill();

    // 卡片主体
    ctx.fillStyle = C.card;
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();

    // 边框
    ctx.strokeStyle = '#E8E8E8';
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, r);
    ctx.stroke();

    // 关卡编号
    var numSize = clamp(Math.round(B * 0.05), 18, 28);
    ctx.fillStyle = C.text;
    ctx.font = 'bold ' + numSize + 'px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(levelNum), x + w / 2, y + h * 0.45);

    // 🦴 骨头标记
    var levelId = 'level-' + String(levelNum).padStart(3, '0');
    var stars = this.progress.stars[levelId] || 0;
    if (stars > 0) {
      var bx2 = x + w / 2 - (stars * 14 - 4) / 2;
      var by2 = y + h - Math.round(10 * s);
      var bs = 7;
      for (var si = 0; si < stars; si++) {
        ctx.fillStyle = '#C49A6C';
        ctx.beginPath(); ctx.arc(bx2 + si*14, by2 - bs*0.4, bs*0.35, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(bx2 + si*14, by2 + bs*0.4, bs*0.35, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(bx2 + si*14 - bs*0.5, by2, bs*0.2, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(bx2 + si*14 + bs*0.5, by2, bs*0.2, 0, Math.PI*2); ctx.fill();
        ctx.fillRect(bx2 + si*14 - bs*0.55, by2 - bs*0.18, bs*1.1, bs*0.36);
      }
    }
  }

  // ---- 侧边栏复访礼包 ----

  _renderSidebarEntry(ctx, W, B, gridTop) {
    if (!this._sidebarSupported) return;

    this._sidebarAnim += 0.03;
    var pulse = 1 + Math.sin(this._sidebarAnim * 3) * 0.08;
    var bw = Math.round(B * 0.45), bh = clamp(Math.round(B * 0.06), 36, 48);
    var bx = (W - bw) / 2, by = Math.round(gridTop - bh - 8);
    if (by < 10) by = 10;
    this._sidebarBounds = { x: bx, y: by, w: bw, h: bh };

    if (this._sidebarClaimSuccess) {
      // 领取成功弹窗
      ctx.fillStyle = C.overlay; ctx.fillRect(0, 0, W, sh());
      var pw = Math.round(B * 0.7), ph = Math.round(B * 0.3);
      var px = (W - pw) / 2, py = (sh() - ph) / 2;
      ctx.fillStyle = C.card; roundRect(ctx, px, py, pw, ph, 12); ctx.fill();
      ctx.fillStyle = C.text; ctx.font = 'bold ' + clamp(Math.round(B * 0.05), 16, 24) + 'px Arial';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('领取成功！', px + pw / 2, py + ph * 0.3);
      ctx.fillText('获得 +' + this._sidebarBonus + ' 次提示', px + pw / 2, py + ph * 0.55);
      ctx.fillStyle = C.primary; roundRect(ctx, px + pw * 0.25, py + ph * 0.72, pw * 0.5, Math.round(ph * 0.18), 8); ctx.fill();
      ctx.fillStyle = C.textWhite; ctx.font = clamp(Math.round(B * 0.035), 12, 18) + 'px Arial';
      ctx.fillText('知道了', px + pw / 2, py + ph * 0.81);
      this._successBounds = { x: px + pw * 0.25, y: py + ph * 0.72, w: pw * 0.5, h: Math.round(ph * 0.18) };
      return;
    }

    if (this._sidebarNeedGuide && this._guideShown) {
      // 引导弹窗
      ctx.fillStyle = C.overlay; ctx.fillRect(0, 0, W, sh());
      var gw = Math.round(B * 0.72), gh = Math.round(B * 0.32);
      var gx = (W - gw) / 2, gy = (sh() - gh) / 2;
      ctx.fillStyle = C.card; roundRect(ctx, gx, gy, gw, gh, 12); ctx.fill();
      ctx.fillStyle = C.text; ctx.font = 'bold ' + clamp(Math.round(B * 0.045), 14, 22) + 'px Arial';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('请从抖音首页侧边栏', gx + gw / 2, gy + gh * 0.25);
      ctx.fillText('进入游戏领取奖励', gx + gw / 2, gy + gh * 0.42);
      ctx.fillStyle = C.primary; roundRect(ctx, gx + gw * 0.15, gy + gh * 0.62, gw * 0.7, Math.round(gh * 0.2), 8); ctx.fill();
      ctx.fillStyle = C.textWhite; ctx.font = 'bold ' + clamp(Math.round(B * 0.04), 14, 20) + 'px Arial';
      ctx.fillText('去侧边栏', gx + gw / 2, gy + gh * 0.72);
      this._guideBounds = { x: gx + gw * 0.15, y: gy + gh * 0.62, w: gw * 0.7, h: Math.round(gh * 0.2) };
      // 关闭按钮
      ctx.fillStyle = C.textLight; ctx.font = clamp(Math.round(B * 0.03), 10, 14) + 'px Arial';
      ctx.fillText('关闭', gx + gw / 2, gy + gh * 0.93);
      this._guideCloseBounds = { x: gx + gw / 2 - 40, y: gy + gh * 0.88, w: 80, h: Math.round(gh * 0.1) };
      return;
    }

    // 礼包入口按钮（带脉冲动画）
    ctx.save();
    ctx.translate(bx + bw / 2, by + bh / 2);
    ctx.scale(pulse, pulse);
    ctx.translate(-(bx + bw / 2), -(by + bh / 2));

    if (this._sidebarClaimed) {
      ctx.fillStyle = C.disabled;
    } else {
      var ex1 = guard(bx), ey1 = guard(by), ex2 = guard(bx + bw), ey2 = guard(by);
      var entryGrad = ctx.createLinearGradient(ex1, ey1, ex2, ey2);
      entryGrad.addColorStop(0, '#FFD93D'); entryGrad.addColorStop(1, '#FFA502');
      ctx.fillStyle = entryGrad;
    }
    roundRect(ctx, bx, by, bw, bh, Math.round(bh / 2));
    ctx.fill();

    ctx.fillStyle = this._sidebarClaimed ? C.textWhite : '#5D3A00';
    ctx.font = 'bold ' + clamp(Math.round(B * 0.035), 12, 18) + 'px Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(this._sidebarClaimed ? '🎁 已领取' : '🎁 每日奖励', bx + bw / 2, by + bh / 2);
    ctx.restore();
  }

  destroy() {
    tt.offTouchStart(this._onTouch);
  }

  _onTouch(event) {
    var touch = (event.touches && event.touches[0]) || (event.changedTouches && event.changedTouches[0]);
    if (!touch) return;
    var tx = touch.clientX != null ? touch.clientX : (touch.x != null ? touch.x : 0);
    var ty = touch.clientY != null ? touch.clientY : (touch.y != null ? touch.y : 0);

    // 侧边栏领取成功弹窗关闭
    if (this._sidebarClaimSuccess && this._successBounds) {
      var sb = this._successBounds;
      if (tx >= sb.x && tx <= sb.x + sb.w && ty >= sb.y && ty <= sb.y + sb.h) {
        this._sidebarClaimSuccess = false;
        return;
      }
    }

    // 侧边栏引导弹窗
    if (this._sidebarNeedGuide && this._guideShown) {
      if (this._guideBounds) {
        var gb = this._guideBounds;
        if (tx >= gb.x && tx <= gb.x + gb.w && ty >= gb.y && ty <= gb.y + gb.h) {
          navigateToSidebar();
          return;
        }
      }
      if (this._guideCloseBounds) {
        var gc = this._guideCloseBounds;
        if (tx >= gc.x && tx <= gc.x + gc.w && ty >= gc.y && ty <= gc.y + gc.h) {
          this._guideShown = false;
          this._sidebarNeedGuide = false;
          return;
        }
      }
      return; // 弹窗打开时不处理其他点击
    }

    // 侧边栏礼包入口
    if (this._sidebarBounds) {
      var eb = this._sidebarBounds;
      if (tx >= eb.x && tx <= eb.x + eb.w && ty >= eb.y && ty <= eb.y + eb.h) {
        if (this._sidebarClaimed) return;
        if (this._sidebarSupported && !this._sidebarClaimed) {
          this._guideShown = true;
          this._sidebarNeedGuide = true;
        }
        return;
      }
    }

    for (var i = 0; i < this.cells.length; i++) {
      var cell = this.cells[i];
      if (tx >= cell.x && tx <= cell.x + cell.w && ty >= cell.y && ty <= cell.y + cell.h) {
        if (!cell.unlocked) {
          if (typeof tt !== 'undefined' && tt.vibrateShort) tt.vibrateShort({ type: 'heavy' });
          if (typeof tt !== 'undefined' && tt.showToast) tt.showToast({ title: '通关前一关解锁', icon: 'none' });
          return;
        }
        tt.offTouchStart(this._onTouch);
        GameGlobal.main.switchTo('game', { levelId: cell.levelId, levelNum: cell.levelNum });
        return;
      }
    }
  }
}
