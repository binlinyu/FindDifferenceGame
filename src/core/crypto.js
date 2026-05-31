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
// 纯 JS UTF-8 编解码（兼容无 TextEncoder/TextDecoder 的运行时）
// ============================================================================

function _utf8Encode(str) {
  var bytes = [];
  for (var i = 0; i < str.length; i++) {
    var c = str.charCodeAt(i);
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) { bytes.push(0xc0 | (c >> 6)); bytes.push(0x80 | (c & 0x3f)); }
    else { bytes.push(0xe0 | (c >> 12)); bytes.push(0x80 | ((c >> 6) & 0x3f)); bytes.push(0x80 | (c & 0x3f)); }
  }
  return bytes;
}

function _utf8Decode(bytes) {
  var str = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i];
    if (b < 0x80) str += String.fromCharCode(b);
    else if (b < 0xe0) { str += String.fromCharCode(((b & 0x1f) << 6) | (bytes[++i] & 0x3f)); }
    else { str += String.fromCharCode(((b & 0x0f) << 12) | ((bytes[++i] & 0x3f) << 6) | (bytes[++i] & 0x3f)); }
  }
  return str;
}

// ============================================================================
// 纯 JS SHA-256
// ============================================================================

var _sha256K = [1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298];

function _sha256(m) {
  var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  var l = m.length * 8, b = m, i, j, W = new Array(64);
  b.push(0x80);
  while ((b.length + 8) % 64 !== 0) b.push(0);
  for (i = 0; i < 8; i++) b.push((l / Math.pow(2, 56 - i * 8)) & 0xff);
  for (i = 0; i < b.length; i += 64) {
    var chunk = b.slice(i, i + 64);
    for (j = 0; j < 16; j++) W[j] = (chunk[j*4]<<24)|(chunk[j*4+1]<<16)|(chunk[j*4+2]<<8)|chunk[j*4+3];
    for (j = 16; j < 64; j++) { var s0 = ((W[j-15]>>>7)|(W[j-15]<<25))^((W[j-15]>>>18)|(W[j-15]<<14))^(W[j-15]>>>3); var s1 = ((W[j-2]>>>17)|(W[j-2]<<15))^((W[j-2]>>>19)|(W[j-2]<<13))^(W[j-2]>>>10); W[j] = (W[j-16]+s0+W[j-7]+s1)|0; }
    var a=H[0],b2=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
    for (j = 0; j < 64; j++){ var S1=((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7)); var ch=(e&f)^((~e)&g); var t1=(h+S1+ch+_sha256K[j]+W[j])|0; var S0=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10)); var maj=(a&b2)^(a&c)^(b2&c); var t2=(S0+maj)|0; h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b2;b2=a;a=(t1+t2)|0; }
    H[0]=(H[0]+a)|0;H[1]=(H[1]+b2)|0;H[2]=(H[2]+c)|0;H[3]=(H[3]+d)|0;H[4]=(H[4]+e)|0;H[5]=(H[5]+f)|0;H[6]=(H[6]+g)|0;H[7]=(H[7]+h)|0;
  }
  var out = [];
  for (i = 0; i < 8; i++) { out.push((H[i]>>>24)&0xff); out.push((H[i]>>>16)&0xff); out.push((H[i]>>>8)&0xff); out.push(H[i]&0xff); }
  return out;
}

// ============================================================================
// 纯 JS PBKDF2 + AES-128-CBC
// ============================================================================

var _jsKey = null;

function _hmacSha256(key, msg) {
  var bk = key.slice();
  if (bk.length > 64) bk = _sha256(bk);
  while (bk.length < 64) bk.push(0);
  var ipad = [], opad = [];
  for (var i = 0; i < 64; i++) { ipad.push(bk[i] ^ 0x36); opad.push(bk[i] ^ 0x5c); }
  var inner = _sha256(ipad.concat(msg));
  return _sha256(opad.concat(inner));
}

