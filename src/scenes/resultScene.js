/**
 * 结算页 — 明信片卡片风格
 */

import { baseEdge, sw, sh, clamp, C, roundRect, drawBgPaws } from '../config/theme';
import { getProgress, saveHighScore } from '../core/platformAPI';
import { getNextLevelId, hasNextLevel } from '../core/levelManager';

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
    this.levelId = params.levelId || 'chapter-1/level-1';
    this.levelNum = params.levelNum || 1;

    this.speedScore = params.speedScore || 0;
    this.hitScore = params.hitScore || 0;
    this.bonusScore = params.bonusScore || 0;
    this._firstScore = 0;
    this.buttons = [];
    this._animT = 0;
    this._animating = true;
    this._lastTs = 0;
    this._onTouch = this._onTouch.bind(this);
  }

  init() {
    this._progress = getProgress();
    var levelId = this.levelId;
    var curHigh = (this._progress.highScores || {})[levelId] || 0;
    if (this.score > curHigh) { curHigh = this.score; saveHighScore(levelId, this.score); }
    this._bestScore = curHigh;
    this._firstScore = (this._progress.firstScores || {})[levelId] || this.score;
    this._animT = 0;
    this._animating = true;
    this._lastTs = Date.now();
    tt.onTouchStart(this._onTouch);
  }

  update() {
    if (this._animating) {
      var now = Date.now();
      var elapsed = now - (this._lastTs || now);
      this._lastTs = now;
      this._animT = Math.min(300, this._animT + elapsed);
      if (this._animT >= 300) this._animating = false;
    }
  }

  render(ctx) {
    var B = baseEdge(), W = sw(), H = sh();
    ctx.fillStyle = '#FFF8F0'; ctx.fillRect(0, 0, W, H);
    drawBgPaws(ctx, W, H);

    var cx = W / 2;

    // 卡片尺寸
    var cardW = W * 0.84, cardX = (W - cardW) / 2;
    var titleSize = clamp(Math.round(B * 0.085), 28, 42);
    var starSize = clamp(Math.round(B * 0.1), 40, 64);
    var infoSize = clamp(Math.round(B * 0.024), 14, 18);
    var btnW = Math.round(cardW * 0.7);
    var btnH = clamp(Math.round(B * 0.065), 42, 54);
    var btnGap = 24;

    // 内容高度
    var pawDecoH = 18; // 顶部爪印装饰
    var padV = 20;
    var contentH = pawDecoH + titleSize + 16 + starSize + 14 + infoSize*5 + 14*4 + 20 + (btnH + btnGap) * 3 + padV * 2;
    var cardH = Math.min(contentH, H * 0.85);

    // 滑入动画：卡片从屏幕底滑上
    var cardTargetY = Math.max(4, (H - cardH) / 2); // 垂直居中
    var cardY;
    if (!this._animating) {
      cardY = cardTargetY;
    } else {
      var slideProgress = Math.min(1, this._animT / 300);
      slideProgress = 1 - Math.pow(1 - slideProgress, 3); // ease-out cubic
      cardY = H + (cardTargetY - H) * slideProgress; // H→cardTargetY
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
    cy += titleSize / 2 + 16;

    // ⭐ 四档文字星星
    if (this.won) {
      var starLabels = ['☆☆☆', '★☆☆', '★★☆', '★★★'];
      ctx.fillStyle = '#C49A6C'; ctx.font = starSize + 'px Arial';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(starLabels[this.stars] || '☆☆☆', cx, cy);
      cy += starSize / 2 + 14;
    }

    // 数据行
    var lineGap = infoSize + 14;
    ctx.fillStyle = '#8B7B6B'; ctx.font = infoSize + 'px Arial'; ctx.textBaseline = 'middle';
    if (this.won) {
      var min = Math.floor(this.timeUsed / 60), sec = this.timeUsed % 60;
      ctx.fillText('⏱ 用时 ' + min + ':' + (sec < 10 ? '0' : '') + sec + (this.addTime > 0 ? ' (+' + this.addTime + ')' : ''), cx, cy); cy += lineGap;
      ctx.fillText('🎯 准确率 ' + this.accuracy + '%', cx, cy); cy += lineGap;
      ctx.fillStyle = C.text; ctx.font = 'bold ' + (infoSize + 4) + 'px Arial';
      ctx.fillText('🔥 综合评分 ' + this.score + ' 分', cx, cy); cy += lineGap;
      ctx.fillStyle = '#8B7B6B'; ctx.font = infoSize + 'px Arial';
      ctx.fillText('速度 ' + this.speedScore + '  命中 ' + this.hitScore + '  加成 ' + this.bonusScore, cx, cy); cy += lineGap;
      ctx.fillText('🎯 首次评分 ' + this._firstScore + ' 分', cx, cy); cy += lineGap;
      ctx.fillText('🏆 最高评分 ' + this._bestScore + ' 分', cx, cy); cy += infoSize + 12;
    } else {
      ctx.fillText('🔍 找到 ' + this.found + '/' + this.total, cx, cy);
      cy += lineGap;
    }

    // 药丸按钮
    this.buttons = [];
    var btnDefs = [];
    this._nextLevelId = getNextLevelId(this.levelId);
    var hasNext = hasNextLevel(this.levelId);

    if (this.won && hasNext) btnDefs.push({ id: 'next', label: '下一关 ▶', bg: '#FF8C7A', color: '#FFF' });
    btnDefs.push({ id: 'replay', label: '再玩一次', bg: '#C49A6C', color: '#FFF' });
    btnDefs.push({ id: 'home', label: '🏠 首页', bg: 'rgba(200,160,120,0.15)', color: '#8B7B6B' });

    for (var buttonIndex = 0; buttonIndex < btnDefs.length; buttonIndex++) {
      var buttonDef = btnDefs[buttonIndex];
      var buttonX = (W - btnW) / 2;
      var buttonY = cy;
      var buttonRadius = btnH / 2;
      ctx.fillStyle = buttonDef.bg;
      ctx.beginPath();
      ctx.moveTo(buttonX + buttonRadius, buttonY);
      ctx.lineTo(buttonX + btnW - buttonRadius, buttonY);
      ctx.arcTo(buttonX + btnW, buttonY, buttonX + btnW, buttonY + buttonRadius, buttonRadius);
      ctx.arcTo(buttonX + btnW, buttonY + btnH, buttonX + btnW - buttonRadius, buttonY + btnH, buttonRadius);
      ctx.lineTo(buttonX + buttonRadius, buttonY + btnH);
      ctx.arcTo(buttonX, buttonY + btnH, buttonX, buttonY + btnH - buttonRadius, buttonRadius);
      ctx.arcTo(buttonX, buttonY, buttonX + buttonRadius, buttonY, buttonRadius);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = buttonDef.color;
      ctx.font = 'bold ' + clamp(Math.round(B * 0.028), 13, 17) + 'px Arial';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(buttonDef.label, cx, buttonY + btnH / 2);
      this.buttons.push({ id: buttonDef.id, x: buttonX, y: buttonY, w: btnW, h: btnH });
      cy += btnH + btnGap;
    }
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
        else if (btn.id === 'next' && this._nextLevelId) {
          var nextLevelNum = parseInt(this._nextLevelId.split('/')[1].replace('level-', ''), 10);
          GameGlobal.main.switchTo('game', { levelId: this._nextLevelId, levelNum: nextLevelNum });
        }
        else if (btn.id === 'home') GameGlobal.main.switchTo('home');
        return;
      }
    }
  }
}
