/**
 * 结算页 — 明信片卡片风格
 */

import { baseEdge, sw, sh, clamp, C, roundRect } from '../config/theme';
import { getProgress } from '../core/platformAPI';

export default class ResultScene {
  constructor(params) {
    this.won = params.won || false;
    this.stars = params.stars || 0;
    this.score = params.score || 0;
    this.found = params.found || 0;
    this.total = params.total || 0;
    this.timeUsed = params.timeUsed || 0;
    this.timeLimit = params.timeLimit || 0;
    this.accuracy = params.accuracy || 0;
    this.hintUsed = params.hintUsed || 0;
    this.addTime = params.addTime || 0;
    this.levelId = params.levelId || 'level-001';
    this.levelNum = params.levelNum || 1;

    this.buttons = [];
    this._animT = 0;
    this._animating = true;
    this._lastTs = 0;
    this._onTouch = this._onTouch.bind(this);
  }

  init() {
    this._progress = getProgress();
    var levelId = 'level-' + String(this.levelNum).padStart(3, '0');
    var prev = this._progress.highScores || {};
    var curHigh = prev[levelId] || 0;
    if (this.score > curHigh) { prev[levelId] = this.score; this._progress.highScores = prev; }
    this._bestScore = Math.max(curHigh, this.score);
    this._animT = 0;
    this._animating = true;
    this._lastTs = Date.now();
    tt.onTouchStart(this._onTouch);
  }

  update() {
    if (this._animating) {
      var now = Date.now(), dt = now - (this._lastTs || now);
      this._lastTs = now;
      this._animT = Math.min(300, this._animT + dt);
      if (this._animT >= 300) this._animating = false;
    }
  }

