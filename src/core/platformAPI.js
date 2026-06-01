/**
 * 平台抽象层 — 抖音小游戏（ByteDance / tt API）
 *
 * 封装广告、震动、分享、存储等平台能力，对外接口签名不变。
 */

// ============================================================================
// 广告单元 ID（替换为抖音后台的真实 ID）
// ============================================================================

const AD_UNITS = {
  rewardVideo: '',
  interstitial: '',
};

// ============================================================================
// 广告
// ============================================================================

/**
 * 初始化广告模块。
 * 抖音小游戏广告为按需创建，无需显式初始化。
 *
 * @returns {Promise<void>}
 */
export function initAds() {
  console.log('[platformAPI] Ads ready (tt)');
  return Promise.resolve();
}

/**
 * 展示激励视频广告。
 *
 * @returns {Promise<{ completed: boolean }>}
 *   completed - true 表示用户完整看完广告，应发放奖励
 */
export function showRewardVideoAd() {
  if (!AD_UNITS.rewardVideo) {
    console.log('[platformAPI] showRewardVideoAd skipped (no adUnitId configured)');
    return Promise.resolve({ completed: false });
  }

  return new Promise((resolve) => {
    if (typeof tt === 'undefined' || !tt.createRewardedVideoAd) {
      resolve({ completed: false });
      return;
    }

    var settled = false;
    var ad = null;
    var finish = function (completed) {
      if (settled) return;
      settled = true;
      if (ad) { try { ad.destroy(); } catch (_) {} }
      resolve({ completed: completed });
    };

    try { ad = tt.createRewardedVideoAd({ adUnitId: AD_UNITS.rewardVideo }); }
    catch (e) { resolve({ completed: false }); return; }

    ad.onLoad(function () { try { ad.show(); } catch (e) { finish(false); } });
    ad.onError(function () { finish(false); });
    ad.onClose(function (res) { finish(res && res.isEnded === true); });

    setTimeout(function () { if (!settled) finish(false); }, 30000);
    ad.load();
  });
}

/**
 * 展示插屏广告。
 *
 * @returns {Promise<void>}
 */
export function showInterstitialAd() {
  if (!AD_UNITS.interstitial) {
    console.log('[platformAPI] showInterstitialAd skipped (no adUnitId configured)');
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    if (typeof tt === 'undefined' || !tt.createInterstitialAd) {
      resolve();
      return;
    }

    var settled = false;
    var ad = null;
    var finish = function () {
      if (settled) return;
      settled = true;
      if (ad) { try { ad.destroy(); } catch (_) {} }
      resolve();
    };

    try { ad = tt.createInterstitialAd({ adUnitId: AD_UNITS.interstitial }); }
    catch (e) { resolve(); return; }

    ad.onLoad(function () { try { ad.show(); } catch (e) { finish(); } });
    ad.onError(function () { finish(); });
    ad.onClose(function () { finish(); });

    setTimeout(function () { if (!settled) finish(); }, 10000);
    ad.load();
  });
}

// ============================================================================
// 震动反馈
// ============================================================================

/**
 * 短震动（命中差异反馈）。
 */
export function vibrateShort() {
  if (typeof tt !== 'undefined' && tt.vibrateShort) {
    tt.vibrateShort({ type: 'light' });
  }
}

/**
 * 长震动（错误/失败反馈）。
 */
export function vibrateLong() {
  if (typeof tt !== 'undefined' && tt.vibrateLong) {
    tt.vibrateLong();
  }
}

// ============================================================================
// 音效
// ============================================================================

var _audioCache = {};

function _getAudio(src) {
  if (_audioCache[src]) return _audioCache[src];
  if (typeof tt === 'undefined' || !tt.createInnerAudioContext) return null;
  var a = tt.createInnerAudioContext();
  a.src = src;
  _audioCache[src] = a;
  return a;
}

function _play(src) {
  var a = _getAudio(src);
  if (!a) return;
  try { a.seek(0); } catch (_) {}
  a.play();
}

export function playHitSound()     { _play('assets/audio/hit.m4a'); }
export function playMissSound()    { _play('assets/audio/miss.m4a'); }
export function playCompleteSound(){ _play('assets/audio/complete.m4a'); }
export function playTimeUpSound()  { _play('assets/audio/timeup.m4a'); }

// ============================================================================
// 背景音乐
// ============================================================================

var _bgm = null;
var _bgmOn = true;

export function startBGM() {
  if (_bgm) return;
  if (typeof tt === 'undefined' || !tt.createInnerAudioContext) return;
  _bgm = tt.createInnerAudioContext();
  _bgm.src = 'assets/audio/gymnopedieno1.mp3';
  _bgm.loop = true;
  _bgm.autoplay = true;
  _bgm.volume = 0.5;
  _bgmOn = true;
}