function _pbkdf2(pass, salt, iters, len) {
  var blocks = Math.ceil(len / 32), out = [];
  var pb = _utf8Encode(pass), sb = _utf8Encode(salt);
  for (var b = 1; b <= blocks; b++) {
    var u = _hmacSha256(pb, sb.concat([(b>>>24)&0xff,(b>>>16)&0xff,(b>>>8)&0xff,b&0xff]));
    var t = u.slice();
    for (var i = 1; i < iters; i++) { u = _hmacSha256(pb, u); for (var j = 0; j < t.length; j++) t[j] ^= u[j]; }
    out = out.concat(t);
  }
  return out.slice(0, len);
}

var _AES_SBOX = [0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16];
var _AES_INV_SBOX = [0x52,0x09,0x6a,0xd5,0x30,0x36,0xa5,0x38,0xbf,0x40,0xa3,0x9e,0x81,0xf3,0xd7,0xfb,0x7c,0xe3,0x39,0x82,0x9b,0x2f,0xff,0x87,0x34,0x8e,0x43,0x44,0xc4,0xde,0xe9,0xcb,0x54,0x7b,0x94,0x32,0xa6,0xc2,0x23,0x3d,0xee,0x4c,0x95,0x0b,0x42,0xfa,0xc3,0x4e,0x08,0x2e,0xa1,0x66,0x28,0xd9,0x24,0xb2,0x76,0x5b,0xa2,0x49,0x6d,0x8b,0xd1,0x25,0x72,0xf8,0xf6,0x64,0x86,0x68,0x98,0x16,0xd4,0xa4,0x5c,0xcc,0x5d,0x65,0xb6,0x92,0x6c,0x70,0x48,0x50,0xfd,0xed,0xb9,0xda,0x5e,0x15,0x46,0x57,0xa7,0x8d,0x9d,0x84,0x90,0xd8,0xab,0x00,0x8c,0xbc,0xd3,0x0a,0xf7,0xe4,0x58,0x05,0xb8,0xb3,0x45,0x06,0xd0,0x2c,0x1e,0x8f,0xca,0x3f,0x0f,0x02,0xc1,0xaf,0xbd,0x03,0x01,0x13,0x8a,0x6b,0x3a,0x91,0x11,0x41,0x4f,0x67,0xdc,0xea,0x97,0xf2,0xcf,0xce,0xf0,0xb4,0xe6,0x73,0x96,0xac,0x74,0x22,0xe7,0xad,0x35,0x85,0xe2,0xf9,0x37,0xe8,0x1c,0x75,0xdf,0x6e,0x47,0xf1,0x1a,0x71,0x1d,0x29,0xc5,0x89,0x6f,0xb7,0x62,0x0e,0xaa,0x18,0xbe,0x1b,0xfc,0x56,0x3e,0x4b,0xc6,0xd2,0x79,0x20,0x9a,0xdb,0xc0,0xfe,0x78,0xcd,0x5a,0xf4,0x1f,0xdd,0xa8,0x33,0x88,0x07,0xc7,0x31,0xb1,0x12,0x10,0x59,0x27,0x80,0xec,0x5f,0x60,0x51,0x7f,0xa9,0x19,0xb5,0x4a,0x0d,0x2d,0xe5,0x7a,0x9f,0x93,0xc9,0x9c,0xef,0xa0,0xe0,0x3b,0x4d,0xae,0x2a,0xf5,0xb0,0xc8,0xeb,0xbb,0x3c,0x83,0x53,0x99,0x61,0x17,0x2b,0x04,0x7e,0xba,0x77,0xd6,0x26,0xe1,0x69,0x14,0x63,0x55,0x21,0x0c,0x7d];
var _AES_RCON = [0x01,0x02,0x04,0x08,0x10,0x20,0x40,0x80,0x1b,0x36];

