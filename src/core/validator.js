/**
 * validator.js — 本地校验模块
 *
 * 负责判定玩家点击坐标是否命中差异区域。
 * 内部调用 crypto.decrypt() 解密关卡数据后做命中测试。
 *
 * ## 工程约束
 * - 仅 named export
 * - core/ 层不得引用 scenes/ 或 components/
 * - 所有 public 函数必须有完整 JSDoc
 * - 坐标系以关卡图片左上角为原点，像素单位
 *
 * ## 数据流
 *
 *   关卡进入 → loadLevelData(levelData) [async，解密 + 缓存]
 *   玩家点击 → validateClick(x, y, levelData, foundSet) [sync，命中测试]
 *   关卡退出 → unloadLevel(levelId) [清除缓存]
 *
 * ## 解密时机
 *
 * 采用"关卡加载时一次性解密并缓存"策略：
 * - gameScene 在进入关卡时调用 await loadLevelData(levelData) 完成解密
 * - validateClick 仅做同步命中测试，不触发异步解密
 * - 优势：消除重复解密开销；减少解密代码路径的调用频率，降低时序分析风险
 * - 内存安全：unloadLevel() 清除缓存，切后台时可通过 destroyCache() 全部清除
 *
 * ## 调试模式
 *
 * 设置 DEBUG_MODE = true 时：
 * - differencesEncrypted 为 'PLACEHOLDER' 时返回空数组（安全降级）
 * - 严禁在生产版本中启用 DEBUG_MODE
 *
 * ## 反作弊策略（阶段二可选接入）
 *
 * 以下增强在阶段一中以注释形式预留，阶段二按需激活：
 * - 函数完整性校验（crypto.verifyIntegrity）
 * - 调试环境检测（console 属性数量 / debugger 语句耗时 / wx API）
 * - 点击时间节奏检测（人类反应时间 200ms-2000ms，脚本通常 < 50ms）
 */

import { decrypt, getKey } from './crypto.js';

// ============================================================================
// 调试开关 — 生产版本必须设为 false
// ============================================================================

/**
 * 调试模式开关。
 *
 * true  → PLACEHOLDER 数据降级为空数组，坐标明文 JSON 直接解析
 * false → 必须通过真实加密数据校验（生产）
 *
 * 建议：通过构建工具注入此值，而非手动修改。
 */
const DEBUG_MODE = true;

// ============================================================================
// 模块级缓存
// ============================================================================

/**
 * 解密后的差异区域缓存。
 * key: levelId (string, e.g. 'level-001')
 * value: DifferenceRegion[]
 *
 * @type {Map<string, import('./crypto.js').DifferenceRegion[]>}
 */
const diffCache = new Map();

/**
 * 已就绪的关卡 ID 集合。
 * 用于快速判断某关卡数据是否已解密载入。
 *
 * @type {Set<string>}
 */
const readyLevels = new Set();

// ============================================================================
// 密钥管理
// ============================================================================

/** @type {CryptoKey|null} */
let cryptoKey = null;

/**
 * 获取解密密钥（惰性初始化 + 缓存）。
 * @returns {Promise<CryptoKey>}
 */
async function resolveKey() {
  if (!cryptoKey) {
    cryptoKey = await getKey();
  }
  return cryptoKey;
}

// ============================================================================
// PLACEHOLDER 降级（仅 DEBUG_MODE）
// ============================================================================

/**
 * 处理 PLACEHOLDER 占位数据。
 *
 * 仅在 DEBUG_MODE 下生效。生产模式下 PLACEHOLDER 被视为无效数据，
 * 由 decrypt() 抛出异常（JSON.parse 失败）。
 *
 * @param {string} encryptedData - differencesEncrypted 值
 * @returns {boolean} 是否为 PLACEHOLDER
 */
function isPlaceholder(encryptedData) {
  return encryptedData === 'PLACEHOLDER';
}

/**
 * 为调试模式生成随机差异区域（仅 DEBUG_MODE 且 PLACEHOLDER 时使用）。
 *
 * @param {number} totalDifferences - 预期差异总数
 * @returns {DifferenceRegion[]} 随机圆形差异区域
 */
function generateDebugDiffs(totalDifferences) {
  const MAX_X = 2000, MAX_Y = 3000;
  const diffs = [];
  for (let i = 1; i <= totalDifferences; i++) {
    diffs.push({
      id: i,
      type: 'circle',
      center: {
        x: Math.floor(MAX_X * 0.05 + Math.random() * MAX_X * 0.9),
        y: Math.floor(MAX_Y * 0.04 + Math.random() * MAX_Y * 0.92),
      },
      radius: 30 + Math.floor(Math.random() * 50),
    });
  }
  return diffs;
}

