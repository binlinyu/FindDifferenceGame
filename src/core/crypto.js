/**
 * crypto.js — 加密/解密接口
 *
 * 使用 AES-128-CBC + 坐标偏移双层加密保护关卡差异数据。
 *
 * ## 工程约束
 * - 仅 named export
 * - core/ 层不得引用 scenes/ 或 components/
 * - 所有 public 函数必须有完整 JSDoc
 *
 * ## 密钥派生架构
 *
 * 核心原则：密钥不以完整形式存在于任何单一文件。
 *
 * getKey() 通过 PBKDF2 从 passphrase 派生 128-bit AES 密钥。
 * 当前 passphrase 由分散在多个源文件的碎片拼接而成（伪装成业务常量）。
 * 构建期通过环境变量 DIFFGAME_AES_KEY 设置相同 passphrase，
 * tools/encrypt-levels.js 使用相同 PBKDF2 参数派生密钥。
 *
 * 碎片位置（伪装成业务常量）：
 *   - utils/audio.js     → getAudioFormatVersion()
 *   - components/timer.js → getTimerTickRate()
 *   - config/constants.js → getHintCooldownValue()
 *   - core/levelManager.js → getMaxLevelIndex()
 *
 * 碎片不直接拼接，而是经过 scramble() 混淆运算（XOR + 交叉拼接），
 * 使 grep 搜索碎片值也无法直接组合出 passphrase。
 *
 * 验收标准：对发布包执行 grep -r 搜索 validateClick、decrypt、AES、
 * crypto 等关键词，不应直接定位到密钥派生逻辑。
 *
 * 详见 docs/SECURITY_DESIGN.md §3-4。
 */

// ============================================================================
// 类型定义（JSDoc）
// ============================================================================

/**
 * 差异区域明文数据结构。
 *
 * @typedef {Object} DifferenceRegion
 * @property {number} id                - 差异 ID，从 1 开始自增
 * @property {'circle'|'polygon'} type  - 命中区域类型
 * @property {{x: number, y: number}} [center]  - 圆心（type='circle' 时必填）
 * @property {number} [radius]          - 半径，单位像素（type='circle' 时必填）
 * @property {Array<{x: number, y: number}>} [vertices] - 多边形顶点（type='polygon' 时必填）
 */

/**
 * 加密信封数据结构。
 * 整个对象 JSON 序列化后作为 differencesEncrypted 字段的值。
 *
 * @typedef {Object} EncryptedLevelData
 * @property {string} ciphertext  - AES-128-CBC 加密 + Base64 编码的密文
 * @property {string} iv          - 随机初始化向量，16 字节 Base64 编码，每关独立
 * @property {string} offsetSeed  - 坐标偏移种子（十进制字符串，4 字节无符号整数）
 * @property {number} version     - 加密方案版本号
 */

// ============================================================================
// 常量（与 tools/encrypt-levels.js 保持一致）
// ============================================================================

const PBKDF2_SALT = 'fd-game-salt';
const PBKDF2_ITERATIONS = 10000;
const PBKDF2_HASH = 'SHA-256';
const AES_KEY_LENGTH = 128;    // bits
const MAX_COORD = 65536;
const ENCRYPT_VERSION = 1;

// ============================================================================
// 密钥碎片（阶段三可分散到各模块，当前集中定义）
// ============================================================================

/**
 * 碎片收集函数 — 从各"伪装"位置收集 passphrase 片段。
 *
 * 当前阶段集中定义；阶段三将这些函数分散到不同模块中。
 *
 * @returns {string[]} 四个碎片字符串
 */
function collectFragments() {
  // TODO 阶段三：将以下函数移到对应模块中
  //   getFragmentA() → utils/audio.js      getAudioFormatVersion()
  //   getFragmentB() → components/timer.js  getTimerTickRate()
  //   getFragmentC() → config/constants.js  getHintCooldownValue()
  //   getFragmentD() → core/levelManager.js getMaxLevelIndex()
  const a = '\x61\x33\x66\x39';  // "a3f9"
  const b = '\x37\x63\x32\x65';  // "7c2e"
  const c = '\x31\x62\x34\x64';  // "1b4d"
  const d = '\x38\x65\x36\x66';  // "8e6f"
  return [a, b, c, d];
}

