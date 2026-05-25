# 本地安全校验方案设计

> 项目：微信小游戏「找不同」
> 依据：docs/ENGINEERING_SPEC.md（工程规范）
> 版本：v0.3（真实加密已落地，加密工具可用）
> 日期：2026-05-18

---

## 1. 概述

本方案为纯单机微信小游戏「找不同」设计本地安全校验机制。核心诉求：

1. **答案不可直接读取** — 差异区域坐标不在前端代码或 JSON 中明文出现。
2. **校验逻辑可运行但难以逆向** — 攻击者即使拿到加密数据，也需较大代价破解单关答案。
3. **对游戏性能影响极小** — 解密运算为亚毫秒级，命中测试为纯内存几何计算。

### 与工程规范的关系

本方案完全遵循 `docs/ENGINEERING_SPEC.md`：
- 文件位置：`src/core/validator.js`（校验入口）、`src/core/crypto.js`（加解密接口）
- 核心函数签名：`validateClick(clickX, clickY, levelData, foundSet)`
- 差异区域形状：圆形 (`circle`) + 多边形 (`polygon`)
- 关卡片段：`differencesEncrypted`（单一密文字符串字段）+ `totalDifferences`（明文）
- 差异 ID：从 1 开始自增

### 威胁模型

| 攻击者等级 | 能力 | 本方案防御效果 |
|---|---|---|
| L1 普通玩家 | 查看前端文件、抓包 | 完全防御 — 答案密文存储，无明文 |
| L2 技术玩家 | 反编译、搜索字符串、console 注入 | 有效阻挡 — 密钥分散构造，函数混淆 |
| L3 专业逆向 | 动态调试、Hook 函数、内存 dump | 增加成本 — 反调试 + 内存及时清理 |
| L4 极限逆向 | 修改引擎、patch 校验函数 | 无法完全防御，但非设计目标 |

---

## 2. 答案数据格式

### 2.1 差异区域明文结构

与 `ENGINEERING_SPEC.md §四` 对齐，两种形状：

```javascript
/**
 * @typedef {Object} DifferenceRegion
 * @property {number} id                - 差异 ID，从 1 开始自增
 * @property {'circle'|'polygon'} type  - 命中区域类型
 * @property {{x: number, y: number}} [center]  - 圆心（type='circle' 时必填）
 * @property {number} [radius]          - 半径（type='circle' 时必填）
 * @property {Array<{x: number, y: number}>} [vertices] - 顶点数组（type='polygon' 时必填）
 */

// 示例
const regions = [
  { id: 1, type: 'circle',  center: { x: 120, y: 340 }, radius: 30 },
  { id: 2, type: 'polygon', vertices: [{ x: 100, y: 200 }, { x: 130, y: 200 }, { x: 115, y: 240 }] },
];
```

### 2.2 关卡数据文件格式

对齐 `ENGINEERING_SPEC.md §二`，`differencesEncrypted` 为单一字符串字段：

```javascript
// src/data/levels/level-001.js
export default {
  // ---- 明文元数据 ----
  id: 'level-001',
  name: '春日花园',
  difficulty: 1,
  timeLimit: 60,
  hintCount: 3,

  images: {
    original: 'level-001/original.jpg',
    altered:  'level-001/altered.jpg',
  },

  // ---- 密文差异数据 ----
  // ★ 严禁明文存储坐标。此字段由 crypto.encrypt() 生成。
  // 阶段一（桩）：值为 JSON.stringify(DifferenceRegion[]) 的字符串
  // 阶段三（生产）：值为 JSON.stringify(EncryptedLevelData) 的字符串，
  //   其中 EncryptedLevelData = { ciphertext, iv, offsetSeed, version }
  differencesEncrypted: '[...]',

  // 差异总数（明文可读，用于 UI 展示而不需要解密）
  totalDifferences: 5,
};
```

**约束**：除 `totalDifferences` 外，任何能反推出差异位置的数据都不得明文出现在此文件中。

---

## 3. 加密方案

采用**双层保护**：AES-128-CBC 对称加密（第一层）+ 坐标偏移混淆（第二层）。

### 3.1 第一层 — AES-128-CBC 对称加密

