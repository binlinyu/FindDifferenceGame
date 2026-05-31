/**
 * 首页 — 章节卡片
 */

import { baseEdge, sw, sh, safeTop, safeBot, clamp, guard, C, roundRect, drawBgPaws } from '../config/theme';
import { isBgmOn, toggleBgm, claimDailyTask, isDailyTaskDone, claimOnceTask, isOnceTaskDone, addToDesktop, subscribeMessage } from '../core/platformAPI';
import { getLevelList } from '../core/levelManager';
import { getProgress } from '../core/platformAPI';
import { WORLDS } from '../config/worlds';

var WORLD_EMOJIS = ['🌸', '☀️', '🍂', '❄️'];

export default class HomeScene {
  constructor() {
    this.progress = null;
    this.initDone = false;
    this.cards = [];
    this._cardImgs = {};

    // 每日福利菜单
    this._menuShown = false;
    this._menuBtnBounds = null;
    this._menuAnim = 0;
    this._menuDone = {};
    this._pageIdx = 0;
    this._pages = 1;
    this._touchStartX = -1;
    this._soundBtnBounds = null;
    this._menuCloseBounds = null;
    this._menuItemBounds = [];
    this._onTouch = this._onTouch.bind(this);
  }

  async init() {
    var levels = getLevelList();
    this.progress = getProgress();

    // 菜单任务状态：桌面/订阅为一次性，侧边栏为每日
    this._menuDone = {
      desktop: isOnceTaskDone('desktop'),
      subscribe: isOnceTaskDone('subscribe'),
      sidebar: isDailyTaskDone('sidebar'),
    };

    this._buildCards(levels);
    this.initDone = true;
    tt.onTouchStart(this._onTouch);
    this._onSwipeEnd = this._onSwipeEnd.bind(this);
    tt.onTouchEnd(this._onSwipeEnd);
    console.log('[homeScene] init done, worlds:', WORLDS.length);
  }

  _buildCards(levels) {
    var cards = [];
    for (var w = 0; w < WORLDS.length; w++) {
      var startIdx = w * 12;
      var worldLevels = levels.slice(startIdx, startIdx + 12);
      if (worldLevels.length === 0) break;

      // 计算进度
      var total = worldLevels.length;
      var completed = 0, starSum = 0, starCount = 0;
      for (var i = 0; i < worldLevels.length; i++) {
        var lid = worldLevels[i].id;
        var levelNum = startIdx + i + 1;
        var stars = (this.progress.stars || {})[lid] || 0;
        if (stars > 0) { completed++; starSum += stars; starCount++; }
      }
      var avgStar = starCount > 0 ? Math.round(starSum / starCount) : 0;

      // 锁状态
      var unlocked = w === 0;
      if (!unlocked) {
        // 前一章全部完成才能解锁本章
        var prevIdx = (w - 1) * 12;
        var prevLevels = levels.slice(prevIdx, prevIdx + 12);
        var prevAll = true;
        for (var j = 0; j < prevLevels.length; j++) {
          if (((this.progress.stars || {})[prevLevels[j].id] || 0) <= 0) { prevAll = false; break; }
        }
        unlocked = prevAll;
      }

      var finished = completed >= total;

      // 下一关编号（用于显示封面图）
      var nextLevelNum = completed + 1;  // 章节内关号
      var nextLevelId = WORLDS[w].id + '/level-' + nextLevelNum;

      cards.push({
        worldIdx: w,
        startIdx: startIdx,
        levels: worldLevels,
        total: total,
        completed: completed,
        avgStar: avgStar,
        unlocked: unlocked,
        finished: finished,
        nextLevelId: nextLevelId,
        nextLevelNum: nextLevelNum,
      });

      // 预加载封面图
      this._loadCardImage(nextLevelId);
    }
    this.cards = cards;
  }

  _loadCardImage(levelId) {
    var src = 'assets/images/levels/' + levelId + '/original.jpg';
    try {
      var img = tt.createImage();
      var self = this;
      img.onload = function() { self._cardImgs[levelId] = img; };
      img.onerror = function() {};
      img.src = src;
    } catch (e) {}
  }

  update() {}

