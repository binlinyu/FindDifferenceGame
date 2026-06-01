/**
 * 游戏主场景
 */

import { baseEdge, sw, sh, clamp, C, drawBgPaws } from '../config/theme';
import { getLevel, getNextLevelId } from '../core/levelManager';
import { loadLevelData, unloadLevel, findHit, isAllFound } from '../core/validator';
import { showRewardVideoAd, vibrateShort, vibrateLong, saveProgress, saveFirstScore, playHitSound, playMissSound, playCompleteSound, playTimeUpSound, isBgmOn, toggleBgm, getTickets, consumeTimeTicket, consumeHintTicket } from '../core/platformAPI';

var IMG_W = 375, IMG_H = 300;
var sysInfo = null;
var menuLayout = null;

export default class GameScene {
  constructor(params) {
    this.levelId = params.levelId || 'chapter-1/level-1';
    this.levelNum = params.levelNum || 1;
    this.levelData = null;
    this.differences = null;
    this.foundSet = new Set();
    this.totalClicks = 0;
    this.timeLeft = 0; this.totalTime = 0;
    this.isEnded = false; this._ready = false;
    this._stars = 0; this._accuracy = 0; this._score = 0; this._addTimeCount = 0; this._hintUsedCount = 0; this._finalTimeUsed = 0;

    this.hitHearts = [];
    this.missHearts = [];
    this._comboCount = 0;
    this._lastHit = false;
    this._comboAnim = -1;
    this._comboHudStart = 0;

    this.imgOriginal = null; this.imgAltered = null;
    this._imgW = null; this._imgH = null;  // 图片加载后才赋值，避免提前用错误尺寸反归一化
    this.layout = null;

    this.hintHighlightId = -1; this.hintHighlightEnd = 0;
    this._victoryCountdown = 0;
    this._timerFrozen = false;
    this._particles = [];
    this._flashStart = -1;

    this._btns = [];
    this._tickets = { time: 0, hint: 0 };
    this._backBounds = null;
    this._onTouch = this._onTouch.bind(this);
    this._startTime = 0; this._lastFrame = 0;
    this._diffsNormalized = false;  // 百分比坐标是否已反归一化
  }

  async init() {
    try { sysInfo = tt.getSystemInfoSync(); } catch (e) { sysInfo = { windowWidth: sw(), windowHeight: sh(), safeArea: {} }; }
    try { menuLayout = tt.getMenuButtonLayout ? tt.getMenuButtonLayout() : null; } catch (e) { menuLayout = null; }

    var W = sysInfo.windowWidth, H = sysInfo.windowHeight;
    console.log('[gameScene] init', this.levelId, W + 'x' + H);

    this.levelData = getLevel(this.levelId);
    if (!this.levelData) { GameGlobal.main.switchTo('home'); return; }

    try { this.differences = await loadLevelData(this.levelData); this._diffsNormalized = false; this._denormalizeIfReady(); }
    catch (e) { console.error('[init] loadLevelData failed:', e.message); return; }

    this.totalTime = this.levelData.timeLimit; this.timeLeft = this.totalTime;
    this.totalClicks = 0; this._comboCount = 0; this._comboAnim = -1;
    this._comboHudStart = 0;
    this._lastHit = true;
    this._timerFrozen = false;
    this._tickets = getTickets();

    this._loadImages();
    this._computeLayout();
    tt.onTouchStart(this._onTouch);
    this._startTime = Date.now(); this._lastFrame = this._startTime;
    this._ready = true;
  }

  // ★ 将百分比坐标（0-10000）反归一化为实际图片像素坐标
  _denormalizeDiffs() {
    if (!this.differences) return;
    var imageWidth = this._imgW;
    var imageHeight = this._imgH;
    var coordScale = 10000;
    var normalizedDiffs = [];
    for (var diffIndex = 0; diffIndex < this.differences.length; diffIndex++) {
      var sourceDiff = this.differences[diffIndex];
      var normalizedDiff = { id: sourceDiff.id, type: sourceDiff.type };
      if (sourceDiff.type === 'circle' && sourceDiff.center) {
        normalizedDiff.center = {
          x: sourceDiff.center.x / coordScale * imageWidth,
          y: sourceDiff.center.y / coordScale * imageHeight,
        };
        normalizedDiff.radius = sourceDiff.radius / coordScale * Math.min(imageWidth, imageHeight);
      } else if (sourceDiff.type === 'polygon' && sourceDiff.vertices) {
        normalizedDiff.vertices = [];
        for (var vertexIndex = 0; vertexIndex < sourceDiff.vertices.length; vertexIndex++) {
          normalizedDiff.vertices.push({
            x: sourceDiff.vertices[vertexIndex].x / coordScale * imageWidth,
            y: sourceDiff.vertices[vertexIndex].y / coordScale * imageHeight,
          });
        }
      }
      normalizedDiffs.push(normalizedDiff);
    }
    this.differences = normalizedDiffs;
    this._diffsNormalized = true;
  }