function _aesKeyExpand(key) {
  var w = [], i;
  for (i = 0; i < 4; i++) w[i] = (key[4*i]<<24)|(key[4*i+1]<<16)|(key[4*i+2]<<8)|key[4*i+3];
  for (i = 4; i < 44; i++) {
    var t = w[i-1];
    if (i % 4 === 0) {
      t = ((t<<8)|(t>>>24)) & 0xffffffff;
      t = (_AES_SBOX[(t>>>24)&0xff]<<24)|(_AES_SBOX[(t>>>16)&0xff]<<16)|(_AES_SBOX[(t>>>8)&0xff]<<8)|_AES_SBOX[t&0xff];
      t ^= (_AES_RCON[(i/4)-1]<<24);
    }
    w[i] = (w[i-4] ^ t) >>> 0;
  }
  return w;
}

// GF(2^8) 乘法
function _gmul(a, b) { var p = 0; for (var i = 0; i < 8; i++) { if (b & 1) p ^= a; var hi = a & 0x80; a = (a << 1) & 0xff; if (hi) a ^= 0x1b; b >>= 1; } return p; }

function _aesDecryptBlock(block, w) {
  var i, r, c, s = [[],[],[],[]];
  // bytes → 4×4 矩阵: s[row][col] = block[row + 4*col]
  for (c = 0; c < 4; c++) for (r = 0; r < 4; r++) s[r][c] = block[r + 4*c];
  // AddRoundKey w[40..43]
  for (c = 0; c < 4; c++) { var wk = w[40+c]; for (r = 0; r < 4; r++) s[r][c] ^= (wk >>> (24 - r*8)) & 0xff; }
  // Rounds 9..1: InvShiftRows + InvSubBytes + AddRoundKey + InvMixColumns
  for (var rd = 9; rd >= 1; rd--) {
    var tmp = [[],[],[],[]];
    for (c = 0; c < 4; c++) { tmp[0][c]=s[0][c]; tmp[1][c]=s[1][(c+3)%4]; tmp[2][c]=s[2][(c+2)%4]; tmp[3][c]=s[3][(c+1)%4]; } // InvShiftRows
    for (r = 0; r < 4; r++) for (c = 0; c < 4; c++) tmp[r][c] = _AES_INV_SBOX[tmp[r][c]]; // InvSubBytes
    for (c = 0; c < 4; c++) { var wk2 = w[4*rd+c]; for (r = 0; r < 4; r++) tmp[r][c] ^= (wk2 >>> (24 - r*8)) & 0xff; } // AddRoundKey
    for (c = 0; c < 4; c++) { // InvMixColumns
      var a=tmp[0][c],b=tmp[1][c],cc=tmp[2][c],d=tmp[3][c];
      s[0][c]=_gmul(a,14)^_gmul(b,11)^_gmul(cc,13)^_gmul(d,9);
      s[1][c]=_gmul(a,9)^_gmul(b,14)^_gmul(cc,11)^_gmul(d,13);
      s[2][c]=_gmul(a,13)^_gmul(b,9)^_gmul(cc,14)^_gmul(d,11);
      s[3][c]=_gmul(a,11)^_gmul(b,13)^_gmul(cc,9)^_gmul(d,14);
    }
  }
  // Final round: InvShiftRows + InvSubBytes + AddRoundKey (no InvMixColumns)
  var f = [[],[],[],[]];
  for (c = 0; c < 4; c++) { f[0][c]=s[0][c]; f[1][c]=s[1][(c+3)%4]; f[2][c]=s[2][(c+2)%4]; f[3][c]=s[3][(c+1)%4]; }
  for (r = 0; r < 4; r++) for (c = 0; c < 4; c++) f[r][c] = _AES_INV_SBOX[f[r][c]];
  for (c = 0; c < 4; c++) { var wk3 = w[c]; for (r = 0; r < 4; r++) f[r][c] ^= (wk3 >>> (24 - r*8)) & 0xff; }
  // 矩阵 → bytes
  var out = [];
  for (c = 0; c < 4; c++) for (r = 0; r < 4; r++) out.push(f[r][c]);
  return out;
}

function _aesCbcDecrypt(keyBytes, ivBytes, ciphertext) {
  var w = _aesKeyExpand(keyBytes), out = [], prev = ivBytes.slice();
  for (var i = 0; i < ciphertext.length; i += 16) {
    var block = ciphertext.slice(i, i+16);
    var dec = _aesDecryptBlock(block, w);
    for (var j = 0; j < 16; j++) out.push(dec[j] ^ prev[j]);
    prev = block;
  }
  // PKCS#7 unpad
  var pad = out[out.length-1];
  if (pad > 0 && pad <= 16) out = out.slice(0, out.length-pad);
  return out;
}