export function stopBGM() {
  if (_bgm) { try { _bgm.stop(); _bgm.destroy(); } catch (_) {} _bgm = null; }
  _bgmOn = false;
}

export function isBgmOn() { return _bgmOn; }

export function toggleBgm() {
  if (_bgmOn) stopBGM(); else startBGM();
  return _bgmOn;
}

// ============================================================================
// 分享
// ============================================================================

/**
 * 分享游戏。
 *
 * @param {object} options
 * @param {string} options.title    - 分享标题
 * @param {string} options.imageUrl - 分享图片
 * @returns {Promise<void>}
 */
export function shareGame(options = {}) {
  if (typeof tt !== 'undefined' && tt.shareAppMessage) {
    tt.shareAppMessage({
      title: options.title || '找不同小游戏',
      imageUrl: options.imageUrl || '',
    });
  }
  return Promise.resolve();
}

// ============================================================================
// 存储
// ============================================================================

/**
 * 读取本地存储。
 *
 * @param {string} key
 * @param {*}      defaultValue
 * @returns {*}
 */
export function getStorage(key, defaultValue) {
  if (typeof tt !== 'undefined' && tt.getStorageSync) {
    try {
      const val = tt.getStorageSync(key);
      return val != null && val !== '' ? val : defaultValue;
    } catch (_) {
      return defaultValue;
    }
  }
  return defaultValue;
}

/**
 * 写入本地存储。
 *
 * @param {string} key
 * @param {*}      value
 */
export function setStorage(key, value) {
  if (typeof tt !== 'undefined' && tt.setStorageSync) {
    try {
      tt.setStorageSync(key, value);
    } catch (e) {
      console.warn('[platformAPI] setStorage failed:', e);
    }
  }
}

// ============================================================================
// 关卡进度
// ============================================================================

const PROGRESS_KEY = 'fd_progress';

/**
 * 获取关卡进度。
 * @returns {{ unlockedLevel: number, stars: Record<string, number> }}
 */
export function getProgress() {
  var p = getStorage(PROGRESS_KEY, {
    unlockedChapters: {},
    unlockedLevel: {},
    stars: {},
    highScores: {},
    firstScores: {},
    dailyTasks: {},
    oneTimeTasks: {},
    tickets: {},
  });
  if (typeof p.unlockedChapters !== 'object') p.unlockedChapters = {};
  if (typeof p.unlockedLevel !== 'object') p.unlockedLevel = {};
  _ensureUnlockDefaults(p);
  _ensureTickets(p);
  return p;
}

function _ensureUnlockDefaults(progress) {
  progress.unlockedChapters['chapter-1'] = true;
  progress.unlockedLevel['chapter-1/level-1'] = true;
}

function _ensureTickets(progress) {
  if (!progress.tickets || typeof progress.tickets !== 'object') {
    progress.tickets = {};
  }
  progress.tickets.time = Math.max(0, progress.tickets.time || 0);
  progress.tickets.hint = Math.max(0, progress.tickets.hint || 0);
}

function _grantTickets(progress, reward) {
  if (!reward) return;
  _ensureTickets(progress);
  progress.tickets.time += Math.max(0, reward.time || 0);
  progress.tickets.hint += Math.max(0, reward.hint || 0);
}

export function getTickets() {
  var p = getProgress();
  return {
    time: p.tickets.time,
    hint: p.tickets.hint,
  };
}

var _todayKey = null;
function _dateKey() {
  if (!_todayKey) { var d = new Date(); _todayKey = d.getFullYear() + '-' + (d.getMonth()+1) + '-' + d.getDate(); }
  return _todayKey;
}

export function claimDailyTask(taskId, reward) {
  var p = getProgress();
  p.dailyTasks = p.dailyTasks || {};
  var key = _dateKey();
  p.dailyTasks[key] = p.dailyTasks[key] || {};
  if (p.dailyTasks[key][taskId]) return { success: false, already: true };
  p.dailyTasks[key][taskId] = true;
  _grantTickets(p, reward);
  setStorage(PROGRESS_KEY, p);
  return { success: true, tickets: getTickets() };
}

export function isDailyTaskDone(taskId) {
  var p = getProgress();
  p.dailyTasks = p.dailyTasks || {};
  var tasks = p.dailyTasks[_dateKey()];
  return tasks ? !!tasks[taskId] : false;
}

// ============================================================================
// 一次性任务（添加到桌面、订阅）
// ============================================================================

/**
 * 领取一次性任务奖励。
 * @param {string} taskId - 'desktop' | 'subscribe'
 * @returns {{ success: boolean, already: boolean }}
 */
