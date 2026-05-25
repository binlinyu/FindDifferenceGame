# 找不同小游戏 —— 项目工程规范 v0.2

> 最后更新：2026-05-18
> 阶段一产物，约束所有协作角色。

---

## 一、目录结构

```
FindDifferenceGame/
├── game.js                          # 微信小游戏入口（不动）
├── game.json                        # 微信小游戏配置（不动）
├── project.config.json              # 微信开发者工具配置（不动）
├── .eslintrc.js                     # ESLint 配置（不动）
│
├── src/                             # ★ 所有业务代码
│   ├── main.js                      # 游戏主入口：Canvas 初始化 + 场景切换 + 帧循环
│   │
│   ├── core/                        # 核心逻辑层（纯函数，不依赖 UI）
│   │   ├── validator.js             # 本地校验模块 ★
│   │   ├── crypto.js                # 加密/解密接口（预留，当前为桩）★
│   │   └── levelManager.js          # 关卡注册与查询
│   │
│   ├── data/                        # 静态数据层
│   │   └── levels/                  # ★ 关卡数据文件目录
│   │       ├── level-001.js
│   │       ├── level-002.js
│   │       └── ...
│   │
│   ├── scenes/                      # 场景层（每个场景一个文件）
│   │   ├── homeScene.js             # 首页场景
│   │   ├── gameScene.js             # 游戏主场景 ★
│   │   └── resultScene.js           # 结算场景
│   │
│   ├── components/                  # 可复用 UI 组件
│   │   ├── timer.js                 # 倒计时组件
│   │   ├── hintButton.js            # 提示按钮
│   │   ├── diffCounter.js           # 剩余差异计数器
│   │   └── zoomCanvas.js            # 缩放/平移画布
│   │
│   ├── utils/                       # 通用工具
│   │   ├── eventBus.js              # 事件总线
│   │   └── imageLoader.js           # 图片预加载
│   │
│   └── config/
│       └── constants.js             # 游戏常量
│
├── assets/                          # 静态资源
│   ├── audio/
│   └── images/
│       └── levels/                  # 关卡用图（按关卡 ID 分子目录）
│
└── docs/
    └── ENGINEERING_SPEC.md          # 本文件
```

---

## 二、关卡数据文件规范

### 位置

`src/data/levels/`

### 命名

`level-NNN.js`，NNN 为零填充三位数。

示例：`level-001.js`、`level-012.js`、`level-103.js`。

### 导出格式

每个关卡文件必须 **default export** 一个 plain object，结构如下：

```js
// src/data/levels/level-001.js
export default {
  // ---- 明文元数据 ----
  id: 'level-001',           // 必须与文件名一致
  name: '春日花园',           // 关卡显示名称
  difficulty: 1,              // 1=easy, 2=medium, 3=hard
  timeLimit: 90,              // 限时（秒）
  hintCount: 3,               // 可用提示次数

  // 图片资源路径（相对于项目根目录）
  images: {
    original: 'assets/images/levels/level-001/original.jpg',
    altered:  'assets/images/levels/level-001/altered.jpg',
  },

  // ---- 密文差异数据 ----
  // ★ 严禁明文存储坐标。此字段由 crypto.encrypt() 生成。
  differencesEncrypted: '<ENCRYPTED_STRING>',

  // 差异总数（明文，供 UI 展示）
  totalDifferences: 5,
};
```

### 安全约束

1. **除 `totalDifferences` 外，任何能反推出差异位置的数据都不得以明文或 base64 出现在此文件中。**
2. 差异坐标明文结构（DifferenceRegion）只在运行时经 `crypto.decrypt()` 解密后存在于内存中。
3. 关卡文件只被 `levelManager.js` 加载，不得被其他模块直接引用。

---

## 三、本地校验模块规范

### 位置

`src/core/validator.js`

### 导出函数

#### `validateClick(clickX, clickY, levelData, foundSet)`

校验玩家点击是否命中某个差异区域。内部自动调用 `crypto.decrypt()`。

| 参数 | 类型 | 说明 |
|------|------|------|
| `clickX` | `number` | 玩家点击的 x 坐标（图片逻辑坐标系） |
| `clickY` | `number` | 玩家点击的 y 坐标（图片逻辑坐标系） |
| `levelData` | `object` | 关卡数据对象（level-xxx.js 的 export） |
| `foundSet` | `Set<number>` | 已找到的差异 ID 集合 |

返回 `{ hit: boolean, diffId?: number }`。

#### `findHit(clickX, clickY, diffs, foundSet)`

对已解密的差异数组做命中测试，避免重复解密。

| 参数 | 类型 | 说明 |
|------|------|------|
| `clickX` | `number` | 玩家点击的 x 坐标 |
| `clickY` | `number` | 玩家点击的 y 坐标 |
| `diffs` | `DifferenceRegion[]` | 已解密的差异区域数组 |
| `foundSet` | `Set<number>` | 已找到的差异 ID 集合 |