**选型理由**：微信小游戏 JavaScript 运行时原生支持 Web Crypto API（`crypto.subtle`），无需引入第三方加密库，包体积零增长，加解密速度在毫秒级。最低基础库版本要求 2.20.1+，在 `game.json` 中声明。

| 参数 | 值 |
|---|---|
| 算法 | AES-128-CBC |
| 密钥长度 | 128 bits (16 bytes) |
| IV | 每关随机生成 16 bytes，Base64 存入 envelope |
| 填充 | PKCS#7（Web Crypto 默认） |

### 3.2 第二层 — 坐标偏移混淆

即使攻击者成功解密 AES 密文得到 JSON 明文，坐标本身也经过了**固定偏移**处理。偏移量由 `offsetSeed` 通过 HMAC-SHA256 确定性派生。

**偏移规则**：

```
offsetX = HMAC-SHA256(offsetSeed, 'x').first2Bytes
offsetY = HMAC-SHA256(offsetSeed, 'y').first2Bytes

真实坐标 = (偏移后坐标 - offset + 65536) % 65536
```

**关键设计**：`offsetSeed` 随密文一同发布，但它本身不泄露答案——攻击者拿到种子仍需先 AES 解密才能得到偏移后的坐标，而偏移后的坐标仍然不是真实坐标。

### 3.3 完整加密流水线

```
原始 DifferenceRegion[]
    │
    ▼
[坐标偏移混淆]  ← offsetSeed（随机 32-bit → HMAC-SHA256 派生 offsetX/offsetY）
    │
    ▼
偏移后的 JSON 字符串
    │
    ▼
[AES-128-CBC 加密]  ← 随机 IV（16 bytes） + AES Key（仅存开发机环境变量）
    │
    ▼
打包 EncryptedLevelData { ciphertext: Base64(密文), iv: Base64(IV), offsetSeed, version }
    │
    ▼
JSON.stringify(envelope) → 写入 level-xxx.js 的 differencesEncrypted 字段
```

### 3.4 differencesEncrypted 字段结构

阶段三时，`differencesEncrypted` 的值为 `EncryptedLevelData` 的 JSON 字符串：

```javascript
// EncryptedLevelData 内部结构
{
  ciphertext: "x9K3...==",   // AES-128-CBC 密文 + Base64
  iv:         "aB7c...==",   // 随机 16 字节 IV + Base64
  offsetSeed: "2847193847",  // 十进制字符串，4 字节无符号整数
  version:    1,             // 加密方案版本号
}
```

阶段一（桩）时，`differencesEncrypted` 直接为 `JSON.stringify(DifferenceRegion[])`，不含加密和偏移。

---

## 4. 密钥管理

### 4.1 密钥派生方案

**核心原则：密钥不以完整形式存在于任何单一位置。**

采用「碎片拼接 + 单向派生」策略，实现在 `crypto.js` 的 `getKey()` 中。

**碎片分散（阶段三）**：

| 碎片 | 伪装位置 | 伪装名 | 值示例 |
|---|---|---|---|
| p1 | `utils/audio.js` | `getAudioFormatVersion()` | `"a3f9"` |
| p2 | `components/timer.js` | `getTimerTickRate()` | `"7c2e"` |
| p3 | `config/constants.js` | `getDefaultHintCooldown()` | `"1b4d"` |
| p4 | `core/levelManager.js` | `getMaxLevelId()` | `"8e6f"` |

**派生流程**：

```
p1, p2, p3, p4（从各模块收集）
    │
    ▼
scramble([p1, p2, p3, p4])  — XOR + 交叉拼接，不是简单 concat
    │
    ▼
passphrase（明文密钥材料，仅存在于内存）
    │
    ▼
PBKDF2(passphrase, salt, 10000 iterations, SHA-256)
    │
    ▼
CryptoKey（AES-CBC, 128-bit, 仅 decrypt 权限）
```

> 验收标准：对发布包执行 `grep -r` 搜索 `validateClick`、`decrypt`、`AES`、`crypto` 等关键词，不应直接定位到密钥派生逻辑。

### 4.2 密钥生命周期