  render(ctx) {
    var B = baseEdge(), W = sw(), H = sh();

    // 背景
    ctx.fillStyle = '#FFF8F0';
    ctx.fillRect(0, 0, W, H);
    drawBgPaws(ctx, W, H);

    // 标题
    var st = safeTop();
    var titleSize = clamp(Math.round(B * 0.07), 22, 36);
    var titleY = st + H * 0.06;
    ctx.fillStyle = C.text;
    ctx.font = 'bold ' + titleSize + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('好眼力 找不同', W / 2, titleY);

    if (!this.initDone) return;

    // 章节卡片（2列网格）
    var cols = 2;
    var gapX = 12, gapY = 50;
    var cardW = Math.floor((W - gapX * (cols + 1)) / cols);
    var cardH = Math.round(cardW * 0.85);
    var rowsPerPage = 3;
    var perPage = cols * rowsPerPage;  // 6 关一页
    this._pages = Math.max(1, Math.ceil(this.cards.length / perPage));
    if (this._pageIdx >= this._pages) this._pageIdx = 0;
    var startIdx = this._pageIdx * perPage;
    var endIdx = Math.min(startIdx + perPage, this.cards.length);
    var rowsUsed = 3;  // 固定 2×3 网格
    var totalGridH = rowsUsed * cardH + (rowsUsed - 1) * gapY;
    var titleBotY = titleY + titleSize / 2;
    var availGridH = H - titleBotY - 20;
    var cardStartY = titleBotY + 10 + Math.max(0, (availGridH - 10 - totalGridH) / 2);

    for (var i = startIdx; i < endIdx; i++) {
      var c = this.cards[i];
      var col = i % cols, row = Math.floor((i - startIdx) / cols);
      var cx = gapX + col * (cardW + gapX);
      var cy = cardStartY + row * (cardH + gapY);

      // 章节标题（卡片上方居中）
      var worldName = WORLDS[c.worldIdx] ? WORLDS[c.worldIdx].name : '';
      var emoji = WORLD_EMOJIS[c.worldIdx] || '📦';
      ctx.fillStyle = '#5D4037'; ctx.font = 'bold 16px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(emoji + ' ' + worldName, cx + cardW / 2, cy - 6);

      // 卡片阴影
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      roundRect(ctx, cx + 2, cy + 2, cardW, cardH, 12);
      ctx.fill();

      // 卡片原图（铺满整张卡）
      ctx.save();
      ctx.beginPath(); roundRect(ctx, cx, cy, cardW, cardH, 12); ctx.closePath(); ctx.clip();
      var img = this._cardImgs[c.nextLevelId];
      if (img) {
        var ir = img.width / img.height, iw = cardW, ih = cardW / ir;
        if (ih < cardH) { ih = cardH; iw = cardH * ir; }
        ctx.drawImage(img, cx + (cardW - iw) / 2, cy + (cardH - ih) / 2, iw, ih);
      } else {
        ctx.fillStyle = '#E8E0D6'; ctx.fillRect(cx, cy, cardW, cardH);
      }

      // 状态叠加
      var worldName = WORLDS[c.worldIdx] ? WORLDS[c.worldIdx].name : '';
      var emoji = WORLD_EMOJIS[c.worldIdx] || '📦';
      if (!c.unlocked) {
        ctx.fillStyle = 'rgba(200,200,200,0.6)'; ctx.fillRect(cx, cy, cardW, cardH);
        ctx.restore();
        // 锁图标
        ctx.fillStyle = '#FFF'; ctx.font = '26px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🔒', cx + cardW / 2, cy + cardH / 2 - 10);
        // 进度（锁定也显示）
        ctx.fillStyle = '#FFF'; ctx.font = '24px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText(c.completed + ' / ' + c.total, cx + cardW / 2, cy + cardH - 8);
        continue;
      } else if (c.finished) {
        ctx.fillStyle = 'rgba(253,203,110,0.25)'; ctx.fillRect(cx, cy, cardW, cardH);
        ctx.restore();
        ctx.strokeStyle = '#E0A800'; ctx.lineWidth = 3;
        roundRect(ctx, cx + 1.5, cy + 1.5, cardW - 3, cardH - 3, 12); ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(cx, cy, cardW, cardH);
        ctx.restore();
      }

      // 进度（图片底部居中）
      ctx.fillStyle = '#FFF'; ctx.font = '24px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(c.completed + ' / ' + c.total, cx + cardW / 2, cy + cardH - 8);
    }

    // 分页圆点
    var rowsUsed = Math.ceil(Math.min(perPage, this.cards.length - startIdx) / cols);
    var dotY = cardStartY + (endIdx - startIdx) * (cardH + gapY) - gapY + 15;
    var dotR = 4, dotGap = 10;
    var dotStartX = W / 2 - (this._pages * (dotR * 2 + dotGap) - dotGap) / 2 + dotR;
    for (var di = 0; di < this._pages; di++) {
      ctx.fillStyle = di === this._pageIdx ? '#C49A6C' : 'rgba(196,154,108,0.3)';
      ctx.beginPath(); ctx.arc(dotStartX + di * (dotR * 2 + dotGap), dotY, dotR, 0, Math.PI * 2); ctx.fill();
    }