// ============================================================================
// 命中测试（几何算法）
// ============================================================================

/**
 * 圆形命中测试：判断点 (px, py) 是否在圆心 (cx, cy)、半径 r 的圆内。
 *
 * 使用平方距离比较，避免 Math.sqrt 调用。
 *
 * @param {number} px - 点击 X
 * @param {number} py - 点击 Y
 * @param {{x: number, y: number}} center - 圆心
 * @param {number} radius - 半径
 * @returns {boolean} 是否命中
 */
function hitTestCircle(px, py, center, radius) {
  const dx = px - center.x;
  const dy = py - center.y;
  return dx * dx + dy * dy <= radius * radius;
}

/**
 * 多边形命中测试：射线法判断点是否在多边形内部。
 *
 * 从点向正右方发射水平射线，统计与多边形各边的交点数量。
 * 奇数个交点在内部，偶数个在外部。
 *
 * @param {number} px - 点击 X
 * @param {number} py - 点击 Y
 * @param {Array<{x: number, y: number}>} vertices - 多边形顶点
 * @returns {boolean} 是否命中
 */
function hitTestPolygon(px, py, vertices) {
  let inside = false;
  const n = vertices.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = vertices[i].x;
    const yi = vertices[i].y;
    const xj = vertices[j].x;
    const yj = vertices[j].y;

    // 检查射线是否与边 (i, j) 相交
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * 判定点是否命中一个差异区域（内部调度）。
 *
 * @param {number} clickX - 点击 X
 * @param {number} clickY - 点击 Y
 * @param {import('./crypto.js').DifferenceRegion} diff - 单个差异区域
 * @returns {boolean} 是否命中
 */
function testHit(clickX, clickY, diff) {
  if (diff.type === 'circle') {
    return hitTestCircle(clickX, clickY, diff.center, diff.radius);
  }
  if (diff.type === 'polygon') {
    return hitTestPolygon(clickX, clickY, diff.vertices);
  }
  return false;
}

// ============================================================================
// 缓存管理（公开 API）
// ============================================================================

/**
 * 加载关卡差异数据（异步解密 + 缓存）。
 *
 * 在进入关卡时调用一次，完成解密后将数据缓存在模块级 Map 中。
 * 后续 validateClick 从缓存读取，无需重复解密。
 *
 * @param {object} levelData - 关卡数据对象（level-xxx.js 的 default export）
 * @returns {Promise<import('./crypto.js').DifferenceRegion[]>} 解密后的差异区域数组
 */
export async function loadLevelData(levelData) {
  const levelId = levelData.id;

  // 已缓存，直接返回
  if (readyLevels.has(levelId)) {
    return diffCache.get(levelId);
  }

  const encrypted = levelData.differencesEncrypted;

  // DEBUG_MODE 下的 PLACEHOLDER 降级
  if (DEBUG_MODE && isPlaceholder(encrypted)) {
    const diffs = generateDebugDiffs(levelData.totalDifferences);
    diffCache.set(levelId, diffs);
    readyLevels.add(levelId);
    return diffs;
  }

  // 真实解密
  const key = await resolveKey();
  const diffs = await decrypt(encrypted, key);

  diffCache.set(levelId, diffs);
  readyLevels.add(levelId);
  return diffs;
}

/**
 * 卸载关卡缓存数据。
 *
 * 关卡退出时调用，清除解密数据以释放内存并降低 dump 分析风险。
 *
 * @param {string} levelId - 关卡 ID（如 'level-001'）
 */
export function unloadLevel(levelId) {
  const diffs = diffCache.get(levelId);
  if (diffs) {
    // 覆写数组内容（降低内存扫描风险）
    for (const d of diffs) {
      if (d.center) { d.center.x = 0; d.center.y = 0; }
      if (d.vertices) {
        for (const v of d.vertices) { v.x = 0; v.y = 0; }
      }
    }
  }
  diffCache.delete(levelId);
  readyLevels.delete(levelId);
}

/**
 * 销毁全部缓存和密钥。
 *
 * 抖音小游戏切后台时建议调用，回前台后需重新 loadLevelData。
 */
export function destroyCache() {
  diffCache.clear();
  readyLevels.clear();
  cryptoKey = null;
}

// ============================================================================
// 校验 API
// ============================================================================

/**
 * 校验玩家点击是否命中某个未找到的差异区域。
 *
 * 要求先调用 loadLevelData() 完成解密，否则返回 { hit: false }。
 * 遍历缓存中的差异区域做命中测试，跳过 foundSet 中已找到的区域。
 *
 * @param {number}      clickX    - 玩家点击的 x 坐标（canvas / 图片坐标系）
 * @param {number}      clickY    - 玩家点击的 y 坐标（canvas / 图片坐标系）
 * @param {object}      levelData - 关卡数据对象（需含 id 字段）
 * @param {Set<number>} foundSet  - 已找到的差异 ID 集合
 * @returns {{ hit: boolean, diffId?: number }}
 *   hit    - true 表示命中一个未找到的差异区域
 *   diffId - 命中的差异 ID（仅 hit=true 时有效，从 1 开始）
 */
export function validateClick(clickX, clickY, levelData, foundSet) {
  const levelId = levelData.id;
  const diffs = diffCache.get(levelId);

  // 缓存未命中：关卡数据尚未加载，返回 false
  if (!diffs) {
    return { hit: false };
  }

  for (const diff of diffs) {
    if (foundSet.has(diff.id)) continue;
    if (testHit(clickX, clickY, diff)) {
      return { hit: true, diffId: diff.id };
    }
  }
  return { hit: false };
}

/**
 * 对已解密数组做命中测试（供预解密场景使用）。
 *
 * @param {number}             clickX   - 玩家点击的 x 坐标
 * @param {number}             clickY   - 玩家点击的 y 坐标
 * @param {DifferenceRegion[]} diffs    - 差异区域明文数组（已解密）
 * @param {Set<number>}        foundSet - 已找到的差异 ID 集合
 * @returns {{ hit: boolean, diffId?: number }}
 */
export function findHit(clickX, clickY, diffs, foundSet) {
  for (const diff of diffs) {
    if (foundSet.has(diff.id)) continue;
    if (testHit(clickX, clickY, diff)) {
      return { hit: true, diffId: diff.id };
    }
  }
  return { hit: false };
}

/**
 * 获取关卡的差异明文数组。
 *
 * 优先从缓存读取；缓存未命中时自动调用 loadLevelData() 完成解密。
 *
 * @param {object} levelData - 关卡数据对象（需含 id 字段）
 * @returns {Promise<import('./crypto.js').DifferenceRegion[]>} 差异区域明文数组
 */
export async function getDifferences(levelData) {
  const cached = diffCache.get(levelData.id);
  if (cached) return cached;
  return loadLevelData(levelData);
}

/**
 * 返回尚未找到的差异数量。
 *
 * @param {Set<number>} foundSet   - 已找到的差异 ID 集合
 * @param {number}      totalCount - 差异总数（取自 levelData.totalDifferences）
 * @returns {number} 剩余未找到的差异数
 */
export function getRemainingCount(foundSet, totalCount) {
  return totalCount - foundSet.size;
}

/**
 * 判断是否已找齐全部差异。
 *
 * @param {Set<number>} foundSet   - 已找到的差异 ID 集合
 * @param {number}      totalCount - 差异总数（取自 levelData.totalDifferences）
 * @returns {boolean} 是否全部找到
 */
export function isAllFound(foundSet, totalCount) {
  return foundSet.size >= totalCount;
}

// ============================================================================
// 可选增强（阶段二 — 反调试 / 反作弊）
//
// 以下代码以注释形式预留，阶段二按需激活。
// 详见 docs/SECURITY_DESIGN.md §6。
// ============================================================================

// /**
//  * 点击节奏检测器（防止脚本高速连点）。
//  */
// export class ClickRhythmDetector {
//   #lastTime = 0;
//   #anomaly = 0;
//
//   record() {
//     const now = Date.now();
//     const interval = now - this.#lastTime;
//     this.#lastTime = now;
//     if (interval < 50)      this.#anomaly += 3;
//     else if (interval < 150) this.#anomaly += 1;
//     else                     this.#anomaly = Math.max(0, this.#anomaly - 0.5);
//     if (this.#anomaly > 20) return 'blocked';
//     if (this.#anomaly > 10) return 'suspicious';
//     return 'normal';
//   }
// }

// /**
//  * 调试环境检测。
//  * @returns {boolean} true 表示当前为调试/开发环境
//  */
// export function isDebugEnvironment() {
//   if (Object.keys(console).length > 9) return true;
//   const start = Date.now();
//   debugger;
//   if (Date.now() - start > 100) return true;
//   if (typeof tt !== 'undefined' && tt.getSystemInfoSync) {
//     // 抖音小游戏可通过系统信息判断环境
//   }
//   return false;
// }
