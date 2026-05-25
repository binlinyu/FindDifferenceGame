/**
 * encrypt-levels.js — 关卡差异数据加密工具
 *
 * 读取 levels_answers_plain.json 中的明文差异区域坐标，
 * 使用 AES-128-CBC + 坐标偏移双层加密，为每一关生成
 * differencesEncrypted 字符串。
 *
 * ## 使用方式
 *
 *   # 设置密钥环境变量（32 位 hex 字符串 = 16 字节密钥种子）
 *   export DIFFGAME_AES_KEY="a3f97c2e1b4d8e6f"
 *
 *   # 运行脚本
 *   node tools/encrypt-levels.js
 *
 *   # 输出文件: levels_encrypted.json
 *   #   格式: { "level-001": "<differencesEncrypted 字符串>", ... }
 *
 *   将输出值逐行复制到 src/data/levels/level-NNN.js 的
 *   differencesEncrypted 字段即可。
 *
 * ## 加密流水线
 *
 *   明文 DifferenceRegion[]
 *     ↓ 1. 坐标偏移混淆 (offsetSeed → HMAC-SHA256 → offsetX/offsetY)
 *   偏移后 JSON 字符串
 *     ↓ 2. AES-128-CBC 加密 (PBKDF2 派生密钥 + 随机 IV)
 *   EncryptedLevelData { ciphertext, iv, offsetSeed, version }
 *     ↓ 3. JSON.stringify 序列化
 *   differencesEncrypted 字符串
 *
 * ## 与游戏端 crypto.js 的兼容性
 *
 * 本脚本使用 Node.js crypto 模块，游戏端使用 Web Crypto API。
 * 两者在以下环节保证兼容：
 *   - PBKDF2: 相同 passphrase / salt / iterations / hash / key length
 *   - AES-128-CBC: 相同 cipher、padding（PKCS#7）
 *   - HMAC-SHA256: 相同算法、相同输入
 *   - Base64: 标准编码
 *
 * 验证兼容性：游戏端调用 crypto.decrypt() 应能正确还原明文坐标。
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// ============================================================================
// 配置
// ============================================================================

const INPUT_FILE = path.join(__dirname, '..', 'levels_answers_plain.json');
const OUTPUT_FILE = path.join(__dirname, '..', 'levels_encrypted.json');

// PBKDF2 参数（必须与游戏端 src/core/crypto.js 中的完全一致）
const PBKDF2_SALT = 'fd-game-salt';
const PBKDF2_ITERATIONS = 10000;
const PBKDF2_HASH = 'sha256';
const AES_KEY_LENGTH = 16;       // 128 bits
const AES_ALGORITHM = 'aes-128-cbc';
const IV_LENGTH = 16;            // 128 bits
const ENCRYPT_VERSION = 1;

// 坐标取模范围
const MAX_COORD = 65536;

// ============================================================================
// 密钥派生（必须与游戏端 crypto.js getKey() 完全一致）
// ============================================================================

/**
 * 从 passphrase 派生 AES-128 密钥。
 *
 * 游戏端通过分散碎片拼接出相同的 passphrase，然后走同样的 PBKDF2 派生。
 * 构建期直接使用环境变量 DIFFGAME_AES_KEY 作为 passphrase。
 *
 * @param {string} passphrase - 密钥种子字符串
 * @returns {Buffer} 16 字节 AES 密钥
 */
function deriveKey(passphrase) {
  return crypto.pbkdf2Sync(
    passphrase,
    PBKDF2_SALT,
    PBKDF2_ITERATIONS,
    AES_KEY_LENGTH,
    PBKDF2_HASH,
  );
}

/**
 * 从 offsetSeed 派生 X 或 Y 坐标偏移量（与游戏端一致）。
 *
 * @param {string} offsetSeed - 十进制字符串形式的 32-bit 无符号整数
 * @param {'x'|'y'} axis - 坐标轴
 * @returns {number} 0-65535 的偏移量
 */
function deriveOffset(offsetSeed, axis) {
  const hmac = crypto.createHmac('sha256', offsetSeed);
  hmac.update(axis);
  // 取 HMAC 结果的前 2 字节，转为 16-bit 无符号整数
  return hmac.digest().readUInt16BE(0);
}

// ============================================================================
// 坐标偏移
// ============================================================================

/**
 * 对差异区域的所有坐标应用偏移。
 *
 * 支持 circle（偏移 center）和 polygon（偏移 vertices 中每个顶点）。
 *
 * @param {object[]} regions - 明文 DifferenceRegion 数组
 * @param {number} offsetX - X 方向偏移量
 * @param {number} offsetY - Y 方向偏移量
 * @returns {object[]} 偏移后的区域数组
 */
function applyCoordinateOffset(regions, offsetX, offsetY) {
  return regions.map(region => {
    const shifted = { ...region };

    if (region.type === 'circle' && region.center) {
      shifted.center = {
        x: (region.center.x + offsetX) % MAX_COORD,
        y: (region.center.y + offsetY) % MAX_COORD,
      };
    }

    if (region.type === 'polygon' && region.vertices) {
      shifted.vertices = region.vertices.map(v => ({
        x: (v.x + offsetX) % MAX_COORD,
        y: (v.y + offsetY) % MAX_COORD,
      }));
    }

    return shifted;
  });
}

// ============================================================================
// AES 加密
// ============================================================================

