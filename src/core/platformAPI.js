/**
 * 平台抽象层 — 抖音小游戏（ByteDance / tt API）
 *
 * 封装广告、震动、分享、存储等平台能力，对外接口签名不变。
 */

// ============================================================================
// 广告单元 ID（替换为抖音后台的真实 ID）
// ============================================================================

const AD_UNITS = {
  rewardVideo: 'adunit-placeholder-reward',
  interstitial: 'adunit-placeholder-interstitial',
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
  // 占位 adUnitId — 不调用真实 API，避免 TMG 框架抛出无法 catch 的异步 rejection
  if (AD_UNITS.rewardVideo.indexOf('placeholder') !== -1) {
    console.log('[platformAPI] showRewardVideoAd skipped (placeholder) — resolving as completed');
    return Promise.resolve({ completed: true });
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
  if (AD_UNITS.interstitial.indexOf('placeholder') !== -1) {
    console.log('[platformAPI] showInterstitialAd skipped (placeholder adUnitId)');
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
  return getStorage(PROGRESS_KEY, {
    unlockedLevel: 1,
    stars: {},
  });
}

/**
 * 保存关卡进度。
 * @param {number} levelNum       - 刚完成的关卡编号
 * @param {number} stars          - 星级 (1-3)
 * @param {boolean} isUnlockNext  - 是否解锁下一关
 */
export function saveProgress(levelNum, stars, isUnlockNext) {
  const progress = getProgress();
  const levelId = `level-${String(levelNum).padStart(3, '0')}`;

  // 更新星级（保留最高）
  progress.stars[levelId] = Math.max(progress.stars[levelId] || 0, stars);

  // 解锁下一关
  if (isUnlockNext && levelNum + 1 <= 20) {
    progress.unlockedLevel = Math.max(progress.unlockedLevel, levelNum + 1);
  }

  setStorage(PROGRESS_KEY, progress);
}

// ============================================================================
// 侧边栏复访（审核强制要求）
// ============================================================================

var SIDEBAR_KEY = 'fd_sidebar_reward';
var HINT_BONUS = 3;

/**
 * 检测当前宿主是否支持侧边栏。
 * @returns {Promise<boolean>}
 */
export function checkSidebarScene() {
  return new Promise(function(resolve) {
    if (typeof tt === 'undefined' || !tt.checkScene) {
      resolve(false);
      return;
    }
    tt.checkScene({
      scene: 'sidebar',
      success: function(res) { resolve(res && res.isExist === true); },
      fail: function() { resolve(false); }
    });
  });
}

/**
 * 引导用户跳转到抖音侧边栏。
 */
export function navigateToSidebar() {
  if (typeof tt !== 'undefined' && tt.navigateToScene) {
    tt.navigateToScene({ scene: 'sidebar' });
  }
}

/**
 * 获取当日侧边栏奖励状态。
 * @returns {{ claimed: boolean, sidebarLaunch: boolean }}
 *   claimed — 今天是否已领取
 *   sidebarLaunch — 本次是否从侧边栏启动
 */
export function getSidebarRewardState() {
  var today = new Date();
  var dateKey = today.getFullYear() + '-' + (today.getMonth() + 1) + '-' + today.getDate();

  var data = getStorage(SIDEBAR_KEY, { lastDate: '', totalHintBonus: 0 });
  var claimed = data.lastDate === dateKey;
  var sidebarLaunch = getStorage('sidebar_launch', false) === true;

  return { claimed: claimed, sidebarLaunch: sidebarLaunch };
}

/**
 * 领取侧边栏奖励（每日一次，+HINT_BONUS 次提示）。
 * @returns {{ success: boolean, bonus: number }} bonus 为获得的额外提示数
 */
export function claimSidebarReward() {
  var state = getSidebarRewardState();

  // 已领取
  if (state.claimed) {
    return { success: false, bonus: 0 };
  }

  // 非侧边栏启动 — 需要引导跳转
  if (!state.sidebarLaunch) {
    return { success: false, bonus: 0, needGuide: true };
  }

  // 侧边栏启动 + 未领取 → 发放奖励
  var today = new Date();
  var dateKey = today.getFullYear() + '-' + (today.getMonth() + 1) + '-' + today.getDate();
  var data = getStorage(SIDEBAR_KEY, { lastDate: '', totalHintBonus: 0 });
  data.lastDate = dateKey;
  data.totalHintBonus += HINT_BONUS;
  setStorage(SIDEBAR_KEY, data);

  // 清除侧边栏启动标记
  setStorage('sidebar_launch', false);

  return { success: true, bonus: HINT_BONUS };
}

/**
 * 获取累计获得的侧边栏奖励提示总数。
 * @returns {number}
 */
export function getSidebarTotalBonus() {
  var data = getStorage(SIDEBAR_KEY, { lastDate: '', totalHintBonus: 0 });
  return data.totalHintBonus || 0;
}