| 阶段 | 存放位置 | 生命周期 |
|---|---|---|
| 构建期 | 开发机环境变量 `DIFFGAME_AES_KEY` | 构建完成后从 CI 日志清除 |
| 运行时（碎片） | 分散在 4+ 个 .js 文件中，伪装成业务常量 | 代码包内常驻（无可避免） |
| 运行时（派生密钥） | `crypto.js` 模块级变量 `cachedKey` | 游戏退出/切后台时置 null，回前台重新派生 |
| 运行时（解密数据） | `validator.js` 内解密后的 `DifferenceRegion[]`（临时变量） | 函数返回后由 GC 回收 |

### 4.3 解密时机

**已实施方案：关卡加载时一次性解密并缓存。**

由于 Web Crypto API 的 `crypto.subtle.decrypt()` 为异步操作，无法在同步的 `validateClick()` 中直接调用。采用以下数据流：

```
游戏启动 → crypto.getKey() [异步 PBKDF2，密钥缓存]
    │
关卡进入 → validator.loadLevelData(levelData) [异步，解密 + 缓存到 Map]
    │
玩家点击 → validator.validateClick(x, y, levelData, foundSet) [同步，命中测试]
    │
关卡退出 → validator.unloadLevel(levelId) [覆写 + 清除缓存]
    │
切后台   → validator.destroyCache() [清除全部缓存 + 密钥置 null]
```

**安全增强**：

1. 解密后的坐标在缓存中存储；关卡退出时覆写数组内容后删除（`d.center.x = 0; diffCache.delete()`）。
2. 微信切后台时调用 `destroyCache()` 清除全部缓存和密钥。
3. `CryptoKey` 仅赋予 decrypt 权限，攻击者即使获取也无法反向加密或用于其他用途。

---

## 5. 接口设计

### 5.1 核心数据流

```
导入阶段（场景 init，async）：
  const diffs = await loadLevelData(levelData);
  // loadLevelData 内部调用 crypto.decrypt() 完成解密
  // 结果缓存在模块级 Map 中

点击阶段（同步）：
  const result = validateClick(imgX, imgY, levelData, foundSet);
  // validateClick 从缓存读取，不做任何异步/解密操作
  // 缓存未命中时返回 { hit: false }（调用方应先 loadLevelData）

清理阶段：
  unloadLevel(levelId);      // 关卡退出
  destroyCache();            // 游戏切后台
```

### 5.2 loadLevelData（新增）

```javascript
/**
 * 加载关卡差异数据（异步解密 + 缓存）。
 * 在进入关卡时调用一次，完成解密后将数据缓存在模块级 Map 中。
 *
 * @param {object} levelData - 关卡数据对象
 * @returns {Promise<DifferenceRegion[]>} 解密后的差异区域数组
 */
export async function loadLevelData(levelData);
```

### 5.3 validateClick

```javascript
/**
 * 校验玩家点击是否命中某个未找到的差异区域。
 *
 * @param {number}      clickX    - 玩家点击的 x 坐标（canvas / 图片坐标系）
 * @param {number}      clickY    - 玩家点击的 y 坐标（canvas / 图片坐标系）
 * @param {object}      levelData - 关卡数据对象（level-xxx.js 的 default export）
 * @param {Set<number>} foundSet  - 已找到的差异 ID 集合
 * @returns {{ hit: boolean, diffId?: number }}
 *   hit    - true 表示命中一个未找到的差异区域
 *   diffId - 命中的差异 ID（仅 hit=true 时有效，从 1 开始）
 */
export function validateClick(clickX, clickY, levelData, foundSet);
```

**击中判定逻辑**：

```
1. 从缓存读取 levelData.id 对应的 DifferenceRegion[]
2. 缓存未命中 → 返回 { hit: false }（调用方应先调用 loadLevelData）
3. 遍历所有区域：
   - 如果 region.id 在 foundSet 中 → 跳过（已找到）
   - hitTestCircle 或 hitTestPolygon → 命中则返回 { hit: true, diffId: region.id }
4. 所有区域均未命中 → { hit: false }
```

**几何算法**：

- 圆形：`(px - cx)² + (py - cy)² ≤ radius²`（平方比较，避免 Math.sqrt）
- 多边形：射线法（Ray Casting），从点向正右方发射水平射线，统计与多边形各边的交点数量，奇数在内部、偶数在外部