/**
 * AES-128-CBC 加密明文字符串。
 *
 * @param {string} plaintext - 待加密的 JSON 字符串
 * @param {Buffer} key - 16 字节 AES 密钥
 * @returns {{ ciphertext: string, iv: string }} Base64 编码的密文和 IV
 */
function aesEncrypt(plaintext, key) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(AES_ALGORITHM, key, iv);
  // 禁用自动 PKCS#7 填充以外的行为（Node.js 默认 PKCS#7）
  cipher.setAutoPadding(true);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
  };
}

// ============================================================================
// 单关加密
// ============================================================================

/**
 * 加密单个关卡的差异区域数据。
 *
 * @param {object[]} regions - DifferenceRegion 明文数组
 * @param {Buffer} aesKey - 16 字节 AES 密钥
 * @returns {string} differencesEncrypted 字符串（EncryptedLevelData JSON）
 */
function encryptOneLevel(regions, aesKey) {
  // 1. 生成随机 offsetSeed（32-bit 无符号整数）
  const offsetSeed = crypto.randomBytes(4).readUInt32BE(0);

  // 2. 派生 X/Y 偏移量
  const offsetX = deriveOffset(String(offsetSeed), 'x');
  const offsetY = deriveOffset(String(offsetSeed), 'y');

  // 3. 应用坐标偏移
  const shifted = applyCoordinateOffset(regions, offsetX, offsetY);

  // 4. AES-128-CBC 加密
  const { ciphertext, iv } = aesEncrypt(JSON.stringify(shifted), aesKey);

  // 5. 打包信封
  const envelope = {
    ciphertext,
    iv,
    offsetSeed: String(offsetSeed),
    version: ENCRYPT_VERSION,
  };

  return JSON.stringify(envelope);
}

// ============================================================================
// 主流程
// ============================================================================

function main() {
  // 读取 passphrase
  const passphrase = process.env.DIFFGAME_AES_KEY;
  if (!passphrase) {
    console.error('[ERROR] 环境变量 DIFFGAME_AES_KEY 未设置。');
    console.error('  示例: export DIFFGAME_AES_KEY="a3f97c2e1b4d8e6f"');
    console.error('  请设置一个 16 字符的 hex 字符串作为密钥种子。');
    process.exit(1);
  }

  // 派生 AES 密钥
  const aesKey = deriveKey(passphrase);
  console.log(`[INFO] 密钥种子: ${passphrase}`);
  console.log(`[INFO] PBKDF2 派生 AES 密钥: ${aesKey.toString('hex')} (${aesKey.length * 8} bits)`);

  // 读取明文答案
  console.log(`[INFO] 读取明文答案: ${INPUT_FILE}`);
  if (!fs.existsSync(INPUT_FILE)) {
    console.error(`[ERROR] 文件不存在: ${INPUT_FILE}`);
    console.error('  请先创建 levels_answers_plain.json，格式参考 docs/SECURITY_DESIGN.md');
    process.exit(1);
  }

  const raw = JSON.parse(fs.readFileSync(INPUT_FILE, 'utf8'));

  // 兼容两种格式：
  //   v1: { "level-001": [diff, ...], ... }
  //   v2: { meta: {...}, levels: { "level-001": { differences: [...], ... }, ... } }
  let levelsMap;
  if (raw.levels) {
    // v2 格式
    levelsMap = raw.levels;
    if (raw.meta) {
      console.log(`[INFO] 数据版本: ${raw.meta.version}, 画布: ${raw.meta.canvasSize.width}x${raw.meta.canvasSize.height}`);
    }
  } else {
    // v1 格式（向后兼容）
    levelsMap = raw;
  }

  const levelIds = Object.keys(levelsMap);

  if (levelIds.length === 0) {
    console.error('[ERROR] levels_answers_plain.json 中没有找到任何关卡数据。');
    process.exit(1);
  }

  console.log(`[INFO] 找到 ${levelIds.length} 个关卡`);

  // 逐关加密
  const encryptedOutput = {};
  let totalRegions = 0;

  for (const levelId of levelIds) {
    const entry = levelsMap[levelId];

    // 提取差异数组（兼容 v1 直接数组 和 v2 嵌套对象）
    const regions = Array.isArray(entry) ? entry : entry.differences;

    if (!Array.isArray(regions) || regions.length === 0) {
      console.warn(`[WARN] ${levelId} 差异区域为空，跳过`);
      continue;
    }

    // 加密时保留 hint 等附加字段，仅对坐标应用偏移
    const encrypted = encryptOneLevel(regions, aesKey);
    encryptedOutput[levelId] = encrypted;
    totalRegions += regions.length;

    // 打印预览（前 60 字符 + 后 20 字符）
    const entryName = (entry.name) ? ` (${entry.name})` : '';
    const preview = encrypted.length > 100
      ? encrypted.slice(0, 60) + ' ... ' + encrypted.slice(-20)
      : encrypted;
    console.log(`  ${levelId}${entryName}: ${regions.length} 差异 → ${preview}`);
  }

  // 写入输出文件
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(encryptedOutput, null, 2), 'utf8');
  console.log(`\n[DONE] 已加密 ${levelIds.length} 个关卡，共 ${totalRegions} 个差异区域`);
  console.log(`[DONE] 输出文件: ${OUTPUT_FILE}`);
  console.log(`[DONE] 请将输出值复制到 src/data/levels/level-NNN.js 的 differencesEncrypted 字段`);
}

main();