    // 音效开关 + 每日福利菜单
    this._renderSoundBtn(ctx, W, B);
    this._renderMenuBtn(ctx, W, B);
    this._renderMenuPopup(ctx, W, B);
  }

  _renderSoundBtn(ctx, W, B) {
    var r2 = Math.round(B * 0.044);
    var giftX = W - r2 - 12;              // 礼物按钮中心 X（与 _renderMenuBtn 对齐）
    var bx2 = giftX - 2 * r2 - 20;        // 礼物左边缘 - 20px 间隙 - 自身半径
    var by2 = safeTop() + clamp(Math.round(B * 0.12), 60, 100);
    this._soundBtnBounds = { cx: bx2, cy: by2, r: r2 };
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(bx2, by2, r2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5D4037';
    ctx.font = (r2 * 0.9) + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(isBgmOn() ? '🔊' : '🔇', bx2, by2 + 1);
  }

  _renderMenuBtn(ctx, W, B) {
    this._menuAnim += 0.03;
    var pulse = 1 + Math.sin(this._menuAnim * 3) * 0.12;
    var r = Math.round(B * 0.044);
    var bx = W - r - 12;
    var by = safeTop() + clamp(Math.round(B * 0.12), 60, 100);
    this._menuBtnBounds = { cx: bx, cy: by, r: r };
    ctx.save();
    ctx.translate(bx, by); ctx.scale(pulse, pulse); ctx.translate(-bx, -by);
    var grad = ctx.createRadialGradient(bx - r*0.3, by - r*0.3, 0, bx, by, r);
    grad.addColorStop(0, '#FF6B6B'); grad.addColorStop(1, '#E05555');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFF';
    ctx.font = (r * 0.8) + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🎁', bx, by + 2);
    ctx.restore();
  }

  _renderMenuPopup(ctx, W, B) {
    if (!this._menuShown) return;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, sh());
    var items = [
      { id: 'desktop', icon: '📌', label: '添加到桌面', reward: '⏱+30s  💡+1' },
      { id: 'subscribe', icon: '🔔', label: '订阅', reward: '⏱+30s  💡+1' },
      { id: 'sidebar', icon: '🌸', label: '侧边栏领福利', reward: '💡+1' },
    ];
    var pw = Math.round(B * 0.72), ph = Math.round(B * 0.9);
    var px = (W - pw) / 2, py = (sh() - ph) / 2;
    ctx.fillStyle = '#FFF'; roundRect(ctx, px, py, pw, ph, 14); ctx.fill();
    // title
    ctx.fillStyle = '#2D3436'; ctx.font = 'bold ' + clamp(Math.round(B * 0.045), 16, 24) + 'px Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText('🎁 每日福利', px + pw / 2, py + 16);
    // items
    var iy = py + 56;
    this._menuItemBounds = [];
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var done = this._menuDone[item.id];
      var ix = px + 16, iw = pw - 32, ih = Math.round((ph - 80) / items.length) - 4;
      var ibx = ix, iby = iy + i * (ih + 10);
      ctx.fillStyle = done ? 'rgba(200,200,200,0.15)' : 'rgba(253,203,110,0.1)';
      roundRect(ctx, ibx, iby, iw, ih, 10); ctx.fill();
      if (!done) { ctx.strokeStyle = '#FDCB6E'; ctx.lineWidth = 1; roundRect(ctx, ibx, iby, iw, ih, 10); ctx.stroke(); }
      ctx.fillStyle = done ? '#B0B0B0' : '#2D3436';
      ctx.font = '18px Arial'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(item.icon + ' ' + item.label, ibx + 12, iby + ih * 0.33);
      ctx.fillStyle = done ? '#B0B0B0' : '#8B7B6B';
      ctx.font = '13px Arial';
      ctx.fillText('奖励: ' + item.reward, ibx + 12, iby + ih * 0.78);
      this._menuItemBounds.push({ x: ibx, y: iby, w: iw, h: ih, id: item.id });
    }
    // close
    ctx.fillStyle = '#636E72'; ctx.font = clamp(Math.round(B * 0.03), 10, 14) + 'px Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText('关闭', px + pw / 2, py + ph - 5);
    this._menuCloseBounds = { x: px, y: py + ph - 30, w: pw, h: 30 };
  }

  _onSwipeEnd(e) {
    var touch = (e.changedTouches && e.changedTouches[0]);
    if (!touch || this._touchStartX < 0) return;
    var endX = touch.clientX != null ? touch.clientX : (touch.x != null ? touch.x : 0);
    var dx = endX - this._touchStartX;
    if (Math.abs(dx) > 40) {
      if (dx < 0 && this._pageIdx < this._pages - 1) this._pageIdx++;
      else if (dx > 0 && this._pageIdx > 0) this._pageIdx--;
    }
    this._touchStartX = -1;
  }

  destroy() {
    tt.offTouchStart(this._onTouch);
    tt.offTouchEnd(this._onSwipeEnd);
  }

  _onTouch(event) {
    var touch = (event.touches && event.touches[0]) || (event.changedTouches && event.changedTouches[0]);
    if (!touch) return;
    var tx = touch.clientX != null ? touch.clientX : (touch.x != null ? touch.x : 0);
    var ty = touch.clientY != null ? touch.clientY : (touch.y != null ? touch.y : 0);

    // 菜单弹窗处理
    if (this._menuShown) {
      // 关闭
      if (this._menuCloseBounds) {
        var mc = this._menuCloseBounds;
        if (tx >= mc.x && tx <= mc.x + mc.w && ty >= mc.y && ty <= mc.y + mc.h) {
          this._menuShown = false; return;
        }
      }
      this._menuShown = false;
      // 选项点击
      if (this._menuItemBounds) {
        for (var mi = 0; mi < this._menuItemBounds.length; mi++) {
          var mitem = this._menuItemBounds[mi];
          if (tx >= mitem.x && tx <= mitem.x + mitem.w && ty >= mitem.y && ty <= mitem.y + mitem.h) {
            var id = mitem.id;
            if (id === 'desktop' || id === 'subscribe') {
              // 一次性任务（添加到桌面 / 订阅）— 置灰后仍调接口但不给奖励
              var already = this._menuDone[id];
              if (id === 'desktop') addToDesktop();
              else subscribeMessage();
              if (!already) {
                var r = claimOnceTask(id);
                if (r.success) {
                  this._menuDone[id] = true;
                  if (typeof tt !== 'undefined' && tt.showToast) tt.showToast({ title: '领取成功！', icon: 'success' });
                }
              }
            } else {
              // 每日任务（侧边栏）
              if (this._menuDone[id]) return;
              var r = claimDailyTask(id);
              if (r.success) {
                this._menuDone[id] = true;
                if (typeof tt !== 'undefined' && tt.showToast) tt.showToast({ title: '领取成功！', icon: 'success' });
              }
            }
            return;
          }
        }
      }
      return;
    }

    // 音效开关
    if (this._soundBtnBounds) {
      var sb = this._soundBtnBounds;
      var dx = tx - sb.cx, dy = ty - sb.cy;
      if (dx * dx + dy * dy <= sb.r * sb.r) {
        toggleBgm();
        return;
      }
    }

    // 菜单按钮
    if (this._menuBtnBounds) {
      var mb = this._menuBtnBounds;
      var dx = tx - mb.cx, dy = ty - mb.cy;
      if (dx * dx + dy * dy <= mb.r * mb.r) {
        this._menuShown = !this._menuShown;
        return;
      }
    }

    this._touchStartX = tx;

    // 点击章节卡片 → 进入该章节
    var W2 = sw(), B2 = baseEdge();
    var cols2 = 2, gapX2 = 12, gapY2 = 50;
    var cardW2 = Math.floor((W2 - gapX2 * (cols2 + 1)) / cols2);
    var cardH2 = Math.round(cardW2 * 0.85);
    var st2 = safeTop();
    var titleSize2 = clamp(Math.round(B2 * 0.07), 22, 36);
    var titleY2 = st2 + sh() * 0.06;
    var rowsUsed2 = 3;
    var totalGridH2 = rowsUsed2 * cardH2 + (rowsUsed2 - 1) * gapY2;
    var titleBotY2 = titleY2 + titleSize2 / 2;
    var availGridH2 = sh() - titleBotY2 - 20;
    var cardStartY2 = titleBotY2 + 10 + Math.max(0, (availGridH2 - 10 - totalGridH2) / 2);

    var perPage2 = cols2 * 3;
    var startIdx2 = this._pageIdx * perPage2;
    var endIdx2 = Math.min(startIdx2 + perPage2, this.cards.length);
    for (var i = startIdx2; i < endIdx2; i++) {
      var c = this.cards[i];
      var col2 = i % cols2, row2 = Math.floor((i - startIdx2) / cols2);
      var cx = gapX2 + col2 * (cardW2 + gapX2);
      var cy = cardStartY2 + row2 * (cardH2 + gapY2);
      if (tx >= cx && tx <= cx + cardW2 && ty >= cy && ty <= cy + cardH2) {
        if (!c.unlocked) {
          if (typeof tt !== 'undefined' && tt.vibrateShort) tt.vibrateShort({ type: 'heavy' });
          if (typeof tt !== 'undefined' && tt.showToast) tt.showToast({ title: '全部通关上一章解锁', icon: 'none' });
          return;
        }
        tt.offTouchStart(this._onTouch);
        GameGlobal.main.switchTo('world', { worldIdx: c.worldIdx });
        return;
      }
    }
  }
}