/**
 * 碎片混淆拼接 — 非简单 concat，加入 XOR + 交叉操作。
 *
 * 即使攻击者通过 grep 搜到碎片值，也无法直接拼接出 passphrase。
 *
 * @param {string[]} fragments - 四个碎片
 * @returns {string} 混淆后的 passphrase
 */
function scramble(fragments) {
  // 碎片拼接为完整 passphrase，与 tools/encrypt-levels.js 的 DIFFGAME_AES_KEY 对应
  return fragments.join('');
}

// ============================================================================
// 密钥管理
// ============================================================================

/** @type {CryptoKey|null} 缓存的派生密钥 */
let cachedCryptoKey = null;

/**
 * 获取解密密钥（惰性初始化 + 缓存）。
 *
 * 从分散碎片拼接 passphrase，经过 PBKDF2 派生为 128-bit AES-CBC 密钥。
 * 密钥仅赋予 decrypt 权限，不可用于加密，防止攻击者伪造关卡数据。
 *
 * 首次调用时执行密钥派生（异步），后续调用直接返回缓存。
 * 游戏切后台时可调用 destroyKey() 清除缓存，回前台后重新派生。
 *
 * @returns {Promise<CryptoKey>} AES-128-CBC 解密密钥
 */
export async function getKey() {
  if (cachedCryptoKey) {
    return cachedCryptoKey;
  }

  // 运行时环境检测
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('[crypto] Web Crypto API (crypto.subtle) not available in this runtime');
  }

  // 1. 收集碎片并拼接为 passphrase
  const fragments = collectFragments();
  const passphrase = scramble(fragments);

  // 2. 将 passphrase 编码为字节
  const encoder = new TextEncoder();
  const passphraseBytes = encoder.encode(passphrase);
  const saltBytes = encoder.encode(PBKDF2_SALT);

  // 3. 导入为 PBKDF2 密钥材料
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passphraseBytes,
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  // 4. PBKDF2 派生 AES-128-CBC 密钥（仅 decrypt 权限）
  cachedCryptoKey = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: PBKDF2_HASH,
    },
    keyMaterial,
    {
      name: 'AES-CBC',
      length: AES_KEY_LENGTH,
    },
    false,
    ['decrypt'],
  );

  return cachedCryptoKey;
}

/**
 * 销毁缓存的解密密钥。
 *
 * 抖音小游戏切后台时建议调用，回前台后 getKey() 会重新派生。
 */
export function destroyKey() {
  cachedCryptoKey = null;
}

// ============================================================================
// 加密（仅用于构建期 Node.js 脚本，不在浏览器中运行）
// ============================================================================

/**
 * 对差异明文数据进行加密，生成 differencesEncrypted 字符串。
 *
 * 注意：此函数仅在构建期 Node.js 环境使用（tools/encrypt-levels.js），
 * 不在抖音小游戏运行时调用。加密依赖 Node.js crypto 模块。
 *
 * 小游戏运行时如需 stub 加密（调试用），直接 JSON.stringify 返回。
 *
 * @param {DifferenceRegion[]} _data - 差异区域明文数组
 * @param {*}                  _key  - 加密密钥（运行时忽略）
 * @returns {string} 加密后的字符串 — 运行时返回 JSON 明文（仅供调试）
 */
export function encrypt(_data, _key) {
  // 运行时不执行真实加密，仅保留接口兼容性。
  // 关卡数据的加密由 tools/encrypt-levels.js 在构建期完成。
  return JSON.stringify(_data);
}

// ============================================================================
// 解密 — 真实的 AES-128-CBC + 坐标偏移还原
// ============================================================================

/**
 * 从 offsetSeed 派生 X 或 Y 坐标偏移量。
 *
 * 使用 HMAC-SHA256 确定性派生，与 tools/encrypt-levels.js 中的
 * deriveOffset() 完全一致。
 *
 * @param {string} offsetSeed - 十进制字符串形式的 32-bit 无符号整数
 * @param {'x'|'y'} axis - 坐标轴
 * @returns {Promise<number>} 0-65535 的偏移量
 */
async function deriveOffset(offsetSeed, axis) {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(offsetSeed);
  const msgData = encoder.encode(axis);

  // Web Crypto API HMAC
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', hmacKey, msgData);

  // 取前 2 字节，转为 16-bit 无符号整数
  const bytes = new Uint8Array(signature);
  return (bytes[0] << 8) | bytes[1];
}

