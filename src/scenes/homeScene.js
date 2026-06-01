/**
 * 首页 — 章节卡片
 */

import { baseEdge, sw, sh, safeTop, safeBot, clamp, guard, C, roundRect, drawBgPaws } from '../config/theme';
import { isBgmOn, toggleBgm, claimDailyTask, isDailyTaskDone, claimOnceTask, isOnceTaskDone, addToDesktop, subscribeMessage, openSidebar, hasSidebarLaunch, getProgress, showRewardVideoAd, isChapterUnlocked, unlockChapter } from '../core/platformAPI';
import { getLevelList } from '../core/levelManager';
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
    this._unlockingChapter = false;
    this._chapterUnlockCard = null;
    this._chapterUnlockButton = null;
    this._chapterUnlockClose = null;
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

      // 锁状态：只看前一章是否已解锁，不看星级和通关方式
      var chapterId = WORLDS[w].id;
      var prevChapterId = w > 0 && WORLDS[w - 1] ? WORLDS[w - 1].id : null;
      var unlocked = isChapterUnlocked(chapterId, this.progress);
      var canAdUnlock = !unlocked && prevChapterId && isChapterUnlocked(prevChapterId, this.progress);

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
        canAdUnlock: canAdUnlock,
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

    var grid = this._getCardGridLayout(W, H, titleY, titleSize);

    for (var i = grid.startIndex; i < grid.endIndex; i++) {
      var card = this.cards[i];
      var col = i % grid.columns;
      var row = Math.floor((i - grid.startIndex) / grid.columns);
      var cardX = grid.gapX + col * (grid.cardW + grid.gapX);
      var cardY = grid.cardStartY + row * (grid.cardH + grid.gapY);

      // 章节标题（卡片上方居中）
      var worldName = WORLDS[card.worldIdx] ? WORLDS[card.worldIdx].name : '';
      var emoji = WORLD_EMOJIS[card.worldIdx] || '📦';
      ctx.fillStyle = '#5D4037'; ctx.font = 'bold 16px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(emoji + ' ' + worldName, cardX + grid.cardW / 2, cardY - 6);

      // 卡片阴影
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      roundRect(ctx, cardX + 2, cardY + 2, grid.cardW, grid.cardH, 12);
      ctx.fill();

      // 卡片原图（铺满整张卡）
      ctx.save();
      ctx.beginPath(); roundRect(ctx, cardX, cardY, grid.cardW, grid.cardH, 12); ctx.closePath(); ctx.clip();
      var img = this._cardImgs[card.nextLevelId];
      if (img) {
        var imageRatio = img.width / img.height;
        var drawW = grid.cardW;
        var drawH = grid.cardW / imageRatio;
        if (drawH < grid.cardH) {
          drawH = grid.cardH;
          drawW = grid.cardH * imageRatio;
        }
        ctx.drawImage(img, cardX + (grid.cardW - drawW) / 2, cardY + (grid.cardH - drawH) / 2, drawW, drawH);
      } else {
        ctx.fillStyle = '#E8E0D6'; ctx.fillRect(cardX, cardY, grid.cardW, grid.cardH);
      }

      // 状态叠加
      if (!card.unlocked) {
        ctx.fillStyle = 'rgba(200,200,200,0.6)'; ctx.fillRect(cardX, cardY, grid.cardW, grid.cardH);
        ctx.restore();
        // 锁图标
        ctx.fillStyle = '#FFF'; ctx.font = '26px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🔒', cardX + grid.cardW / 2, cardY + grid.cardH / 2 - 10);
        // 进度（锁定也显示）
        ctx.fillStyle = '#FFF'; ctx.font = '24px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText(card.completed + ' / ' + card.total, cardX + grid.cardW / 2, cardY + grid.cardH - 8);
        continue;
      } else if (card.finished) {
        ctx.fillStyle = 'rgba(253,203,110,0.25)'; ctx.fillRect(cardX, cardY, grid.cardW, grid.cardH);
        ctx.restore();
        ctx.strokeStyle = '#E0A800'; ctx.lineWidth = 3;
        roundRect(ctx, cardX + 1.5, cardY + 1.5, grid.cardW - 3, grid.cardH - 3, 12); ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(cardX, cardY, grid.cardW, grid.cardH);
        ctx.restore();
      }

      // 进度（图片底部居中）
      ctx.fillStyle = '#FFF'; ctx.font = '24px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(card.completed + ' / ' + card.total, cardX + grid.cardW / 2, cardY + grid.cardH - 8);
    }

    // 分页圆点
    var dotY = grid.cardStartY + (grid.endIndex - grid.startIndex) * (grid.cardH + grid.gapY) - grid.gapY + 15;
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
    this._renderChapterUnlockPopup(ctx, W, B);
  }

  _getCardGridLayout(screenWidth, screenHeight, titleY, titleSize) {
    var columns = 2;
    var gapX = 12;
    var gapY = 50;
    var rowsPerPage = 3;
    var perPage = columns * rowsPerPage;
    var cardW = Math.floor((screenWidth - gapX * (columns + 1)) / columns);
    var cardH = Math.round(cardW * 0.85);
    var titleBottomY = titleY + titleSize / 2;
    var totalGridH = rowsPerPage * cardH + (rowsPerPage - 1) * gapY;
    var availableGridH = screenHeight - titleBottomY - 20;
    var cardStartY = titleBottomY + 10 + Math.max(0, (availableGridH - 10 - totalGridH) / 2);

    this._pages = Math.max(1, Math.ceil(this.cards.length / perPage));
    if (this._pageIdx >= this._pages) this._pageIdx = 0;

    var startIndex = this._pageIdx * perPage;
    return {
      columns: columns,
      gapX: gapX,
      gapY: gapY,
      cardW: cardW,
      cardH: cardH,
      cardStartY: cardStartY,
      perPage: perPage,
      startIndex: startIndex,
      endIndex: Math.min(startIndex + perPage, this.cards.length),
    };
  }

  _renderSoundBtn(ctx, W, B) {
    var buttonRadius = Math.round(B * 0.044);
    var giftCenterX = W - buttonRadius - 12;
    var soundCenterX = giftCenterX - 2 * buttonRadius - 20;
    var soundCenterY = safeTop() + clamp(Math.round(B * 0.12), 60, 100);
    this._soundBtnBounds = { cx: soundCenterX, cy: soundCenterY, r: buttonRadius };
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(soundCenterX, soundCenterY, buttonRadius, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5D4037';
    ctx.font = (buttonRadius * 0.9) + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(isBgmOn() ? '🔊' : '🔇', soundCenterX, soundCenterY + 1);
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
      { id: 'desktop', icon: '📌', label: '添加到桌面', reward: '加时券 x1' },
      { id: 'subscribe', icon: '🔔', label: '订阅', reward: '提示券 x1' },
      { id: 'sidebar', icon: '🌸', label: '侧边栏领福利', reward: '每日加时券 x1' },
    ];
    var pw = Math.round(B * 0.72), ph = Math.round(B * 0.98);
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
      var ix = px + 16, iw = pw - 32, ih = Math.round((ph - 116) / items.length) - 4;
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
    ctx.fillText('关闭', px + pw / 2, py + ph - 18);
    this._menuCloseBounds = { x: px, y: py + ph - 52, w: pw, h: 46 };
  }

  _showToast(title) {
    if (typeof tt !== 'undefined' && tt.showToast) {
      tt.showToast({ title: title, icon: 'none' });
    }
  }

  async _unlockChapterByAd() {
    if (this._unlockingChapter || !this._chapterUnlockCard) return;
    this._unlockingChapter = true;
    var card = this._chapterUnlockCard;
    var reward = await showRewardVideoAd();
    this._unlockingChapter = false;
    if (!reward.completed) {
      this._showToast('看完视频才能解锁');
      return;
    }
    this._chapterUnlockCard = null;
    this.progress = unlockChapter(WORLDS[card.worldIdx].id, card.levels[0].id);
    this._buildCards(getLevelList());
    this._showToast('章节已解锁');
    tt.offTouchStart(this._onTouch);
    GameGlobal.main.switchTo('world', { worldIdx: card.worldIdx });
  }

  _renderChapterUnlockPopup(ctx, W, B) {
    if (!this._chapterUnlockCard) return;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, W, sh());

    var pw = Math.round(B * 0.68);
    var ph = Math.round(B * 0.42);
    var px = (W - pw) / 2;
    var py = (sh() - ph) / 2;
    ctx.fillStyle = '#FFF';
    roundRect(ctx, px, py, pw, ph, 14);
    ctx.fill();

    ctx.fillStyle = '#2D3436';
    ctx.font = 'bold ' + clamp(Math.round(B * 0.045), 16, 24) + 'px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('解锁新章节', px + pw / 2, py + 22);

    ctx.fillStyle = '#8B7B6B';
    ctx.font = clamp(Math.round(B * 0.03), 12, 16) + 'px Arial';
    ctx.fillText('观看广告后即可挑战本章', px + pw / 2, py + 62);

    var buttonW = Math.round(pw * 0.62);
    var buttonH = 42;
    var buttonX = px + (pw - buttonW) / 2;
    var buttonY = py + ph - 86;
    ctx.fillStyle = '#E8735A';
    roundRect(ctx, buttonX, buttonY, buttonW, buttonH, 21);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 16px Arial';
    ctx.fillText('看广告解锁', px + pw / 2, buttonY + 12);
    this._chapterUnlockButton = { x: buttonX, y: buttonY, w: buttonW, h: buttonH };

    ctx.fillStyle = '#636E72';
    ctx.font = '13px Arial';
    ctx.fillText('稍后再说', px + pw / 2, py + ph - 34);
    this._chapterUnlockClose = { x: px, y: py + ph - 54, w: pw, h: 44 };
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

  async _onTouch(event) {
    var touch = (event.touches && event.touches[0]) || (event.changedTouches && event.changedTouches[0]);
    if (!touch) return;
    var tx = touch.clientX != null ? touch.clientX : (touch.x != null ? touch.x : 0);
    var ty = touch.clientY != null ? touch.clientY : (touch.y != null ? touch.y : 0);

    if (this._chapterUnlockCard) {
      if (this._chapterUnlockButton &&
          tx >= this._chapterUnlockButton.x && tx <= this._chapterUnlockButton.x + this._chapterUnlockButton.w &&
          ty >= this._chapterUnlockButton.y && ty <= this._chapterUnlockButton.y + this._chapterUnlockButton.h) {
        await this._unlockChapterByAd();
        return;
      }
      if (this._chapterUnlockClose &&
          tx >= this._chapterUnlockClose.x && tx <= this._chapterUnlockClose.x + this._chapterUnlockClose.w &&
          ty >= this._chapterUnlockClose.y && ty <= this._chapterUnlockClose.y + this._chapterUnlockClose.h) {
        this._chapterUnlockCard = null;
        return;
      }
      return;
    }

    // 菜单弹窗处理
    if (this._menuShown) {
      // 关闭
      if (this._menuCloseBounds) {
        var mc = this._menuCloseBounds;
        if (tx >= mc.x && tx <= mc.x + mc.w && ty >= mc.y && ty <= mc.y + mc.h) {
          this._menuShown = false; return;
        }
      }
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
                var taskReward = id === 'desktop' ? { time: 1 } : { hint: 1 };
                var r = claimOnceTask(id, taskReward);
                if (r.success) {
                  this._menuDone[id] = true;
                  this.progress = getProgress();
                  this._showToast(id === 'desktop' ? '奖励已发放，已添加到桌面' : '奖励已发放，已订阅');
                }
              } else {
                this._showToast(id === 'desktop' ? '已添加到桌面' : '已订阅');
              }
            } else {
              // 每日任务（侧边栏）
              if (this._menuDone[id]) {
                this._showToast('今日已领取');
                return;
              }
              if (!hasSidebarLaunch()) {
                openSidebar();
                this._showToast('从侧边栏返回即可领取');
                return;
              }
              var r = claimDailyTask(id, { time: 1 });
              if (r.success) {
                this._menuDone[id] = true;
                this.progress = getProgress();
                this._showToast('奖励已发放');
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

    var screenWidth = sw();
    var screenHeight = sh();
    var base = baseEdge();
    var titleSize = clamp(Math.round(base * 0.07), 22, 36);
    var titleY = safeTop() + screenHeight * 0.06;
    var grid = this._getCardGridLayout(screenWidth, screenHeight, titleY, titleSize);

    for (var i = grid.startIndex; i < grid.endIndex; i++) {
      var card = this.cards[i];
      var col = i % grid.columns;
      var row = Math.floor((i - grid.startIndex) / grid.columns);
      var cardX = grid.gapX + col * (grid.cardW + grid.gapX);
      var cardY = grid.cardStartY + row * (grid.cardH + grid.gapY);
      if (tx >= cardX && tx <= cardX + grid.cardW && ty >= cardY && ty <= cardY + grid.cardH) {
        if (!card.unlocked) {
          if (typeof tt !== 'undefined' && tt.vibrateShort) tt.vibrateShort({ type: 'heavy' });
          if (!card.canAdUnlock) {
            this._showToast('请先解锁上一章');
            return;
          }
          this._chapterUnlockCard = card;
          return;
        }
        tt.offTouchStart(this._onTouch);
        GameGlobal.main.switchTo('world', { worldIdx: card.worldIdx });
        return;
      }
    }
  }
}