  render(ctx) {
    var B = baseEdge(), W = sw(), H = sh();
    ctx.fillStyle = '#FFF8F0'; ctx.fillRect(0, 0, W, H);

    var cx = W / 2;

    // 卡片尺寸
    var cardW = W * 0.84, cardX = (W - cardW) / 2;
    var titleSize = clamp(Math.round(B * 0.085), 28, 42);
    var starSize = clamp(Math.round(B * 0.05), 28, 36);
    var infoSize = clamp(Math.round(B * 0.022), 13, 17);
    var btnW = Math.round(cardW * 0.7);
    var btnH = clamp(Math.round(B * 0.065), 42, 54);
    var btnGap = 10;

    // 内容高度
    var pawDecoH = 18; // 顶部爪印装饰
    var padV = 20;
    var contentH = pawDecoH + titleSize + 8 + starSize + 8 + infoSize*3 + 8 + (btnH + btnGap) * 3 + padV * 2;
    var cardH = Math.min(contentH, H * 0.85);

    // 滑入动画：卡片从屏幕底滑上
    var cardTargetY = Math.max(4, (H - cardH) / 2); // 垂直居中
    var cardY;
    if (!this._animating) {
      cardY = cardTargetY;
    } else {
      var t2 = Math.min(1, this._animT / 300);
      t2 = 1 - Math.pow(1 - t2, 3); // ease-out cubic
      cardY = H + (cardTargetY - H) * t2; // H→cardTargetY
    }

    // 投影
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(cardX + 3, cardY + 4, cardW, cardH);
    // 卡片主体
    ctx.fillStyle = '#FAF5F0';
    ctx.fillRect(cardX, cardY, cardW, cardH);
    // 边框
    ctx.strokeStyle = '#C49A6C'; ctx.lineWidth = 2;
    ctx.strokeRect(cardX, cardY, cardW, cardH);
    // 内线
    ctx.strokeStyle = 'rgba(196,154,108,0.2)'; ctx.lineWidth = 1;
    ctx.strokeRect(cardX + 6, cardY + 6, cardW - 12, cardH - 12);

    // 顶部爪印装饰行
    var pawY = cardY + padV;
    var pawS = 8;
    for (var pi = 0; pi < 5; pi++) {
      var px = cardX + cardW * 0.2 + pi * cardW * 0.15;
      ctx.fillStyle = 'rgba(196,154,108,0.3)';
      ctx.beginPath(); ctx.arc(px, pawY, pawS*0.25, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(px - pawS*0.28, pawY - pawS*0.28, pawS*0.1, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(px + pawS*0.28, pawY - pawS*0.28, pawS*0.1, 0, Math.PI*2); ctx.fill();
    }

    var cy = pawY + pawDecoH;

    // 🎉 标题
    cy += titleSize / 2;
    ctx.fillStyle = this.won ? C.success : C.primary;
    ctx.font = 'bold ' + titleSize + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(this.won ? '🎉 恭喜通关！' : '😢 时间到', cx, cy);
    cy += titleSize / 2 + 8;

    // ⭐ 星级（7档视觉：0, 半, 1, 1半, 2, 2半, 3）
    if (this.won && this.stars >= 0) {
      var starMap7 = [
        [0,0,0],       // ☆☆☆
        [0.5,0,0],     // ⭑☆☆  (半星)
        [1,0,0],       // ★☆☆
        [1,0.5,0],     // ★⭑☆
        [1,1,0],       // ★★☆
        [1,1,0.5],     // ★★⭑
        [1,1,1]        // ★★★
      ];
      var fills = starMap7[Math.min(6, Math.max(0, this.stars))];
      var starR = starSize / 2, starGap = 8;
      var totalW = starR * 2 * 3 + starGap * 2;
      var sx = cx - totalW / 2 + starR;
      for (var si = 0; si < 3; si++) {
        var f = fills[si];
        this._drawStar(ctx, sx + si * (starR * 2 + starGap), cy, starR, f);
      }
      cy += starSize / 2 + 8;
    }

    // 数据行
    ctx.fillStyle = '#8B7B6B'; ctx.font = infoSize + 'px Arial'; ctx.textBaseline = 'middle';
    var min = Math.floor(this.timeUsed / 60), sec = this.timeUsed % 60;
    ctx.fillText('⏱ 用时 ' + min + ':' + (sec < 10 ? '0' : '') + sec + (this.addTime > 0 ? ' (+' + this.addTime + ')' : ''), cx, cy);
    cy += infoSize + 4;
    ctx.fillText('🎯 准确率 ' + this.accuracy + '%', cx, cy);
    cy += infoSize + 4;
    if (this.won) ctx.fillText('🔥 评分 ' + this.score + ' 分', cx, cy);
    else ctx.fillText('🔍 找到 ' + this.found + '/' + this.total, cx, cy);
    cy += infoSize + 12;

    // 药丸按钮
    this.buttons = [];
    var btnDefs = [];
    var hasNext = this.levelNum < 20 && this._progress.unlockedLevel > this.levelNum;

    if (this.won && hasNext) btnDefs.push({ id: 'next', label: '下一关 ▶', bg: '#FF8C7A', color: '#FFF' });
    btnDefs.push({ id: 'replay', label: '再玩一次', bg: '#C49A6C', color: '#FFF' });
    btnDefs.push({ id: 'home', label: '🏠 首页', bg: 'rgba(200,160,120,0.15)', color: '#8B7B6B' });

    for (var bi = 0; bi < btnDefs.length; bi++) {
      var d = btnDefs[bi];
      var bx = (W - btnW) / 2, by = cy;
      var br = btnH / 2;
      ctx.fillStyle = d.bg;
      ctx.beginPath(); ctx.moveTo(bx + br, by); ctx.lineTo(bx + btnW - br, by);
      ctx.arcTo(bx + btnW, by, bx + btnW, by + br, br);
      ctx.arcTo(bx + btnW, by + btnH, bx + btnW - br, by + btnH, br);
      ctx.lineTo(bx + br, by + btnH);
      ctx.arcTo(bx, by + btnH, bx, by + btnH - br, br);
      ctx.arcTo(bx, by, bx + br, by, br); ctx.closePath(); ctx.fill();
      ctx.fillStyle = d.color;
      ctx.font = 'bold ' + clamp(Math.round(B * 0.028), 13, 17) + 'px Arial';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(d.label, cx, by + btnH / 2);
      this.buttons.push({ id: d.id, x: bx, y: by, w: btnW, h: btnH });
      cy += btnH + btnGap;
    }
  }

  _drawStar(ctx, x, y, r, fill) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var a = Math.PI / 2 * 3 + i * Math.PI / 5;
      var d = i % 2 === 0 ? r : r * 0.38;
      pts.push(x + Math.cos(a) * d, y - Math.sin(a) * d);
    }
    function drawPath() {
      ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
      for (var j = 2; j < pts.length; j += 2) ctx.lineTo(pts[j], pts[j + 1]);
      ctx.closePath();
    }

    if (fill >= 1) {
      drawPath(); ctx.fillStyle = '#C49A6C'; ctx.fill();
    } else if (fill > 0) {
      ctx.save(); drawPath(); ctx.clip();
      ctx.fillStyle = '#C49A6C'; ctx.fill(); ctx.restore();
    }

    drawPath();
    ctx.strokeStyle = '#C49A6C'; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
    ctx.stroke();
  }

  destroy() { tt.offTouchStart(this._onTouch); }

  _onTouch(event) {
    var touch = (event.touches && event.touches[0]) || (event.changedTouches && event.changedTouches[0]);
    if (!touch) return;
    var tx = touch.clientX != null ? touch.clientX : (touch.x != null ? touch.x : 0);
    var ty = touch.clientY != null ? touch.clientY : (touch.y != null ? touch.y : 0);
    for (var i = 0; i < this.buttons.length; i++) {
      var btn = this.buttons[i];
      if (tx >= btn.x && tx <= btn.x + btn.w && ty >= btn.y && ty <= btn.y + btn.h) {
        tt.offTouchStart(this._onTouch);
        if (btn.id === 'replay') GameGlobal.main.switchTo('game', { levelId: this.levelId, levelNum: this.levelNum });
        else if (btn.id === 'next') { var nn = this.levelNum + 1; GameGlobal.main.switchTo('game', { levelId: 'level-' + String(nn).padStart(3, '0'), levelNum: nn }); }
        else if (btn.id === 'home') GameGlobal.main.switchTo('home');
        return;
      }
    }
  }
}
