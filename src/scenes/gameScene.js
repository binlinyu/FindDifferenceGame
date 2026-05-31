/**
 * 游戏主场景
 */

import { baseEdge, sw, sh, clamp, guard, C, drawBgPaws } from '../config/theme';
import { getLevel } from '../core/levelManager';
import { loadLevelData, findHit, isAllFound } from '../core/validator';
import { showRewardVideoAd, vibrateShort, vibrateLong, saveProgress, saveFirstScore, playHitSound, playMissSound, playCompleteSound, playTimeUpSound, isBgmOn, toggleBgm } from '../core/platformAPI';
// HINT_COOLDOWN removed — hint has no limits now

var IMG_W = 375, IMG_H = 300;
var sysInfo = null;
var menuLayout = null;

export default class GameScene {
  constructor(params) {
    this.levelId = params.levelId || 'level-001';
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

    this.imgOriginal = null; this.imgAltered = null;
    this._imgW = null; this._imgH = null;  // 图片加载后才赋值，避免提前用错误尺寸反归一化
    this.layout = null;

    this.hintHighlightId = -1; this.hintHighlightEnd = 0;
    this._victoryCountdown = 0;
    this._particles = [];
    this._flashStart = -1;

    this._btns = [];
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
    this._lastHit = true;

    this._loadImages();
    this._computeLayout();
    tt.onTouchStart(this._onTouch);
    this._startTime = Date.now(); this._lastFrame = this._startTime;
    this._ready = true;
  }

  // ★ 将百分比坐标（0-10000）反归一化为实际图片像素坐标
  _denormalizeDiffs() {
    if (!this.differences) return;
    var iw = this._imgW, ih = this._imgH, scale = 10000;
    var result = [];
    for (var i = 0; i < this.differences.length; i++) {
      var d = this.differences[i];
      var r = { id: d.id, type: d.type };
      if (d.type === 'circle' && d.center) {
        r.center = { x: d.center.x / scale * iw, y: d.center.y / scale * ih };
        r.radius = d.radius / scale * Math.min(iw, ih);
      } else if (d.type === 'polygon' && d.vertices) {
        r.vertices = [];
        for (var j = 0; j < d.vertices.length; j++) {
          r.vertices.push({ x: d.vertices[j].x / scale * iw, y: d.vertices[j].y / scale * ih });
        }
      }
      result.push(r);
    }
    this.differences = result;
    this._diffsNormalized = true;
    if (result.length > 0) console.log('[diffs] denormalized, first center: x=' + Math.round((result[0].vertices?result[0].vertices[0].x+result[0].vertices[2].x:result[0].center.x*2)/2) + ' y=' + Math.round((result[0].vertices?result[0].vertices[0].y+result[0].vertices[2].y:result[0].center.y*2)/2));
  }

  _denormalizeIfReady() {
    if (!this._diffsNormalized && this.differences && this._imgW && this._imgH) {
      this._denormalizeDiffs();
    }
  }