返回 `{ hit: boolean, diffId?: number }`。

#### `getDifferences(levelData)`

解密并返回关卡的全部差异明文数组。

返回 `DifferenceRegion[]`。

#### `getRemainingCount(foundSet, totalCount)`

返回尚未找到的差异数量。

#### `isAllFound(foundSet, totalCount)`

判断是否已找齐全部差异。

---

## 四、加密 / 解密接口规范（预留）

### 位置

`src/core/crypto.js`

### 导出函数

#### `encrypt(data, key)`

对差异明文数组加密，生成可存入关卡文件的密文字符串。

| 参数 | 类型 | 说明 |
|------|------|------|
| `data` | `DifferenceRegion[]` | 差异区域明文数组 |
| `key` | `string` | 加密密钥（预留） |

返回 `string`（密文）。

**当前阶段（阶段一）：** 桩实现，仅做 `JSON.stringify(data)`。**严禁在生产环境使用。**

#### `decrypt(encryptedData, key)`

对密文字符串解密，还原为差异区域明文数组。

| 参数 | 类型 | 说明 |
|------|------|------|
| `encryptedData` | `string` | 密文字符串 |
| `key` | `string` | 解密密钥（预留） |

返回 `DifferenceRegion[]`。

**当前阶段（阶段一）：** 桩实现，仅做 `JSON.parse(encryptedData)`。

---

## 五、数据结构

### DifferenceRegion（差异区域明文）

共两种类型，`id` 从 1 开始自增，对应 `foundSet` 中的差异 ID：

```js
// 类型 A：圆形命中区
{ id: 1, type: 'circle', center: { x: 120, y: 340 }, radius: 30 }

// 类型 B：多边形命中区（用于不规则差异）
{ id: 2, type: 'polygon', vertices: [{x:100,y:200}, {x:130,y:200}, {x:115,y:240}] }
```

所有坐标均为图片逻辑坐标（即关卡原图的像素坐标），而非屏幕坐标。

---

## 六、场景通信规范

### 场景切换

场景通过 `GameGlobal.main.switchTo(sceneName, params)` 触发：

```js
// 进入游戏
GameGlobal.main.switchTo('game', { levelId: 'level-001' });

// 进入结算
GameGlobal.main.switchTo('result', {
  levelId: 'level-001',
  won: true,
  found: 5,
  total: 5,
  timeUsed: 42,
  timeLimit: 90,
});

// 返回首页
GameGlobal.main.switchTo('home');
```

### 场景接口

每个场景类必须实现以下生命周期方法：

```js
class SomeScene {
  init()      // 场景初始化（注册事件、加载数据）
  update()    // 每帧更新逻辑
  render(ctx) // 每帧渲染（ctx 为 Canvas 2D 上下文）
  destroy()   // 场景销毁（移除事件监听、清理定时器）
}
```

---

## 七、命名与风格约定

| 项目 | 约定 | 示例 |
|------|------|------|
| 文件名 | kebab-case | `gameScene.js`、`level-001.js` |
| 类名 | PascalCase | `GameScene`、`DiffCounter` |
| 函数/变量 | camelCase | `validateClick`、`timeLeft` |
| 常量 | UPPER_SNAKE_CASE | `SCREEN_WIDTH`、`HIT_ANIM_DURATION` |
| 模块导出 | **仅 named export**，禁止 default export 用于逻辑模块 | `export function foo()` |
| 数据导出 | 关卡文件是唯一例外——default export 数据对象 | `export default { ... }` |
| JSDoc | 所有 public 函数必须有完整 JSDoc | `@param @returns` |
| 依赖方向 | `core/` 不引用 `scenes/` 或 `components/`；`data/levels/` 不引用任何业务模块 | — |

---

## 八、给各角色的指引

### 关卡设计师（按 §二 写关卡文件）

1. 在 `src/data/levels/` 下新建 `level-NNN.js`。
2. 填写明文元数据（id, name, difficulty, timeLimit, hintCount, totalDifferences）。
3. 准备两张图片放入 `assets/images/levels/level-NNN/`。
4. **使用 `crypto.encrypt(differencesArray, key)` 生成 `differencesEncrypted` 字段。**
5. 将生成的密文字符串填入文件。
6. 在 `src/main.js` 中注册新关卡。

### 安全工程师（按 §四 实现加解密）

1. 修改 `src/core/crypto.js` 中的 `encrypt()` 和 `decrypt()` 函数。
2. **保持函数签名不变**，确保调用方无需修改。
3. 生成真正的密钥，替换 `src/config/constants.js` 中的 `CRYPTO_KEY`。

### 前端工程师（按 §三 调用校验）

1. 通过 `findHit()` 或 `validateClick()` 判定命中。
2. 通过 `getDifferences()` 获取差异数据用于渲染标记。
3. 坐标转换由 gameScene 负责（屏幕坐标 → 图片逻辑坐标）。
