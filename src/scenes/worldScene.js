/**
 * 章节内关卡选择页 — 3×4 大格子
 */

import { baseEdge, sw, sh, safeTop, safeBot, clamp, C, roundRect, drawBgPaws } from '../config/theme';
import { getChapterLevels } from '../core/levelManager';
import { getProgress, isBgmOn, toggleBgm } from '../core/platformAPI';
import { WORLDS } from '../config/worlds';

export default class WorldScene {
  constructor(params) {
    this.worldIdx = params.worldIdx || 0;
    this.cells = [];
    this.progress = null;
    this._soundBtnBounds = null;
    this._onTouch = this._onTouch.bind(this);
  }

  init() {
    this.progress = getProgress();
    var chapterId = 'chapter-' + (this.worldIdx + 1);
    this.levels = getChapterLevels(chapterId);
    this._buildGrid();
    this._loadCellImages();
    tt.onTouchStart(this._onTouch);
  }

  _buildGrid() {
    var W = sw(), H = sh(), st = safeTop(), sb = safeBot();
    var cols = 3;
    var gap = 24;
    var headerH = st + 50;
    var availH = H - sb - headerH - 30;
    var cellSize = Math.floor((W - gap * (cols + 1)) / cols);
    cellSize = Math.min(cellSize, Math.floor((availH - gap * 3) / 4));
    cellSize = clamp(cellSize, 70, 130);
    var rows = 4;
    var gridW = cellSize * cols + gap * (cols - 1);
    var gridX = (W - gridW) / 2;
    var totalH = cellSize * rows + gap * (rows - 1);
    var gridY = headerH + (availH - totalH) / 2;

    this.cells = [];
    for (var i = 0; i < this.levels.length; i++) {
      var row = Math.floor(i / cols), col = i % cols;
      var lid = this.levels[i].id;
      var levelNum = i + 1;
      var stars = ((this.progress && this.progress.stars) || {})[lid] || 0;
      var unlocked = !!(this.progress && this.progress.unlockedLevel && this.progress.unlockedLevel[lid]) || lid === this.levels[0].id;
      this.cells.push({
        x: gridX + col * (cellSize + gap),
        y: gridY + row * (cellSize + gap),
        s: cellSize,
        levelId: lid, levelNum: levelNum,
        stars: stars, unlocked: unlocked,
      });
    }
  }

  update() {}