### 5.4 辅助函数

```javascript
/** 对已解密数组做命中测试（预解密场景，同步） */
export function findHit(clickX, clickY, diffs, foundSet);

/** 获取差异明文数组（优先缓存，未命中时自动 loadLevelData，异步） */
export async function getDifferences(levelData);

/** 卸载关卡缓存（关卡退出时调用，同步） */
export function unloadLevel(levelId);

/** 销毁全部缓存和密钥（切后台时调用，同步） */
export function destroyCache();

/** 返回尚未找到的差异数量（同步） */
export function getRemainingCount(foundSet, totalCount);

/** 判断是否已找齐全部差异（同步） */
export function isAllFound(foundSet, totalCount);
```

### 5.5 接口边界约定

| 事项 | 约定 |
|---|---|
| 坐标系 | Canvas / 关卡图片坐标系，以左上角为原点，像素单位 |
| 容差 | 默认无容差（精确比对），如需容差由调用方自行扩展命中区域 |
| 调用方式 | 同步调用，返回值立即可用 |
| 重复点击 | 由调用方通过 foundSet 自行去重，校验函数仅跳过 foundSet 中的 ID |
| diffId | 从 1 开始，对应 foundSet 中的差异 ID 和 totalDifferences 的总数语义 |
| 核心层约束 | core/ 层不得引用 scenes/ 或 components/ |

### 5.6 调用方集成示例

```javascript
// scenes/gameScene.js — init 阶段
import { loadLevelData, validateClick, findHit, unloadLevel, destroyCache,
         getRemainingCount, isAllFound } from '../core/validator.js';

async function initLevel() {
  // 进入关卡时：异步解密 + 缓存
  const diffs = await loadLevelData(currentLevelData);
  // diffs 即为解密后的 DifferenceRegion[]
}

function onCanvasClick(screenX, screenY) {
  const { imgX, imgY } = transformToImageCoords(screenX, screenY);

  // 点击时：同步命中测试（从缓存读取）
  const result = validateClick(imgX, imgY, currentLevelData, foundSet);
  // result: { hit: boolean, diffId?: number }

  if (result.hit) {
    foundSet.add(result.diffId);
    showSuccessFeedback(imgX, imgY, result.diffId);
    playSound('correct');

    if (isAllFound(foundSet, currentLevelData.totalDifferences)) {
      onLevelComplete();
    } else {
      updateUI(getRemainingCount(foundSet, currentLevelData.totalDifferences));
    }
  } else {
    showMissFeedback(imgX, imgY);
    playSound('miss');
  }
}
```

---

## 6. 反调试 / 反作弊策略

以下策略按侵入性从低到高排列。阶段一以注释形式预留在 `validator.js` 中，阶段二按需激活。

### 6.1 函数完整性校验

```javascript
// crypto.js — verifyIntegrity()
// 利用 Function.prototype.toString() 获取函数源码并计算 32-bit hash，
// 与构建期预计算的 expected hash 比对。
// 攻击者若替换 validateClick 为 () => ({ hit: true }) 则 hash 不匹配。
```

### 6.2 调试环境检测

三种检测方法叠加使用：
- **Console 属性数量**：正式版微信会精简 console，属性数量 ≤9；开发版保留完整属性
- **debugger 语句耗时**：正式版无调试器，`debugger` 无开销；开发版触发断点暂停
- **wx.getAccountInfoSync**：检查 `envVersion` 是否为 `develop` 或 `trial`

检测到调试环境时：静默调整返回值（随机返回 `{ hit: false }`），干扰逆向分析。

### 6.3 点击时间节奏检测

正常人类点击间隔 200ms-2000ms。脚本/外挂通常 < 50ms。通过滑动窗口统计异常间隔次数，超过阈值后标记为可疑或屏蔽。

### 6.4 内存数据掩码

解密后的坐标在内存中与运行时随机数做 XOR 掩码，使内存 dump 分析无法直接读取真实坐标。掩码值在模块初始化时随机生成，不持久化。

### 6.5 代码混淆（构建期）