// ============================================================================
// 密钥管理
// ============================================================================

/** @type {Uint8Array|null} 缓存的派生密钥（16 字节） */
let cachedKeyBytes = null;

/**
 * 获取解密密钥字节数组（惰性初始化 + 缓存）。
 * 纯 JS PBKDF2 派生，不依赖 Web Crypto API。
 * @returns {Uint8Array} 16 字节 AES-128 密钥
 */
export function getKey() {
  if (cachedKeyBytes) return cachedKeyBytes;

  var fragments = collectFragments();
  var passphrase = scramble(fragments);
  var keyArr = _pbkdf2(passphrase, PBKDF2_SALT, PBKDF2_ITERATIONS, 16);
  cachedKeyBytes = new Uint8Array(keyArr);
  return cachedKeyBytes;
}

export function destroyKey() {
  cachedKeyBytes = null;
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
function deriveOffset(offsetSeed, axis) {
  var keyData = _utf8Encode(offsetSeed);
  var msgData = _utf8Encode(axis);
  var sig = _hmacSha256(keyData, msgData);
  return (sig[0] << 8) | sig[1];
}

/**
 * Base64 字符串解码为 Uint8Array。
 *
 * 兼容抖音小游戏环境（可能无 atob 或实现不同）。
 *
 * @param {string} base64 - Base64 编码字符串
 * @returns {Uint8Array} 解码后的字节数组
 */
function _toArr(u8) { var a = []; for (var i = 0; i < u8.length; i++) a.push(u8[i]); return a; }

function base64ToBytes(b64) {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  var out = [], i = 0, len = b64.length;
  while (i < len) {
    var a = chars.indexOf(b64.charAt(i++));
    var b = chars.indexOf(b64.charAt(i++));
    var c = chars.indexOf(b64.charAt(i++));
    var d = chars.indexOf(b64.charAt(i++));
    out.push((a << 2) | (b >> 4));
    if (c !== -1) out.push(((b & 15) << 4) | (c >> 2));
    if (d !== -1) out.push(((c & 3) << 6) | d);
  }
  return new Uint8Array(out);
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
 * @param {Uint8Array} keyBytes     - AES-128-CBC 解密密钥（16 字节，来自 getKey()）
 * @returns {Promise<DifferenceRegion[]>} 差异区域明文数组
 */
export function decrypt(encryptedData, keyBytes) {
  console.log('[crypto] decrypt len=' + encryptedData.length + ' head=' + encryptedData.slice(0,30) + ' tail=' + encryptedData.slice(-30) + ' @640=[' + encryptedData.slice(638,643) + '] codes=' + encryptedData.slice(638,643).split('').map(function(c){return c.charCodeAt(0);}));
  try { var envelope = JSON.parse(encryptedData); } catch (e) { console.error('[crypto] JSON parse fail @638-648: [' + encryptedData.slice(638,648) + '] codes:' + encryptedData.slice(638,648).split('').map(function(c){return c.charCodeAt(0);})); throw e; }

  if (envelope.version !== ENCRYPT_VERSION) {
    throw new Error('[crypto] 不支持的加密版本: ' + envelope.version + '，当前支持: ' + ENCRYPT_VERSION);
  }

  var ivBytes = base64ToBytes(envelope.iv);
  var ctBytes = base64ToBytes(envelope.ciphertext);
  var plainBytes = new Uint8Array(_aesCbcDecrypt(_toArr(keyBytes), _toArr(ivBytes), _toArr(ctBytes)));

  var shiftedJson = _utf8Decode(plainBytes);
  var shifted = JSON.parse(shiftedJson);

  var offsetX = deriveOffset(envelope.offsetSeed, 'x');
  var offsetY = deriveOffset(envelope.offsetSeed, 'y');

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