  render(ctx) {
    var B = baseEdge(), W = sw(), H = sh();
    ctx.fillStyle = '#FFF8F0';
    ctx.fillRect(0, 0, W, H);
    drawBgPaws(ctx, W, H);

    var st = safeTop();
    var world = WORLDS[this.worldIdx];
    var emojis = ['🌸', '☀️', '🍂', '❄️'];
    var emoji = emojis[this.worldIdx] || '📦';
    var name = world ? world.name : '';

    // 返回
    var backX = 12, backY = st + 16;
    this._backX = backX; this._backY = backY;
    ctx.strokeStyle = '#A0887A';
    ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(backX + 14, backY + 18); ctx.lineTo(backX + 4, backY + 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(backX + 10, backY + 10); ctx.lineTo(backX + 4, backY + 18); ctx.lineTo(backX + 10, backY + 26); ctx.stroke();
    this._backBounds = { x: backX, y: backY, w: 28, h: 36 };

    // 标题
    var titleSize = clamp(Math.round(B * 0.055), 20, 30);
    ctx.fillStyle = C.text;
    ctx.font = 'bold ' + titleSize + 'px Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    this._titleText = emoji + ' ' + name;
    ctx.fillText(this._titleText, backX + 28, backY + 18);

    // 音效开关
    this._renderSoundBtn(ctx, W, B);

    if (!this.cells.length) return;

    // 底部进度
    var done = 0;
    for (var k = 0; k < this.cells.length; k++) { if (this.cells[k].stars > 0) done++; }
    ctx.fillStyle = '#A0887A';
    ctx.font = clamp(Math.round(B * 0.028), 12, 16) + 'px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(done + ' / ' + this.levels.length, W / 2, H - safeBot() - 10);

    // 网格
    for (var i = 0; i < this.cells.length; i++) {
      this._renderCell(ctx, this.cells[i], B);
    }
  }

  _renderSoundBtn(ctx, W, B) {
    var r = Math.round(B * 0.035);
    ctx.font = 'bold ' + clamp(Math.round(B * 0.055), 20, 30) + 'px Arial';
    var titleW = ctx.measureText(this._titleText || '').width;
    var bx = this._backX + 28 + titleW + 20 + r;
    var by = this._backY + 18;
    this._soundBtnBounds = { cx: bx, cy: by, r: r };
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5D4037';
    ctx.font = (r * 0.9) + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(isBgmOn() ? '🔊' : '🔇', bx, by + 1);
  }

  _loadCellImages() {
    this._cellImgs = {};
    for (var i = 0; i < this.cells.length; i++) {
      var lid = this.cells[i].levelId;
      var src = 'assets/images/levels/' + lid + '/original.jpg';
      try {
        var img = tt.createImage();
        var self = this;
        img.onload = (function(id) { return function() { self._cellImgs[id] = this; }; })(lid);
        img.onerror = function() {};
        img.src = src;
      } catch (e) {}
    }
  }

  _renderCell(ctx, cell, B) {
    var x = cell.x, y = cell.y, s = cell.s, r2 = 8;

    // 底图圆角裁剪
    ctx.save();
    ctx.beginPath(); roundRect(ctx, x, y, s, s, r2); ctx.closePath(); ctx.clip();

    var img = this._cellImgs[cell.levelId];
    if (img) {
      var ir = img.width / img.height, iw = s, ih = s / ir;
      if (ih < s) { ih = s; iw = s * ir; }
      ctx.drawImage(img, x + (s - iw) / 2, y + (s - ih) / 2, iw, ih);
    } else {
      ctx.fillStyle = '#E8E0D6';
      ctx.fillRect(x, y, s, s);
    }

    // 状态叠加
    if (!cell.unlocked) {
      ctx.fillStyle = 'rgba(200,200,200,0.6)';
      ctx.fillRect(x, y, s, s);
      ctx.restore();
      ctx.font = '30px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFF';
      ctx.fillText('🔒', x + s / 2, y + s / 2);
      // 关号（锁定也显示）
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = '14px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(cell.levelNum + '/12', x + s / 2, y + s - 1);
      return;
    } else if (cell.stars > 0) {
      ctx.fillStyle = 'rgba(253,203,110,0.25)';
      ctx.fillRect(x, y, s, s);
      ctx.restore();
      ctx.strokeStyle = '#E0A800'; ctx.lineWidth = 2;
      roundRect(ctx, x + 1, y + 1, s - 2, s - 2, r2); ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(x, y, s, s);
      ctx.restore();
    }

    // 星星
    if (cell.stars > 0) {
      var starStr = cell.stars >= 3 ? '★★★' : (cell.stars === 2 ? '★★☆' : '★☆☆');
      ctx.fillStyle = '#5D4037';
      ctx.font = '16px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(starStr, x + s / 2, y + s - 6);
    }

    // 关号（图片底部居中）
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '14px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(cell.levelNum + '/12', x + s / 2, y + s - 1);
  }

  destroy() { tt.offTouchStart(this._onTouch); }

  _onTouch(event) {
    var touch = (event.touches && event.touches[0]) || (event.changedTouches && event.changedTouches[0]);
    if (!touch) return;
    var tx = touch.clientX != null ? touch.clientX : (touch.x != null ? touch.x : 0);
    var ty = touch.clientY != null ? touch.clientY : (touch.y != null ? touch.y : 0);

    if (this._soundBtnBounds) {
      var sb = this._soundBtnBounds;
      var dx = tx - sb.cx, dy = ty - sb.cy;
      if (dx * dx + dy * dy <= sb.r * sb.r) {
        toggleBgm();
        return;
      }
    }

    if (this._backBounds) {
      var bb = this._backBounds;
      if (tx >= bb.x && tx <= bb.x + bb.w && ty >= bb.y && ty <= bb.y + bb.h) {
        tt.offTouchStart(this._onTouch);
        GameGlobal.main.switchTo('home');
        return;
      }
    }

    for (var i = 0; i < this.cells.length; i++) {
      var cell = this.cells[i];
      if (tx >= cell.x && tx <= cell.x + cell.s && ty >= cell.y && ty <= cell.y + cell.s) {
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