  _denormalizeIfReady() {
    if (!this._diffsNormalized && this.differences && this._imgW && this._imgH) {
      this._denormalizeDiffs();
    }
  }

  update() {
    if (!this._ready || this.isEnded) return;
    var now = Date.now();
    var deltaSeconds = (now - this._lastFrame) / 1000;
    this._lastFrame = now;
    if (!this._timerFrozen) {
      this.timeLeft = Math.max(0, this.totalTime - (now - this._startTime) / 1000);
      if (this.timeLeft <= 0) { this._endGame(false); return; }
    }
    this._updateHitHearts(deltaSeconds);
    this._updateMissHearts(deltaSeconds);
    if (this._comboAnim >= 0) {
      this._comboAnim += deltaSeconds * 1000;
      if (this._comboAnim > 200) this._comboAnim = -1;
    }
    if (this.hintHighlightId >= 0 && now >= this.hintHighlightEnd) this.hintHighlightId = -1;
    if (this.timeLeft <= 10 && this.timeLeft > 0 && this._flashStart < 0) this._flashStart = now;
    if (this.timeLeft > 10) this._flashStart = -1;
    if (this._victoryCountdown > 0) {
      this._victoryCountdown -= deltaSeconds * 1000;
      for (var particleIndex = this._particles.length - 1; particleIndex >= 0; particleIndex--) {
        var particle = this._particles[particleIndex];
        particle.x += particle.vx;
        particle.vy += 0.08;
        particle.y += particle.vy;
        particle.rot += particle.vr;
        if (particle.y > sh() + 40) this._particles.splice(particleIndex, 1);
      }
      if (this._victoryCountdown <= 0) this._endGame(true);
    }
  }

  _updateHitHearts(deltaSeconds) {
    for (var heartIndex = this.hitHearts.length - 1; heartIndex >= 0; heartIndex--) {
      var heart = this.hitHearts[heartIndex];
      heart.age += deltaSeconds * 1000;
      heart.scale = Math.min(1, heart.age / 400);
    }
  }

  _updateMissHearts(deltaSeconds) {
    for (var heartIndex = this.missHearts.length - 1; heartIndex >= 0; heartIndex--) {
      var heart = this.missHearts[heartIndex];
      heart.age += deltaSeconds * 1000;
      if (heart.phase === 'full' && heart.age >= 100) {
        heart.phase = 'split';
        heart.age = 0;
      }
      if (heart.phase === 'split') {
        heart.splitX += 80 * deltaSeconds;
        heart.alpha = Math.max(0, 1 - heart.age / 200);
        if (heart.age >= 200) this.missHearts.splice(heartIndex, 1);
      }
    }
  }