  update() {
    if (!this._ready || this.isEnded) return;
    var now = Date.now(), dt = (now - this._lastFrame) / 1000;
    this._lastFrame = now;
    this.timeLeft = Math.max(0, this.totalTime - (now - this._startTime) / 1000);
    if (this.timeLeft <= 0) { this._endGame(false); return; }
    for (var hi = this.hitHearts.length - 1; hi >= 0; hi--) { var h = this.hitHearts[hi]; h.age += dt * 1000; h.scale = Math.min(1, h.age / 400); }
    for (var mi = this.missHearts.length - 1; mi >= 0; mi--) { var m = this.missHearts[mi]; m.age += dt * 1000; if (m.phase === 'full' && m.age >= 100) { m.phase = 'split'; m.age = 0; } if (m.phase === 'split') { m.splitX += 80 * dt; m.alpha = Math.max(0, 1 - m.age / 200); if (m.age >= 200) this.missHearts.splice(mi, 1); } }
    if (this._comboAnim >= 0) { this._comboAnim += dt * 1000; if (this._comboAnim > 200) this._comboAnim = -1; }
    if (this.hintHighlightId >= 0 && now >= this.hintHighlightEnd) this.hintHighlightId = -1;
    if (this.timeLeft <= 10 && this.timeLeft > 0 && this._flashStart < 0) this._flashStart = now;
    if (this.timeLeft > 10) this._flashStart = -1;
    if (this._victoryCountdown > 0) {
      this._victoryCountdown -= dt * 1000;
      for (var pi = this._particles.length - 1; pi >= 0; pi--) {
        var pt = this._particles[pi];
        pt.x += pt.vx; pt.vy += 0.08; pt.y += pt.vy;
        pt.rot += pt.vr;
        if (pt.y > sh() + 40) this._particles.splice(pi, 1);
      }
      if (this._victoryCountdown <= 0) this._endGame(true);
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

  destroy() { tt.offTouchStart(this._onTouch); }

  _loadImages() {
    var origRel = this.levelData.images && this.levelData.images.original;
    var altRel = this.levelData.images && this.levelData.images.altered;
    if (!origRel || !altRel) { this._genPlaceholders(); return; }
    var P = 'assets/images/levels/', hasFailed = false, self = this;
    var origSrc = origRel.indexOf('assets/') === 0 ? origRel : P + origRel;
    var altSrc = altRel.indexOf('assets/') === 0 ? altRel : P + altRel;
    function fallback() { if (hasFailed) return; hasFailed = true; self._genPlaceholders(); }
    function updateCoord() { if (self._imgW && self._imgH) { self._computeLayout(); self._denormalizeIfReady(); } }
    try { var oi = tt.createImage(); oi.onload = function() { if (!hasFailed) { self.imgOriginal = oi; self._imgW = oi.width; self._imgH = oi.height; updateCoord(); } }; oi.onerror = fallback; oi.src = origSrc; } catch(e) { fallback(); }
    try { var ai = tt.createImage(); ai.onload = function() { if (!hasFailed) { self.imgAltered = ai; if (!self._imgW) { self._imgW = ai.width; self._imgH = ai.height; updateCoord(); } } }; ai.onerror = fallback; ai.src = altSrc; } catch(e) { fallback(); }
    setTimeout(function() { if (!hasFailed && (!self.imgOriginal || !self.imgAltered)) fallback(); }, 1000);
  }

  _genPlaceholders() {
    var self = this;
    try {
      var oc = tt.createCanvas(); oc.width = IMG_W; oc.height = IMG_H; var octx = oc.getContext('2d'); self._drawScene(octx);
      var ac = tt.createCanvas(); ac.width = IMG_W; ac.height = IMG_H; var actx = ac.getContext('2d'); actx.drawImage(oc, 0, 0); self._applyDiffs(actx);
      self.imgOriginal = oc; self.imgAltered = ac;
    } catch(e) { var fc = tt.createCanvas(); fc.width = IMG_W; fc.height = IMG_H; var fctx = fc.getContext('2d'); fctx.fillStyle = '#252830'; fctx.fillRect(0,0,IMG_W,IMG_H); self.imgOriginal = fc; self.imgAltered = fc; }
  }

  _drawScene(ctx) {
    var gw = IMG_W, gh = IMG_H;
    var sky = ctx.createLinearGradient(0,0,0,guard(gh*0.55)); sky.addColorStop(0,'#4A90D9'); sky.addColorStop(1,'#B3D9FF'); ctx.fillStyle = sky; ctx.fillRect(0,0,gw,gh);
    ctx.fillStyle = '#FFD93D'; ctx.beginPath(); ctx.arc(320,70,35,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#FFF'; [[60,60,1],[180,40,0.7],[250,90,0.85]].forEach(function(c){ctx.beginPath();ctx.arc(c[0],c[1],18*c[2],0,Math.PI*2);ctx.arc(c[0]+22*c[2],c[1]-5*c[2],14*c[2],0,Math.PI*2);ctx.arc(c[0]+40*c[2],c[1],18*c[2],0,Math.PI*2);ctx.fill();});
    ctx.fillStyle = '#6B8E6B'; ctx.beginPath(); ctx.moveTo(0,350); ctx.lineTo(60,280); ctx.lineTo(140,330); ctx.lineTo(200,260); ctx.lineTo(280,310); ctx.lineTo(340,270); ctx.lineTo(gw,300); ctx.lineTo(gw,400); ctx.lineTo(0,400); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7EC850'; ctx.fillRect(0,370,gw,gh-370);
  }

  _applyDiffs(ctx) { if (!this.differences) return; for (var i = 0; i < this.differences.length; i++) { var d = this.differences[i]; if (d.type !== 'circle') continue; var cx = d.center.x, cy = d.center.y, r = d.radius; ctx.fillStyle = 'hsl('+(d.id*70%360)+',70%,55%)'; ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.fill(); ctx.strokeStyle = '#FFF'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx-r*0.6,cy-r*0.6); ctx.lineTo(cx+r*0.6,cy+r*0.6); ctx.moveTo(cx+r*0.6,cy-r*0.6); ctx.lineTo(cx-r*0.6,cy+r*0.6); ctx.stroke(); } }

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
          var r2 = hd.radius * sc + 10;
          ctx.beginPath(); ctx.arc(L.top.ox + hd.center.x * sc, L.top.oy + hd.center.y * sc, r2, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.arc(L.bottom.ox + hd.center.x * sc, L.bottom.oy + hd.center.y * sc, r2, 0, Math.PI * 2); ctx.stroke();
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
    var timeStr = '⏱ ' + min + ':' + (sec < 10 ? '0' : '') + sec;
    var timerColor = this.timeLeft <= 10 ? '#E8735A' : '#5D4037';
    var flashElapsed = this._flashStart > 0 ? Date.now() - this._flashStart : 9999;
    var isBlinking = flashElapsed < 3000 && this.timeLeft <= 10;
    if (!isBlinking || Math.floor(Date.now() / 300) % 2 === 0) {
      ctx.fillStyle = isBlinking ? '#E8735A' : timerColor;
      ctx.font = 'bold ' + fsData + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(timeStr, timerX, cy);
    }
    this._timerBounds = { cx: timerX, cy: cy, r: 40 };

    // 💡 提示（3/4）
    var hintR = 20, hintCX = barX + barW * 5 / 8, hintCY = cy;
    ctx.fillStyle = '#A0887A'; ctx.font = '22px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('💡', hintCX, hintCY + 1);

    // 🔊 音效（4/4）
    var soundR = 16, soundCX = barX + barW * 7 / 8, soundCY = cy;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(soundCX, soundCY, soundR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5D4037'; ctx.font = '18px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(isBgmOn() ? '🔊' : '🔇', soundCX, soundCY + 1);

    // 连击气泡
    if (this._comboCount >= 2) {
      var bubCX = hintCX, bubCY = barTop - 18, bubW = 36, bubH = 22, bubR2 = 11, bubS = 1;
      if (this._comboAnim >= 0 && this._comboAnim < 200) { var t2 = this._comboAnim / 200; bubS = 1 + Math.sin(t2 * Math.PI) * 0.25; }
      ctx.save(); ctx.translate(bubCX, bubCY); ctx.scale(bubS, bubS); ctx.translate(-bubCX, -bubCY);
      ctx.fillStyle = '#F5A623'; ctx.beginPath(); ctx.arc(bubCX - bubW/2 + bubR2, bubCY, bubR2, 0, Math.PI*2); ctx.fill(); ctx.arc(bubCX + bubW/2 - bubR2, bubCY, bubR2, 0, Math.PI*2); ctx.fill();
      ctx.fillRect(bubCX - bubW/2 + bubR2, bubCY - bubR2, bubW - bubR2*2, bubH); ctx.fillRect(bubCX - bubW/2, bubCY, bubW, bubR2);
      ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 11px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('×' + this._comboCount, bubCX, bubCY); ctx.restore();
    }

    this._btns = [
      { id: 'back', cx: backX + 8, cy: cy, r: 18 },
      { id: 'timer', cx: timerX, cy: cy, r: 40 },
      { id: 'hint', cx: hintCX, cy: hintCY, r: hintR },
      { id: 'sound', cx: soundCX, cy: soundCY, r: soundR }
    ];
  }

  _renderEnd(ctx) {
    var W = sw(), H = sh(), B = baseEdge(), won = this.foundSet.size >= this.levelData.totalDifferences;
    if (!won) { ctx.fillStyle = 'rgba(200,140,80,0.3)'; ctx.fillRect(0, 0, W, H); }
    ctx.fillStyle = 'rgba(80,50,30,0.65)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = won ? C.success : C.primary; ctx.font = 'bold ' + clamp(Math.round(B * 0.07), 22, 36) + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(won ? '恭喜过关！' : '时间到！', W / 2, H / 2 - 20);
    ctx.fillStyle = '#FFFFFF'; ctx.font = clamp(Math.round(B * 0.035), 13, 18) + 'px Arial';
    ctx.fillText('找到 ' + this.foundSet.size + '/' + this.levelData.totalDifferences + ' 处差异', W / 2, H / 2 + 15);
    if (!this._endTimer) { var self = this; this._endTimer = setTimeout(function() { GameGlobal.main.switchTo('result', { levelId: self.levelId, levelNum: self.levelNum, won: won, stars: self._stars, score: self._score, found: self.foundSet.size, total: self.levelData.totalDifferences, timeUsed: self._finalTimeUsed, timeLimit: self.levelData.timeLimit, accuracy: self._accuracy, hintUsed: self._hintUsedCount, addTime: self._addTimeCount, speedScore: self._speedScore, hitScore: self._hitScore, bonusScore: self._bonusScore }); }, 1500); }
  }

  _endGame(won) {
    if (this.isEnded) return; this.isEnded = true; tt.offTouchStart(this._onTouch);
    this._finalTimeUsed = this.totalTime - Math.floor(this.timeLeft);

    // ── 速度分 (40) ──
    var timeRatio = this.timeLeft / this.totalTime;
    var speedScore = 0;
    if (won) {
      if (timeRatio >= 0.7) speedScore = 40;
      else if (timeRatio >= 0.5) speedScore = 30;
      else if (timeRatio >= 0.3) speedScore = 20;
      else speedScore = 10;
    }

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
    if (this._hintUsedCount === 0 && this._addTimeCount === 0) bonusScore = 20;
    else if (this._hintUsedCount === 0 || this._addTimeCount === 0) bonusScore = 10;

    this._score = speedScore + hitScore + bonusScore;
    this._speedScore = speedScore;
    this._hitScore = hitScore;
    this._bonusScore = bonusScore;

    // ── 四档星星 ──
    if (this._score < 40) this._stars = 0;
    else if (this._score < 60) this._stars = 1;
    else if (this._score < 80) this._stars = 2;
    else this._stars = 3;

    this._accuracy = Math.round(accuracy * 100);
    if (won) playCompleteSound(); else playTimeUpSound();
    if (won) saveFirstScore(this.levelId, this._score);
    var nextId = this._getNextLevelId();
    saveProgress(this.levelId, this._stars, won, nextId);
  }

  _getNextLevelId() {
    var parts = this.levelId.split('/');
    var chapterId = parts[0];
    var lNum = parseInt(parts[1].replace('level-', ''), 10);
    if (lNum >= 12) {
      // 当前章节最后关 → 尝试解锁下一章节第一关
      var nextChapterNum = parseInt(chapterId.replace('chapter-', ''), 10) + 1;
      return chapterId + '/level-' + (lNum + 1);
    }
    return chapterId + '/level-' + (lNum + 1);
  }

  _onTouch(event) {
    if (this.isEnded || !event.touches || !event.touches.length || !this._diffsNormalized) return;
    var touch = event.touches[0], tx = touch.clientX != null ? touch.clientX : (touch.x != null ? touch.x : 0), ty = touch.clientY != null ? touch.clientY : (touch.y != null ? touch.y : 0);
    for (var i = 0; i < this._btns.length; i++) { var b = this._btns[i], dx = tx - b.cx, dy = ty - b.cy; if (dx * dx + dy * dy <= b.r * b.r) { if (b.id === 'back') { this._onBack(); } else if (b.id === 'timer') { this._onAddTime(); } else if (b.id === 'hint') { this._useHint(); } else if (b.id === 'sound') { toggleBgm(); } return; } }
    if (!this.layout) return;
    var L = this.layout, imgOx, imgOy;
    if (tx >= L.top.ox && tx <= L.top.ox + L.displayW && ty >= L.top.oy && ty <= L.top.oy + L.displayH) { imgOx = L.top.ox; imgOy = L.top.oy; }
    else if (tx >= L.bottom.ox && tx <= L.bottom.ox + L.displayW && ty >= L.bottom.oy && ty <= L.bottom.oy + L.displayH) { imgOx = L.bottom.ox; imgOy = L.bottom.oy; }
    else return;
    this.totalClicks++;
    var ix = (tx - imgOx) * this._coordScale, iy = (ty - imgOy) * this._coordScale, result = findHit(ix, iy, this.differences, this.foundSet);
    if (this.totalClicks <= 3) console.log('[touch] tx=' + tx + ' ty=' + ty + ' imgOx=' + imgOx + ' imgOy=' + imgOy + ' → ix=' + Math.round(ix) + ' iy=' + Math.round(iy) + ' hit=' + result.hit);
    if (result.hit) {
      this.foundSet.add(result.diffId); vibrateShort(); playHitSound(); if (this.hintHighlightId === result.diffId) this.hintHighlightId = -1;
      var hitDiff = null; for (var di = 0; di < this.differences.length; di++) { if (this.differences[di].id === result.diffId) { hitDiff = this.differences[di]; break; } }
      if (hitDiff && this.layout) { var hs = this.layout.displayW / this._imgW, hx, hy; if (hitDiff.type === 'circle' && hitDiff.center) { hx = hitDiff.center.x; hy = hitDiff.center.y; } else if (hitDiff.type === 'polygon' && hitDiff.vertices) { hx = 0; hy = 0; for (var vi = 0; vi < hitDiff.vertices.length; vi++) { hx += hitDiff.vertices[vi].x; hy += hitDiff.vertices[vi].y; } hx /= hitDiff.vertices.length; hy /= hitDiff.vertices.length; } if (hx !== undefined) { this.hitHearts.push({ sx: L.top.ox + hx * hs, sy: L.top.oy + hy * hs + 8, scale: 0, age: 0 }, { sx: L.bottom.ox + hx * hs, sy: L.bottom.oy + hy * hs + 8, scale: 0, age: 0 }); } }
      this._comboCount = this._lastHit ? this._comboCount + 1 : 1; if (this._comboCount === 1) this._comboAnim = 0; this._lastHit = true;
      if (isAllFound(this.foundSet, this.levelData.totalDifferences)) {
        this._victoryCountdown = 2000;
        this._particles = [];
        var emojis = ['🌸','✨','🎉','💫','🌺'];
        for (var pi = 0; pi < 35; pi++) {
          this._particles.push({
            x: Math.random() * sw(), y: -20 - Math.random() * 100,
            vx: (Math.random() - 0.5) * 6, vy: Math.random() * 3 + 1,
            emoji: emojis[Math.floor(Math.random() * emojis.length)],
            sz: 8 + Math.random() * 10, rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.05,
          });
        }
      }
    } else { vibrateLong(); playMissSound(); this.missHearts.push({ sx: tx, sy: ty, scale: 1, age: 0, phase: 'full', splitX: 0, alpha: 1 }); this._comboCount = 0; this._lastHit = false; }
  }

  _onBack() { this._comboCount = 0; tt.offTouchStart(this._onTouch); var wi = parseInt(this.levelId.split('/')[0].replace('chapter-',''),10) - 1; GameGlobal.main.switchTo('world', { worldIdx: wi }); }

  async _onAddTime() { var r = await showRewardVideoAd(); if (!r.completed) return; this.totalTime += 30; this.timeLeft += 30; this._addTimeCount++; }

  async _useHint() { var r = await showRewardVideoAd(); if (!r.completed) return; this._hintUsedCount++; var unfound = []; for (var i = 0; i < this.differences.length; i++) { if (!this.foundSet.has(this.differences[i].id)) unfound.push(this.differences[i]); } if (unfound.length) { var t = unfound[Math.floor(Math.random() * unfound.length)]; this.hintHighlightId = t.id; this.hintHighlightEnd = Date.now() + 3000; } }
}