export function claimOnceTask(taskId, reward) {
  var p = getProgress();
  p.oneTimeTasks = p.oneTimeTasks || {};
  if (p.oneTimeTasks[taskId]) return { success: false, already: true };
  p.oneTimeTasks[taskId] = true;
  _grantTickets(p, reward);
  setStorage(PROGRESS_KEY, p);
  return { success: true, tickets: getTickets() };
}

export function consumeTimeTicket() {
  var p = getProgress();
  if (p.tickets.time <= 0) return false;
  p.tickets.time--;
  setStorage(PROGRESS_KEY, p);
  return true;
}

export function consumeHintTicket() {
  var p = getProgress();
  if (p.tickets.hint <= 0) return false;
  p.tickets.hint--;
  setStorage(PROGRESS_KEY, p);
  return true;
}

/**
 * 检查一次性任务是否已完成。
 * @param {string} taskId
 * @returns {boolean}
 */
export function isOnceTaskDone(taskId) {
  var p = getProgress();
  p.oneTimeTasks = p.oneTimeTasks || {};
  return !!p.oneTimeTasks[taskId];
}

/**
 * 调起抖音添加到桌面弹窗。
 */
export function addToDesktop() {
  if (typeof tt !== 'undefined' && tt.addDesktopApp) {
    tt.addDesktopApp({});
  }
}

/**
 * 调起抖音订阅消息弹窗。
 */
export function subscribeMessage() {
  if (typeof tt !== 'undefined' && tt.subscribeAppMsg) {
    tt.subscribeAppMsg({});
  }
}

export function openSidebar() {
  if (typeof tt !== 'undefined' && tt.navigateToScene) {
    tt.navigateToScene({ scene: 'sidebar' });
  }
}

export function hasSidebarLaunch() {
  return !!getStorage('sidebar_launch', false);
}

function _chapterIdFromLevel(levelId) {
  return levelId.split('/')[0];
}

export function isChapterUnlocked(chapterId, progress) {
  var p = progress || getProgress();
  return chapterId === 'chapter-1' || !!(p.unlockedChapters && p.unlockedChapters[chapterId]);
}

export function isLevelUnlocked(levelId, progress) {
  var p = progress || getProgress();
  return levelId === 'chapter-1/level-1' || !!(p.unlockedLevel && p.unlockedLevel[levelId]);
}

export function unlockChapter(chapterId, firstLevelId) {
  var p = getProgress();
  p.unlockedChapters = p.unlockedChapters || {};
  p.unlockedLevel = p.unlockedLevel || {};
  p.unlockedChapters[chapterId] = true;
  if (firstLevelId) p.unlockedLevel[firstLevelId] = true;
  setStorage(PROGRESS_KEY, p);
  return p;
}

export function unlockLevel(levelId) {
  var p = getProgress();
  p.unlockedChapters = p.unlockedChapters || {};
  p.unlockedLevel = p.unlockedLevel || {};
  p.unlockedChapters[_chapterIdFromLevel(levelId)] = true;
  p.unlockedLevel[levelId] = true;
  setStorage(PROGRESS_KEY, p);
  return p;
}

/**
 * 保存关卡进度。
 * @param {string} levelId       - 关卡 ID，如 'chapter-1/level-5'
 * @param {number} stars         - 星级 (1-3)
 * @param {boolean} isUnlockNext - 是否解锁下一关
 * @param {string} nextId        - 下一关的 ID，用于解锁
 */
export function saveProgress(levelId, stars, isUnlockNext, nextId) {
  const progress = getProgress();

  // ★ 兼容旧格式：老版 unlockedLevel 存数字，新版存对象
  if (typeof progress.unlockedLevel !== 'object') progress.unlockedLevel = {};

  // 更新星级（保留最高）
  progress.stars = progress.stars || {};
  progress.stars[levelId] = Math.max(progress.stars[levelId] || 0, stars);

  // 解锁下一关
  if (isUnlockNext && nextId) {
    progress.unlockedLevel[nextId] = true;
    progress.unlockedChapters = progress.unlockedChapters || {};
    progress.unlockedChapters[_chapterIdFromLevel(nextId)] = true;
  }

  setStorage(PROGRESS_KEY, progress);
}

export function saveFirstScore(levelId, score) {
  var p = getProgress();
  p.firstScores = p.firstScores || {};
  if (p.firstScores[levelId] == null) p.firstScores[levelId] = score;
  setStorage(PROGRESS_KEY, p);
}

export function saveHighScore(levelId, score) {
  var p = getProgress();
  p.highScores = p.highScores || {};
  p.highScores[levelId] = Math.max(p.highScores[levelId] || 0, score);
  setStorage(PROGRESS_KEY, p);
}