使用 `javascript-obfuscator` 对发布包做混淆，重点混淆 `crypto.js` 和 `validator.js`（控制流扁平化、字符串数组化、死代码注入），其他模块轻量混淆以平衡安全与性能。

---

## 7. 注意事项与局限

### 7.1 单机方案的本质限制

只要代码在客户端运行，理论上总能被逆向。本方案的目标不是「不可破解」，而是：
- 让破解成本超过重新玩一局的成本
- 普通玩家无法通过简单的文件搜索或抓包获取答案
- 即使泄露单个关卡的答案，也不影响其他关卡（每关独立 IV 和偏移种子）

### 7.2 开发体验与安全的平衡

| 建议 | 说明 |
|---|---|
| 调试开关 | `DIFFGAME_DEBUG=true` 模式，阶段一桩实现天然支持调试 |
| 关卡编辑器 | 独立 Node.js 脚本，不在游戏包内，使用 `encrypt()` 批量生成密文 |
| 日志脱敏 | 任何 console 输出不得包含坐标信息，包括开发期 |

### 7.3 微信平台注意事项

- **Web Crypto API 兼容性**：基础库 2.20.1+，需在 `game.json` 中声明最低基础库版本
- **包体积**：使用原生 Web Crypto API 零额外依赖，第三方方案如 CryptoJS 增加约 20-50KB
- **分包限制**：`crypto.js` 和 `validator.js` 必须在主包，不可被分包替换

### 7.4 与工程规范的待确认事项

- [ ] 关卡图片坐标系的 Canvas 映射关系（缩放/裁剪/偏移）—— 由 gameScene 负责转换
- [ ] 差异区域形状是否需补充「椭圆」类型 —— 当前仅 circle 和 polygon
- [ ] validateClick 是否需要在 Web Worker 中运行以增强安全隔离
- [ ] 解密时机最终方案 —— 见 §4.3 备选方案待评审
- [ ] 正式版是否完全剥离 console 输出

---

## 9. 加密工具使用说明

### 9.1 环境准备

加密工具 `tools/encrypt-levels.js` 是一个 Node.js 脚本，用于将明文差异坐标加密为 `differencesEncrypted` 字符串。

**前置要求**：Node.js 16+（使用内置 `crypto` 模块，无需额外依赖）。

### 9.2 设置密钥

```bash
# 设置环境变量 DIFFGAME_AES_KEY 为 16 字符 hex 字符串（密钥种子）
# 此值必须与游戏端 crypto.js 中碎片拼接得到的 passphrase 完全一致
export DIFFGAME_AES_KEY="a3f97c2e1b4d8e6f"
```

**密钥一致性约束**：

| 端 | passphrase 来源 | PBKDF2 参数 |
|---|---|---|
| Node.js 构建脚本 | 环境变量 `DIFFGAME_AES_KEY` | salt=`fd-game-salt`, iterations=10000, hash=SHA-256, keylen=128bit |
| 微信小游戏 | 4 个碎片 → `scramble()` 拼接 | 同上（完全相同） |

### 9.3 运行脚本

```bash
# 在项目根目录下执行
node tools/encrypt-levels.js
```

脚本流程：

1. 读取 `levels_answers_plain.json`（项目根目录）
2. 从环境变量读取 passphrase，PBKDF2 派生 AES-128 密钥
3. 逐关执行：坐标偏移混淆 → AES-128-CBC 加密 → 打包 `EncryptedLevelData`
4. 输出 `levels_encrypted.json`（项目根目录）

### 9.4 输出格式

```json
{
  "level-001": "{\"ciphertext\":\"x9K3...==\",\"iv\":\"aB7c...==\",\"offsetSeed\":\"2847193847\",\"version\":1}",
  "level-002": "{\"ciphertext\":\"mF2p...==\",\"iv\":\"dE8f...==\",\"offsetSeed\":\"3912048563\",\"version\":1}"
}
```

每个键对应的值即为可直接粘贴到 `level-NNN.js` 中 `differencesEncrypted` 字段的字符串。

### 9.5 填入关卡文件

打开 `src/data/levels/level-001.js`，将 `differencesEncrypted` 字段替换：