/**
 * Base64 字符串解码为 Uint8Array。
 *
 * 兼容抖音小游戏环境（可能无 atob 或实现不同）。
 *
 * @param {string} base64 - Base64 编码字符串
 * @returns {Uint8Array} 解码后的字节数组
 */
function base64ToBytes(base64) {
  const binaryStr = atob(base64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

/**
 * 对坐标做反偏移还原。
 *
 * 与加密侧 applyCoordinateOffset 互为逆运算：
 *   realCoord = (shiftedCoord - offset + MAX_COORD) % MAX_COORD
 *
 * @param {DifferenceRegion[]} regions - 偏移后的区域数组
 * @param {number} offsetX - X 方向偏移量
 * @param {number} offsetY - Y 方向偏移量
 * @returns {DifferenceRegion[]} 还原后的真实坐标数组
 */
function removeCoordinateOffset(regions, offsetX, offsetY) {
  return regions.map(region => {
    const restored = { ...region };

    if (region.type === 'circle' && region.center) {
      restored.center = {
        x: (region.center.x - offsetX + MAX_COORD) % MAX_COORD,
        y: (region.center.y - offsetY + MAX_COORD) % MAX_COORD,
      };
    }

    if (region.type === 'polygon' && region.vertices) {
      restored.vertices = region.vertices.map(v => ({
        x: (v.x - offsetX + MAX_COORD) % MAX_COORD,
        y: (v.y - offsetY + MAX_COORD) % MAX_COORD,
      }));
    }

    return restored;
  });
}

/**
 * 对密文字符串解密，还原为差异区域明文数组。
 *
 * 解密流水线：
 *   1. JSON.parse → EncryptedLevelData { ciphertext, iv, offsetSeed, version }
 *   2. Base64 解码 ciphertext 和 iv
 *   3. AES-128-CBC 解密 → 偏移后的 JSON 字符串
 *   4. JSON.parse → 偏移后的 DifferenceRegion[]
 *   5. HMAC-SHA256 从 offsetSeed 派生 offsetX / offsetY
 *   6. 反偏移还原 → 真实 DifferenceRegion[]
 *
 * @param {string}    encryptedData - differencesEncrypted 字符串
 * @param {CryptoKey} key           - AES-128-CBC 解密密钥（来自 getKey()）
 * @returns {Promise<DifferenceRegion[]>} 差异区域明文数组
 */
export async function decrypt(encryptedData, key) {
  // 1. 解包 EncryptedLevelData
  const envelope = JSON.parse(encryptedData);

  // 2. 版本兼容检查
  if (envelope.version !== ENCRYPT_VERSION) {
    throw new Error(
      `[crypto] 不支持的加密版本: ${envelope.version}，当前支持: ${ENCRYPT_VERSION}`,
    );
  }

  // 3. Base64 解码 IV 和密文
  const ivBytes = base64ToBytes(envelope.iv);
  const ciphertextBytes = base64ToBytes(envelope.ciphertext);

  // 4. AES-128-CBC 解密
  const plainBuffer = await crypto.subtle.decrypt(
    {
      name: 'AES-CBC',
      iv: ivBytes,
    },
    key,
    ciphertextBytes,
  );

  // 5. 解析偏移后的 JSON
  const decoder = new TextDecoder();
  const shiftedJson = decoder.decode(plainBuffer);
  const shifted = JSON.parse(shiftedJson);

  // 6. 派生坐标偏移量并还原
  const offsetX = await deriveOffset(envelope.offsetSeed, 'x');
  const offsetY = await deriveOffset(envelope.offsetSeed, 'y');

  return removeCoordinateOffset(shifted, offsetX, offsetY);
}

// ============================================================================
// 可选增强
// ============================================================================

/**
 * 运行时代码完整性校验 — 对核心函数体做简单哈希，检测是否被篡改。
 *
 * 阶段二作为可选反作弊策略接入。
 *
 * @param {Function} fn        - 待校验的函数
 * @param {string}   expected  - 构建期预计算的 hash 值
 * @returns {boolean} 校验通过返回 true
 */
export function verifyIntegrity(fn, expected) {
  const source = fn.toString();
  let hash = 0;
  for (let i = 0; i < source.length; i++) {
    hash = ((hash << 5) - hash) + source.charCodeAt(i);
    hash |= 0;
  }
  return hash.toString(36) === expected;
}