  render(ctx) {
    var W = sw(), H = sh();
    var bg = ctx.createRadialGradient(W * 0.4, H * 0.15, 0, W / 2, H / 2, Math.max(W, H));
    bg.addColorStop(0, '#FFF8F0'); bg.addColorStop(0.7, '#FDE8D4'); bg.addColorStop(1, '#F5DCC3');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    drawBgPaws(ctx, W, H);

    if (!this._ready) { this._drawPawLoading(ctx, W, H); return; }

    this._renderImages(ctx);
    try { this._renderMarkers(ctx); } catch(e) {}
    this._renderHearts(ctx);
    this._renderHeartProgress(ctx);
    this._renderComboHud(ctx);
    if (this._victoryCountdown > 0) {
      var p = Math.max(0, 1 - this._victoryCountdown / 2000);  // 0→1
      // 撒花
      for (var pi = 0; pi < this._particles.length; pi++) {
        var pt = this._particles[pi];
        ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
        ctx.font = pt.sz + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(pt.emoji, 0, 0);
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
      // 从计时位置飞到画面中心
      var L2 = this.layout;
      var barX2 = (sw() - L2.barW) / 2;
      var fromX = barX2 + L2.barW / 2, fromY = L2.barTop + L2.barH / 2;
      var toY = H / 2;
      var ease = 1 - Math.pow(1 - p, 2);  // easeOutQuad
      var cx2 = fromX + (W / 2 - fromX) * ease;
      var cy2 = fromY + (toY - fromY) * ease;
      var fontFace = "'PingFang SC','Microsoft YaHei',sans-serif";
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.globalAlpha = Math.min(1, p * 3);
      ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 8;
      // 第一行：时间（先显示）
      var used = Math.floor(this.totalTime - this.timeLeft);
      ctx.globalAlpha = Math.min(1, p * 3) * 0.85;
      var sz1 = Math.round(18 + 42 * ease);
      ctx.font = 'bold ' + sz1 + 'px ' + fontFace;
      ctx.strokeStyle = '#FFF'; ctx.lineWidth = 4;
      ctx.strokeText(used + 's', cx2, cy2 - 45);
      ctx.fillStyle = '#FF3333'; ctx.fillText(used + 's', cx2, cy2 - 45);
      // 第二行：🎉 好眼力！🎉
      var sz2 = Math.round(14 + 36 * ease);
      ctx.font = 'bold ' + sz2 + 'px ' + fontFace;
      ctx.strokeStyle = '#FFF'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
      ctx.strokeText('🎉 好眼力！🎉', cx2, cy2 + 35);
      ctx.fillStyle = '#FF3333'; ctx.fillText('🎉 好眼力！🎉', cx2, cy2 + 35);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
    this._renderInfoBar(ctx);
    if (this.isEnded) this._renderEnd(ctx);
  }

  destroy() {
    tt.offTouchStart(this._onTouch);
    if (this.levelData) unloadLevel(this.levelData.id);
  }

  _loadImages() {
    var origRel = this.levelData.images && this.levelData.images.original;
    var altRel = this.levelData.images && this.levelData.images.altered;
    if (!origRel || !altRel) {
      console.error('[gameScene] level image config missing:', this.levelId);
      return;
    }
    var P = 'assets/images/levels/', hasFailed = false, self = this;
    var origSrc = origRel.indexOf('assets/') === 0 ? origRel : P + origRel;
    var altSrc = altRel.indexOf('assets/') === 0 ? altRel : P + altRel;
    function fail(src) {
      if (hasFailed) return;
      hasFailed = true;
      console.error('[gameScene] image load failed:', src);
    }
    function updateCoord() { if (self._imgW && self._imgH) { self._computeLayout(); self._denormalizeIfReady(); } }
    try {
      var originalImage = tt.createImage();
      originalImage.onload = function() {
        if (hasFailed) return;
        self.imgOriginal = originalImage;
        self._imgW = originalImage.width;
        self._imgH = originalImage.height;
        updateCoord();
      };
      originalImage.onerror = function() { fail(origSrc); };
      originalImage.src = origSrc;
    } catch(e) {
      fail(origSrc);
    }

    try {
      var alteredImage = tt.createImage();
      alteredImage.onload = function() {
        if (hasFailed) return;
        self.imgAltered = alteredImage;
        if (!self._imgW) {
          self._imgW = alteredImage.width;
          self._imgH = alteredImage.height;
          updateCoord();
        }
      };
      alteredImage.onerror = function() { fail(altSrc); };
      alteredImage.src = altSrc;
    } catch(e) {
      fail(altSrc);
    }

    setTimeout(function() {
      if (!hasFailed && (!self.imgOriginal || !self.imgAltered)) {
        fail(self.imgOriginal ? altSrc : origSrc);
      }
    }, 1000);
  }

  _computeLayout() {
    var W = sw(), H = sh(), safe = sysInfo.safeArea || {};
    var safeTop = safe.top || 0, safeBot = safe.bottom || H;
    var barH = 44;
    var framePad = 6;
    var imgW = W - framePad * 2;
    var imgX = framePad;
    var imgBot = safeBot;
    var useW = this._imgW || IMG_W;
    var useH = this._imgH || IMG_H;
    var scale = imgW / useW;
    var dw = imgW, dh = useH * scale, ox = imgX;
    var imgGap = 0;
    var totalH = dh * 2 + imgGap;
    var availH = imgBot - safeTop - barH - 20;
    if (availH < totalH) { availH = totalH; }
    var padTop = (availH - totalH) / 2;
    var topY = safeTop + barH + 20 + padTop - 30;
    var botY = topY + dh + imgGap;
    var barTop = topY - barH - 20;
    this.layout = { displayW: dw, displayH: dh, scale: scale, imgAreaX: imgX, imgAreaW: imgW, top: { ox: ox, oy: topY }, bottom: { ox: ox, oy: botY }, barTop: barTop, barW: imgW, barH: barH };
    this._coordScale = useW / dw;
    console.log('[layout] screen=' + W + 'x' + H + ' img=' + useW + 'x' + useH + ' display=' + dw + 'x' + dh + ' coordScale=' + this._coordScale + ' barTop=' + barTop + ' topY=' + topY);
  }

  _renderImages(ctx) {
    if (!this.layout) return;
    var L = this.layout, cardPad = 6, shadowOff = 3;
    function drawFrame(c, ox, oy, dw, dh) {
      c.fillStyle = 'rgba(0,0,0,0.08)'; c.fillRect(ox + shadowOff, oy + shadowOff, dw, dh);
      c.fillStyle = '#FAF5F0'; c.fillRect(ox - cardPad, oy - cardPad, dw + cardPad*2, dh + cardPad*2);
      c.strokeStyle = '#C49A6C'; c.lineWidth = 2; c.strokeRect(ox - cardPad, oy - cardPad, dw + cardPad*2, dh + cardPad*2);
      c.strokeStyle = 'rgba(196,154,108,0.3)'; c.lineWidth = 1; c.strokeRect(ox - cardPad + 4, oy - cardPad + 4, dw + cardPad*2 - 8, dh + cardPad*2 - 8);
    }
    drawFrame(ctx, L.top.ox, L.top.oy, L.displayW, L.displayH);
    if (this.imgOriginal) ctx.drawImage(this.imgOriginal, L.top.ox, L.top.oy, L.displayW, L.displayH);
    else { ctx.fillStyle = '#252830'; ctx.fillRect(L.top.ox, L.top.oy, L.displayW, L.displayH); }
    drawFrame(ctx, L.bottom.ox, L.bottom.oy, L.displayW, L.displayH);
    if (this.imgAltered) ctx.drawImage(this.imgAltered, L.bottom.ox, L.bottom.oy, L.displayW, L.displayH);
    else { ctx.fillStyle = '#252830'; ctx.fillRect(L.bottom.ox, L.bottom.oy, L.displayW, L.displayH); }
  }

  _renderMarkers(ctx) {
    if (!this.layout || !this.differences) return;
    var L = this.layout, sc = L.displayW / this._imgW;
    if (this.hintHighlightId >= 0) {
      var hd = null;
      for (var j = 0; j < this.differences.length; j++) { if (this.differences[j].id === this.hintHighlightId) { hd = this.differences[j]; break; } }
      if (hd && !this.foundSet.has(this.hintHighlightId)) {
        var pulse = 0.5 + 0.5 * Math.sin(Date.now() / 150);
        ctx.strokeStyle = 'rgba(253,203,110,' + (0.4 + pulse * 0.6) + ')'; ctx.lineWidth = 4;
        if (hd.type === 'circle' && hd.center) {
          var hintRadius = hd.radius * sc + 10;
          ctx.beginPath(); ctx.arc(L.top.ox + hd.center.x * sc, L.top.oy + hd.center.y * sc, hintRadius, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.arc(L.bottom.ox + hd.center.x * sc, L.bottom.oy + hd.center.y * sc, hintRadius, 0, Math.PI * 2); ctx.stroke();
        } else if (hd.type === 'polygon' && hd.vertices) {
          function drawPoly(vs, ox, oy) { ctx.beginPath(); ctx.moveTo(ox + vs[0].x * sc, oy + vs[0].y * sc); for (var vi2 = 1; vi2 < vs.length; vi2++) ctx.lineTo(ox + vs[vi2].x * sc, oy + vs[vi2].y * sc); ctx.closePath(); ctx.stroke(); }
          drawPoly(hd.vertices, L.top.ox, L.top.oy);
          drawPoly(hd.vertices, L.bottom.ox, L.bottom.oy);
        }
      }
    }
  }

  _heartBezier(ctx) { ctx.moveTo(0,6); ctx.bezierCurveTo(-6,-2,-20,-10,-12,-20); ctx.bezierCurveTo(-4,-30,0,-22,0,-14); ctx.bezierCurveTo(0,-22,4,-30,12,-20); ctx.bezierCurveTo(20,-10,6,-2,0,6); ctx.closePath(); }

  _drawOutlineHeart(ctx, x, y, size, alpha) {
    ctx.save(); ctx.globalAlpha = (alpha != null ? alpha : 1); ctx.shadowColor = 'rgba(255,51,51,0.5)'; ctx.shadowBlur = 6;
    ctx.strokeStyle = '#FF3333'; ctx.lineWidth = 2; ctx.translate(x, y); ctx.scale(size / 20, size / 20);
    ctx.beginPath(); this._heartBezier(ctx); ctx.stroke(); ctx.shadowBlur = 0; ctx.restore();
  }
  _drawFilledHeart(ctx, x, y, size, alpha) {
    ctx.save(); ctx.globalAlpha = (alpha != null ? alpha : 1); ctx.shadowColor = 'rgba(255,51,51,0.3)'; ctx.shadowBlur = 4;
    ctx.fillStyle = '#FF3333'; ctx.translate(x, y); ctx.scale(size / 20, size / 20);
    ctx.beginPath(); this._heartBezier(ctx); ctx.fill(); ctx.shadowBlur = 0; ctx.restore();
  }

  _renderHearts(ctx) {
    for (var i = 0; i < this.hitHearts.length; i++) { var h = this.hitHearts[i]; this._drawOutlineHeart(ctx, h.sx, h.sy, 28 * h.scale, 1); }
    for (var j = 0; j < this.missHearts.length; j++) { var m = this.missHearts[j]; if (m.phase === 'full') { this._drawFilledHeart(ctx, m.sx, m.sy, 28, 1); } else { ctx.save(); ctx.beginPath(); ctx.rect(m.sx - 18 - m.splitX, m.sy - 28, 26, 38); ctx.clip(); this._drawFilledHeart(ctx, m.sx - m.splitX, m.sy, 28, m.alpha); ctx.restore(); ctx.save(); ctx.beginPath(); ctx.rect(m.sx + m.splitX, m.sy - 28, 26, 38); ctx.clip(); this._drawFilledHeart(ctx, m.sx + m.splitX, m.sy, 28, m.alpha); ctx.restore(); } }
  }

  _drawPawLoading(ctx, W, H) {
    var cx = W / 2, cy = H / 2, t = Date.now() / 400, paws = 4;
    for (var i = 0; i < paws; i++) { var phase = (t + i * 0.7) % paws; var alpha = phase < 1 ? phase : (phase < 1.5 ? 1 : Math.max(0, 2.5 - phase)); var y = cy + (phase - 1.2) * 60, x = cx - 50 + i * 33; ctx.save(); ctx.globalAlpha = Math.max(0, alpha); var sz = 16; ctx.fillStyle = '#C49A6C'; ctx.translate(x, y); ctx.beginPath(); ctx.arc(0, sz*0.25, sz*0.25, 0, Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(-sz*0.35, -sz*0.3, sz*0.12, 0, Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(-sz*0.12, -sz*0.38, sz*0.1, 0, Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(sz*0.12, -sz*0.38, sz*0.1, 0, Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(sz*0.35, -sz*0.3, sz*0.12, 0, Math.PI*2); ctx.fill(); ctx.restore(); }
    ctx.fillStyle = '#C49A6C'; ctx.font = '14px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('宠物来了...', cx, cy + 40);
  }

  // ---- 心形进度条 ----

  _renderHeartProgress(ctx) {
    if (!this.layout || !this.levelData) return;
    var total = this.levelData.totalDifferences;
    var found = this.foundSet.size;
    var bx = sw() / 2, by = this.layout.bottom.oy + this.layout.displayH + 30;
    var gap = 10, size = 40;
    var totalW = total * (size + gap) - gap;
    var startX = bx - totalW / 2 + size / 2;
    ctx.fillStyle = '#E8735A';
    ctx.font = size + 'px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < total; i++) {
      ctx.fillText(i < found ? '❤' : '♡', startX + i * (size + gap), by);
    }
  }

  // ---- 信息栏（单行悬浮条） ----

  _renderInfoBar(ctx) {
    if (!this.layout) return;
    var L = this.layout, B = baseEdge();
    var barW = sw() * 0.94, barX = (sw() - barW) / 2;
    var barTop = L.barTop, barH = L.barH, barR = barH / 2, cy = barTop + barH / 2;

    ctx.fillStyle = 'rgba(255,240,230,0.85)';
    ctx.beginPath(); ctx.moveTo(barX + barR, barTop); ctx.lineTo(barX + barW - barR, barTop);
    ctx.arcTo(barX + barW, barTop, barX + barW, barTop + barR, barR);
    ctx.arcTo(barX + barW, barTop + barH, barX + barW - barR, barTop + barH, barR);
    ctx.lineTo(barX + barR, barTop + barH);
    ctx.arcTo(barX, barTop + barH, barX, barTop + barH - barR, barR);
    ctx.arcTo(barX, barTop, barX + barR, barTop, barR); ctx.closePath(); ctx.fill();

    ctx.shadowColor = 'rgba(0,0,0,0.05)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    ctx.strokeStyle = 'rgba(200,160,120,0.15)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;

    var fsData = clamp(Math.round(B * 0.038), 16, 22);

    // ↩ 返回（1/4）
    var backX = barX + barW / 8 - 8;
    ctx.strokeStyle = '#A0887A'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(backX + 16, cy); ctx.lineTo(backX, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(backX + 6, cy - 8); ctx.lineTo(backX, cy); ctx.lineTo(backX + 6, cy + 8); ctx.stroke();
    this._backBounds = { cx: backX + 8, cy: cy, r: 16 };

    // ⏱ 计时（2/4）
    var timerX = barX + barW * 3 / 8;
    var min = Math.floor(this.timeLeft / 60), sec = Math.floor(this.timeLeft % 60);
    var timeStr = '⏱+ ' + min + ':' + (sec < 10 ? '0' : '') + sec;
    var timerColor = this.timeLeft <= 10 ? '#E8735A' : '#5D4037';
    var flashElapsed = this._flashStart > 0 ? Date.now() - this._flashStart : 9999;
    var isBlinking = flashElapsed < 3000 && this.timeLeft <= 10;
    if (!isBlinking || Math.floor(Date.now() / 300) % 2 === 0) {
      ctx.fillStyle = isBlinking ? '#E8735A' : timerColor;
      ctx.font = 'bold ' + fsData + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(timeStr, timerX, cy);
      if (this._tickets.time > 0) {
        ctx.fillStyle = '#E8735A';
        ctx.font = 'bold 10px Arial';
        ctx.fillText('x' + this._tickets.time, timerX + 36, cy - 11);
      }
    }
    this._timerBounds = { cx: timerX, cy: cy, r: 40 };

    // 💡 提示（3/4）
    var hintR = 20, hintCX = barX + barW * 5 / 8, hintCY = cy;
    ctx.fillStyle = '#A0887A'; ctx.font = '22px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('💡', hintCX, hintCY + 1);
    if (this._tickets.hint > 0) {
      ctx.fillStyle = '#E8735A';
      ctx.font = 'bold 10px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('x' + this._tickets.hint, hintCX + 18, hintCY - 11);
    }

    // 🔊 音效（4/4）
    var soundR = 16, soundCX = barX + barW * 7 / 8, soundCY = cy;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(soundCX, soundCY, soundR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5D4037'; ctx.font = '18px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(isBgmOn() ? '🔊' : '🔇', soundCX, soundCY + 1);

    this._btns = [
      { id: 'back', cx: backX + 8, cy: cy, r: 18 },
      { id: 'timer', cx: timerX, cy: cy, r: 40 },
      { id: 'hint', cx: hintCX, cy: hintCY, r: hintR },
      { id: 'sound', cx: soundCX, cy: soundCY, r: soundR }
    ];
  }

  _renderComboHud(ctx) {
    if (!this.layout || this._comboCount < 2 || this._comboHudStart <= 0) return;
    var elapsed = Date.now() - this._comboHudStart;
    if (elapsed > 800) return;
    var centerX = this.layout.imgAreaX + this.layout.imgAreaW * 0.72;
    var centerY = this.layout.top.oy + this.layout.displayH + 12 - Math.min(1, elapsed / 800) * 6;
    var alpha = elapsed < 500 ? 1 : Math.max(0, 1 - (elapsed - 500) / 300);
    this._renderComboBubble(ctx, centerX, centerY, alpha);
  }

  _renderComboBubble(ctx, centerX, centerY, alpha) {
    var bubbleW = 72;
    var bubbleH = 26;
    var bubbleRadius = 13;
    var bubbleScale = 1;
    if (this._comboAnim >= 0 && this._comboAnim < 200) {
      var animProgress = this._comboAnim / 200;
      bubbleScale = 1 + Math.sin(animProgress * Math.PI) * 0.18;
    }

    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.translate(centerX, centerY);
    ctx.scale(bubbleScale, bubbleScale);
    ctx.translate(-centerX, -centerY);
    ctx.fillStyle = '#F5A623';
    ctx.beginPath();
    ctx.arc(centerX - bubbleW / 2 + bubbleRadius, centerY, bubbleRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(centerX + bubbleW / 2 - bubbleRadius, centerY, bubbleRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(centerX - bubbleW / 2 + bubbleRadius, centerY - bubbleRadius, bubbleW - bubbleRadius * 2, bubbleH);
    ctx.fillRect(centerX - bubbleW / 2, centerY, bubbleW, bubbleRadius);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('连中 x' + this._comboCount, centerX, centerY);
    ctx.restore();
  }

  _renderEnd(ctx) {
    var W = sw(), H = sh(), B = baseEdge(), won = this.foundSet.size >= this.levelData.totalDifferences;
    if (!won) { ctx.fillStyle = 'rgba(200,140,80,0.3)'; ctx.fillRect(0, 0, W, H); }
    ctx.fillStyle = 'rgba(80,50,30,0.65)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = won ? C.success : C.primary;
    ctx.font = 'bold ' + clamp(Math.round(B * 0.07), 22, 36) + 'px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(won ? '恭喜过关！' : '时间到！', W / 2, H / 2 - 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = clamp(Math.round(B * 0.035), 13, 18) + 'px Arial';
    ctx.fillText('找到 ' + this.foundSet.size + '/' + this.levelData.totalDifferences + ' 处差异', W / 2, H / 2 + 15);
    if (!this._endTimer) this._scheduleResultScene(won);
  }

  _scheduleResultScene(won) {
    var self = this;
    this._endTimer = setTimeout(function() {
      GameGlobal.main.switchTo('result', {
        levelId: self.levelId,
        levelNum: self.levelNum,
        won: won,
        stars: self._stars,
        score: self._score,
        found: self.foundSet.size,
        total: self.levelData.totalDifferences,
        timeUsed: self._finalTimeUsed,
        timeLimit: self.levelData.timeLimit,
        accuracy: self._accuracy,
        hintUsed: self._hintUsedCount,
        addTime: self._addTimeCount,
        speedScore: self._speedScore,
        hitScore: self._hitScore,
        bonusScore: self._bonusScore,
      });
    }, 1500);
  }

  _endGame(won) {
    if (this.isEnded) return;
    this.isEnded = true;
    tt.offTouchStart(this._onTouch);
    this._finalTimeUsed = this.totalTime - Math.floor(this.timeLeft);
    if (!won) {
      this._score = 0;
      this._stars = 0;
      this._speedScore = 0;
      this._hitScore = 0;
      this._bonusScore = 0;
      this._accuracy = 0;
      playTimeUpSound();
      saveProgress(this.levelId, 0, false, null);
      return;
    }

    // ── 速度分 (40) ──
    var originalTimeLimit = this.levelData.timeLimit;
    var originalTimeLeft = Math.max(0, originalTimeLimit - this._finalTimeUsed);
    var timeRatio = originalTimeLimit > 0 ? originalTimeLeft / originalTimeLimit : 0;
    var speedScore = 0;
    if (timeRatio >= 0.7) speedScore = 40;
    else if (timeRatio >= 0.5) speedScore = 30;
    else if (timeRatio >= 0.3) speedScore = 20;
    else speedScore = 10;

    // ── 命中分 (40) ──
    var accuracy = this.totalClicks > 0 ? this.levelData.totalDifferences / this.totalClicks : 0;
    var hitScore = 0;
    if (accuracy >= 1) hitScore = 40;
    else if (accuracy >= 0.8) hitScore = 30;
    else if (accuracy >= 0.6) hitScore = 20;
    else if (accuracy >= 0.4) hitScore = 10;
    else hitScore = 5;

    // ── 完美通关加成 (20) ──
    var bonusScore = 0;
    if (this._hintUsedCount === 0) bonusScore += 10;
    if (this._addTimeCount === 0) bonusScore += 10;

    this._score = speedScore + hitScore + bonusScore;
    this._speedScore = speedScore;
    this._hitScore = hitScore;
    this._bonusScore = bonusScore;

    // ── 四档星星 ──
    if (this._score < 40) this._stars = 0;
    else if (this._score < 60) this._stars = 1;
    else if (this._score < 80) this._stars = 2;
    else this._stars = 3;

    this._accuracy = Math.min(100, Math.round(accuracy * 100));
    playCompleteSound();
    saveFirstScore(this.levelId, this._score);
    var nextId = getNextLevelId(this.levelId);
    saveProgress(this.levelId, this._stars, won, nextId);
  }

  _onTouch(event) {
    if (this.isEnded || this._victoryCountdown > 0 || !event.touches || !event.touches.length || !this._diffsNormalized) return;
    var touch = event.touches[0];
    var touchX = touch.clientX != null ? touch.clientX : (touch.x != null ? touch.x : 0);
    var touchY = touch.clientY != null ? touch.clientY : (touch.y != null ? touch.y : 0);
    if (this._handleToolbarTouch(touchX, touchY)) return;
    if (!this.layout) return;

    var imageOrigin = this._getTouchedImageOrigin(touchX, touchY);
    if (!imageOrigin) return;

    this.totalClicks++;
    var imageX = (touchX - imageOrigin.x) * this._coordScale;
    var imageY = (touchY - imageOrigin.y) * this._coordScale;
    var result = findHit(imageX, imageY, this.differences, this.foundSet);
    if (this.totalClicks <= 3) {
      console.log('[touch] x=' + Math.round(imageX) + ' y=' + Math.round(imageY) + ' hit=' + result.hit);
    }

    if (result.hit) {
      this._handleDiffHit(result.diffId);
      if (isAllFound(this.foundSet, this.levelData.totalDifferences)) {
        this._startVictoryCountdown();
      }
    } else {
      this._handleMiss(touchX, touchY);
    }
  }

  _handleToolbarTouch(touchX, touchY) {
    for (var btnIndex = 0; btnIndex < this._btns.length; btnIndex++) {
      var button = this._btns[btnIndex];
      var dx = touchX - button.cx;
      var dy = touchY - button.cy;
      if (dx * dx + dy * dy > button.r * button.r) continue;

      if (button.id === 'back') this._onBack();
      else if (button.id === 'timer') this._onAddTime();
      else if (button.id === 'hint') this._useHint();
      else if (button.id === 'sound') toggleBgm();
      return true;
    }
    return false;
  }

  _getTouchedImageOrigin(touchX, touchY) {
    var layout = this.layout;
    if (touchX >= layout.top.ox && touchX <= layout.top.ox + layout.displayW &&
        touchY >= layout.top.oy && touchY <= layout.top.oy + layout.displayH) {
      return { x: layout.top.ox, y: layout.top.oy };
    }
    if (touchX >= layout.bottom.ox && touchX <= layout.bottom.ox + layout.displayW &&
        touchY >= layout.bottom.oy && touchY <= layout.bottom.oy + layout.displayH) {
      return { x: layout.bottom.ox, y: layout.bottom.oy };
    }
    return null;
  }

  _handleDiffHit(diffId) {
    this.foundSet.add(diffId);
    vibrateShort();
    playHitSound();
    if (this.hintHighlightId === diffId) this.hintHighlightId = -1;
    this._addHitHearts(diffId);
    this._comboCount = this._lastHit ? this._comboCount + 1 : 1;
    if (this._comboCount >= 2) {
      this._comboAnim = 0;
      this._comboHudStart = Date.now();
    }
    this._lastHit = true;
  }

  _addHitHearts(diffId) {
    var hitDiff = this._findDiffById(diffId);
    if (!hitDiff || !this.layout) return;

    var center = this._getDiffCenter(hitDiff);
    if (!center) return;

    var displayScale = this.layout.displayW / this._imgW;
    this.hitHearts.push(
      {
        sx: this.layout.top.ox + center.x * displayScale,
        sy: this.layout.top.oy + center.y * displayScale + 8,
        scale: 0,
        age: 0,
      },
      {
        sx: this.layout.bottom.ox + center.x * displayScale,
        sy: this.layout.bottom.oy + center.y * displayScale + 8,
        scale: 0,
        age: 0,
      }
    );
  }

  _findDiffById(diffId) {
    for (var diffIndex = 0; diffIndex < this.differences.length; diffIndex++) {
      if (this.differences[diffIndex].id === diffId) return this.differences[diffIndex];
    }
    return null;
  }

  _getDiffCenter(diff) {
    if (diff.type === 'circle' && diff.center) return { x: diff.center.x, y: diff.center.y };
    if (diff.type !== 'polygon' || !diff.vertices || diff.vertices.length === 0) return null;

    var centerX = 0;
    var centerY = 0;
    for (var vertexIndex = 0; vertexIndex < diff.vertices.length; vertexIndex++) {
      centerX += diff.vertices[vertexIndex].x;
      centerY += diff.vertices[vertexIndex].y;
    }
    return { x: centerX / diff.vertices.length, y: centerY / diff.vertices.length };
  }

  _startVictoryCountdown() {
    var now = Date.now();
    this.timeLeft = Math.max(0, this.totalTime - (now - this._startTime) / 1000);
    this._finalTimeUsed = this.totalTime - Math.floor(this.timeLeft);
    this._timerFrozen = true;
    this._victoryCountdown = 2000;
    this._particles = [];
    var emojis = ['🌸','✨','🎉','💫','🌺'];
    for (var particleIndex = 0; particleIndex < 35; particleIndex++) {
      this._particles.push({
        x: Math.random() * sw(),
        y: -20 - Math.random() * 100,
        vx: (Math.random() - 0.5) * 6,
        vy: Math.random() * 3 + 1,
        emoji: emojis[Math.floor(Math.random() * emojis.length)],
        sz: 8 + Math.random() * 10,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.05,
      });
    }
  }

  _handleMiss(touchX, touchY) {
    vibrateLong();
    playMissSound();
    this.missHearts.push({
      sx: touchX,
      sy: touchY,
      scale: 1,
      age: 0,
      phase: 'full',
      splitX: 0,
      alpha: 1,
    });
    this._comboCount = 0;
    this._comboHudStart = 0;
    this._lastHit = false;
  }

  _onBack() {
    this._comboCount = 0;
    this._comboHudStart = 0;
    tt.offTouchStart(this._onTouch);
    var worldIdx = parseInt(this.levelId.split('/')[0].replace('chapter-',''),10) - 1;
    GameGlobal.main.switchTo('world', { worldIdx: worldIdx });
  }

  async _onAddTime() {
    if (consumeTimeTicket()) {
      this._tickets = getTickets();
      this._grantAddTime();
      this._showToast('加时 +30s');
      return;
    }

    var reward = await showRewardVideoAd();
    if (!reward.completed) return;
    this._grantAddTime();
  }

  _grantAddTime() {
    this.totalTime += 30;
    this.timeLeft += 30;
    this._addTimeCount++;
  }

  async _useHint() {
    if (consumeHintTicket()) {
      this._tickets = getTickets();
      this._hintUsedCount++;
      this._showRandomHint();
      this._showToast('已使用提示券');
      return;
    }

    var reward = await showRewardVideoAd();
    if (!reward.completed) return;
    this._hintUsedCount++;
    this._showRandomHint();
  }

  _showRandomHint() {
    var unfoundDiffs = [];
    for (var diffIndex = 0; diffIndex < this.differences.length; diffIndex++) {
      if (!this.foundSet.has(this.differences[diffIndex].id)) {
        unfoundDiffs.push(this.differences[diffIndex]);
      }
    }
    if (unfoundDiffs.length) {
      var hintDiff = unfoundDiffs[Math.floor(Math.random() * unfoundDiffs.length)];
      this.hintHighlightId = hintDiff.id;
      this.hintHighlightEnd = Date.now() + 3000;
    }
  }

  _showToast(title) {
    if (typeof tt !== 'undefined' && tt.showToast) {
      tt.showToast({ title: title, icon: 'none' });
    }
  }
}