```javascript
// 修改前
differencesEncrypted: 'PLACEHOLDER',

// 修改后（从 levels_encrypted.json 复制对应值）
differencesEncrypted: '{"ciphertext":"x9K3...==","iv":"aB7c...==","offsetSeed":"2847193847","version":1}',
```

### 9.6 验证加解密一致性

1. 运行 `node tools/encrypt-levels.js` 生成密文
2. 将密文填入关卡文件
3. 在小游戏环境中调用 `await getDifferences(levelData)`，确认返回的坐标与 `levels_answers_plain.json` 中的原始明文一致
4. 坐标误差应为 0（精确还原）

### 9.7 更新差异坐标

当需要调整某关的差异位置时：

1. 修改 `levels_answers_plain.json` 中对应关卡的坐标
2. 重新运行 `node tools/encrypt-levels.js`
3. 将新生成的 `differencesEncrypted` 字符串替换到关卡文件

**注意**：每次重新加密会生成新的随机 `offsetSeed` 和 `iv`，密文会完全改变，即使明文完全相同。这是正常行为。

### 9.8 安全提醒

- `DIFFGAME_AES_KEY` **严禁写入版本控制**（`.gitignore` 或 CI/CD secret 变量）。
- `levels_answers_plain.json` **严禁提交到公开仓库**（包含所有关卡明文答案）。
- `tools/encrypt-levels.js` 可进入版本控制（脚本不含密钥）。
- 更换 passphrase 后，所有关卡的 `differencesEncrypted` 必须重新生成。

---
## A. 附录

### A.1 明文答案文件格式 (levels_answers_plain.json)

```json
{
  "meta": {
    "description": "找不同小游戏 - 关卡差异坐标明文数据（加密前）",
    "version": "0.2.0",
    "canvasSize": { "width": 750, "height": 1334 },
    "safetyZone": { "top": 40, "bottom": 60 },
    "usage": "此文件仅供工具脚本使用，严禁放入 src/ 客户端目录"
  },
  "levels": {
    "level-001": {
      "name": "春日花园",
      "difficulty": 1,
      "totalDifferences": 3,
      "differences": [
        { "id": 1, "type": "circle",  "center": { "x": 180, "y": 380 }, "radius": 35,
          "hint": "花丛中少了一朵红花" },
        { "id": 2, "type": "circle",  "center": { "x": 520, "y": 280 }, "radius": 28,
          "hint": "蝴蝶颜色不同" },
        { "id": 3, "type": "polygon", "vertices": [{ "x": 370, "y": 640 }, { "x": 420, "y": 630 }, { "x": 410, "y": 690 }, { "x": 380, "y": 700 }],
          "hint": "花园小径旁的工具不见了" }
      ]
    }
  }
}
```

`differences` 数组中的 `hint` 字段为可选提示文本，会随坐标一同加密。

### A.2 加密后关卡文件示例

```javascript
// src/data/levels/level-001.js（加密后）
export default {
  id: 'level-001',
  name: '春日花园',
  difficulty: 1,
  timeLimit: 120,
  hintCount: 4,
  images: {
    original: 'level-001/original.jpg',
    altered:  'level-001/altered.jpg',
  },
  // ★ 此字段由 tools/encrypt-levels.js 生成
  differencesEncrypted: '{"ciphertext":"x9K3...==","iv":"aB7c...==","offsetSeed":"2847193847","version":1}',
  totalDifferences: 3,
};
```

---

> **版本记录**
> - v0.1 (2026-05-18)：初稿，双层加密方案、密钥管理、接口设计、反作弊策略。
> - v0.2 (2026-05-18)：对齐 ENGINEERING_SPEC.md —— 文件路径修正为 src/core/validator.js 与 crypto.js；核心函数改为 validateClick；支持 circle/polygon 两种形状；differencesEncrypted 合并为单一字段；diffId 从 1 开始；新增解密时机对比分析；新增几何算法说明。
> - v0.3 (2026-05-18)：安全方案落地 — crypto.js 实现真实 Web Crypto API 解密（AES-128-CBC + PBKDF2 密钥派生）；validator.js 采用 loadLevelData 异步预加载缓存策略；新增 tools/encrypt-levels.js 加密工具；新增 §9 加密工具使用说明；兼容 levels_answers_plain.json v2 格式。
