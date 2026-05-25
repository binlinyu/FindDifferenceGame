# 找不同小游戏 —— 关卡设计与美术资源指南

---

## 一、美术资源指南

### 1.1 推荐图片尺寸

微信小游戏的主要运行环境为竖屏手机，推荐以下画布与素材尺寸：

| 用途 | 推荐尺寸 | 说明 |
|------|----------|------|
| 游戏主画布 | 750 × 1334 px | iPhone 6/7/8 标准分辨率，微信小游戏最广泛适配的基准 |
| 关卡原图 (original) | 750 × 1334 px | 与画布 1:1，无需缩放，避免模糊 |
| 差异图 (altered) | 750 × 1334 px | 与原图同尺寸，保证叠加对比时像素对齐 |
| 缩略图（关卡选择页） | 225 × 400 px | 约为原图 30%，用于关卡列表预览 |

**等比缩放规则**：若原始素材非 750×1334，应按以下策略处理：

- **优先裁切**：取素材中心区域，裁切为 9:16 竖版比例，再缩放到 750×1334。
- **次选留边**：若不便裁切，上下或左右补白边（纯色或渐变），保持原图比例居中。
- **禁止拉伸**：任何情况下不得改变原图宽高比导致画面变形。

**安全区预留**：顶部 40px、底部 60px 预留给状态栏和操作按钮区，差异区域应避免放置在此范围内。

### 1.2 风格建议

为保持游戏整体视觉一致性，建议所有关卡图片遵循以下风格方向：

**推荐风格：扁平插画 / 轻写实**

- 色彩明快、饱和度高，适合休闲游戏定位。
- 画面元素清晰可辨，避免过度复杂的纹理和噪点——差异需要在有限时间内被找到，过于繁杂的画面会降低可玩性。
- 推荐使用矢量风格或数字绘画风格，避免照片级别的写实摄影直接使用（见 1.3 关于摄影素材的处理建议）。

**一致性要求：**

- 所有 20 个关卡应出自同一画师之手，或至少使用同一套色彩板、线条粗细和阴影风格。
- 如果使用多来源素材，建议在 Photoshop/Figma 中统一调色：应用相同的 LUT、对比度曲线和锐化参数。
- 人物、动物等角色形象应风格统一（如均为圆润 Q 版，或均为扁平几何风格）。

**画面复杂度梯度：**

- 简单关卡（1-7）：主体明确，背景简洁，元素数量控制在 15-25 个可辨识对象，便于新手适应。
- 中等关卡（8-14）：增加场景细节，加入更多装饰性元素（花草、云朵、小物件），元素数 25-40 个。
- 困难关卡（15-20）：画面充实但不过载，利用色彩相近、形状相似的元素制造视觉干扰，元素数 35-50 个。

### 1.3 免费 / 无版权图库推荐

以下图库提供的素材可用于二次修改后作为关卡底图。注意：**直接从图库下载的照片不适合直接使用**，建议经过以下处理流程：

1. 选图：挑选构图简洁、主体明确的照片或插画。
2. 风格化：通过滤镜、矢量化（如 Vectorizer.io）或手工描边转为统一风格。
3. 修改生成差异图：在原图基础上用 Photoshop/Figma 增删元素、变色、移位以制造差异点。
4. 导出：统一导出为 750×1334 JPEG（质量 85%），控制单张文件在 150KB 以内。

**推荐图库：**

| 图库 | 网址 | 特点 |
|------|------|------|
| Unsplash | https://unsplash.com | 高质量摄影作品，免版权，可商用，无需署名 |
| Pixabay | https://pixabay.com | 照片 + 插画 + 矢量图，免版权，可商用 |
| Pexels | https://pexels.com | 摄影 + 视频素材，免版权，可商用 |
| Freepik | https://freepik.com | 海量矢量插画和 PSD 模板，免费需署名，付费可免署名 |
| OpenGameArt | https://opengameart.org | 专注游戏资产，2D/3D/UI 均有，需逐项确认授权 |
| unDraw | https://undraw.co | 开源 SVG 插画集，风格统一，可自由改色，适合扁平化处理 |
| ManyPixels | https://manypixels.co/gallery | 免费 SVG 插画库，每周更新，风格现代 |

**注意事项：**

- 使用前逐张确认授权协议（CC0 / MIT / 署名要求等），留存截图作为合规凭证。
- Freepik 免费版要求署名，建议使用付费版或选择免署名素材。
- 不建议使用 AI 生成图片（如 Midjourney、DALL-E）直接作为关卡素材——微信小游戏审核对 AI 生成内容的版权标注有特殊要求，存在审核风险。

---

## 二、constants.js 建议内容

`src/config/constants.js` 作为游戏全局常量配置文件，建议包含以下内容：

### 2.1 难度分级常量

```js
// 难度等级
export const DIFFICULTY = {
  EASY: 1,
  MEDIUM: 2,
  HARD: 3,
};

// 难度对应中文名
export const DIFFICULTY_LABEL = {
  [DIFFICULTY.EASY]: '简单',
  [DIFFICULTY.MEDIUM]: '中等',
  [DIFFICULTY.HARD]: '困难',
};
```

### 2.2 默认时间（秒）

每个难度等级的标准限时。关卡文件中 `timeLimit` 可覆盖此默认值。

```js
// 难度默认时间（秒）
export const DEFAULT_TIME_LIMIT = {
  [DIFFICULTY.EASY]:   120,
  [DIFFICULTY.MEDIUM]:  90,
  [DIFFICULTY.HARD]:    65,
};

// 全局时间下限（防止配置错误）
export const MIN_TIME_LIMIT = 30;
export const MAX_TIME_LIMIT = 180;
```

### 2.3 提示次数上限

```js
// 难度默认提示次数
export const DEFAULT_HINT_COUNT = {
  [DIFFICULTY.EASY]:   4,
  [DIFFICULTY.MEDIUM]: 3,
  [DIFFICULTY.HARD]:   2,
};

// 全局提示次数上限
export const MAX_HINT_COUNT = 5;

// 提示冷却时间（秒），防止连点误触
export const HINT_COOLDOWN = 2;
```

### 2.4 积分规则

```js
// 基础分：找到一个差异的基础得分
export const BASE_SCORE_PER_DIFF = 100;

// 时间奖励系数：剩余秒数 × 系数 作为额外加分
export const TIME_BONUS_MULTIPLIER = 2;

// 难度加成系数（结算时基础分 × 难度系数）
export const DIFFICULTY_SCORE_MULTIPLIER = {
  [DIFFICULTY.EASY]:   1.0,
  [DIFFICULTY.MEDIUM]: 1.5,
  [DIFFICULTY.HARD]:   2.0,
};

// 无提示通关奖励（额外加分，鼓励不用提示）
export const NO_HINT_BONUS = 200;

// 满分公式：
// totalScore = totalDifferences × BASE_SCORE_PER_DIFF
//            × DIFFICULTY_SCORE_MULTIPLIER[difficulty]
//            + Math.floor(remainingSeconds × TIME_BONUS_MULTIPLIER)
//            + (hintsUsed === 0 ? NO_HINT_BONUS : 0)
```

### 2.5 连击奖励

连续找到差异（两次命中间隔 ≤ `COMBO_WINDOW_MS`）触发连击，额外加分递增。

```js
// 连击判定窗口（毫秒）
export const COMBO_WINDOW_MS = 3000;

// 连击加分阶梯：combo 为当前连续命中次数
// combo=2 时 +20，combo=3 时 +40，combo=4 时 +60 …
export const COMBO_BONUS_TABLE = {
  2: 20,
  3: 40,
  4: 60,
  5: 80,
  6: 100,
  7: 150,
  8: 200,
};

// 连击最大额外分（超过此 combo 按此值）
export const COMBO_MAX_BONUS = 200;

// 补充分：
// 实际连击加分 = COMBO_BONUS_TABLE[combo] || COMBO_MAX_BONUS
// 连击计数在以下情况重置为 0：
//   - 玩家点击了未命中差异的空白区域
//   - 距离上一次命中超过 COMBO_WINDOW_MS
//   - 使用了提示
```

### 2.6 星星评价

```js
// 通关星级评定（按剩余时间比例）
export const STAR_RATING = {
  THREE:  { minRatio: 0.5,  label: '★★★' },  // 剩余 ≥50% 时间
  TWO:    { minRatio: 0.2,  label: '★★☆' },  // 剩余 ≥20% 时间
  ONE:    { minRatio: 0,    label: '★☆☆' },  // 通关即可
};

// 时间比率 = remainingSeconds / timeLimit
```

### 2.7 关卡解锁

```js
// 初始解锁关卡数（前 N 关无需解锁）
export const INITIAL_UNLOCKED_LEVELS = 3;

// 解锁条件：前一关至少获得 N 颗星才能解锁下一关
export const UNLOCK_MIN_STARS = 1;  // 1 星即可解锁（休闲向）
```

### 2.8 错误惩罚

```js
// 点错扣分（每次点到非差异区域）
export const WRONG_CLICK_PENALTY = 10;

// 点错冷却（毫秒），防止快速连点刷惩罚
export const WRONG_CLICK_COOLDOWN_MS = 500;
```

### 2.9 结算回调事件名

用于 EventBus 通信：

```js
export const GAME_EVENTS = {
  DIFF_FOUND:       'game:diffFound',       // 找到差异，payload: { diffId, combo }
  DIFF_MISS:        'game:diffMiss',        // 点错
  TIME_TICK:        'game:timeTick',        // 每秒触发
  TIME_UP:          'game:timeUp',          // 时间耗尽
  ALL_FOUND:        'game:allFound',        // 全部找到
  HINT_USED:        'game:hintUsed',        // 使用提示
  SCORE_UPDATED:    'game:scoreUpdated',    // 分数变化
  COMBO_START:      'game:comboStart',      // 连击开始
  COMBO_END:        'game:comboEnd',        // 连击结束
  LEVEL_COMPLETE:   'game:levelComplete',   // 关卡结算
};
```

### 2.10 完整示例骨架

整合以上所有常量，`constants.js` 文件结构如下：

```js
// src/config/constants.js
// 游戏全局常量配置

// ---- 难度 ----
export const DIFFICULTY = { EASY: 1, MEDIUM: 2, HARD: 3 };
export const DIFFICULTY_LABEL = { 1: '简单', 2: '中等', 3: '困难' };

// ---- 时间 ----
export const DEFAULT_TIME_LIMIT  = { 1: 120, 2: 90, 3: 65 };
export const MIN_TIME_LIMIT      = 30;
export const MAX_TIME_LIMIT      = 180;

// ---- 提示 ----
export const DEFAULT_HINT_COUNT  = { 1: 4, 2: 3, 3: 2 };
export const MAX_HINT_COUNT      = 5;
export const HINT_COOLDOWN       = 2;

// ---- 积分 ----
export const BASE_SCORE_PER_DIFF         = 100;
export const TIME_BONUS_MULTIPLIER       = 2;
export const DIFFICULTY_SCORE_MULTIPLIER = { 1: 1.0, 2: 1.5, 3: 2.0 };
export const NO_HINT_BONUS               = 200;

// ---- 连击 ----
export const COMBO_WINDOW_MS   = 3000;
export const COMBO_BONUS_TABLE = { 2: 20, 3: 40, 4: 60, 5: 80, 6: 100, 7: 150, 8: 200 };
export const COMBO_MAX_BONUS   = 200;

// ---- 星级 ----
export const STAR_RATING = {
  THREE: { minRatio: 0.5, label: '★★★' },
  TWO:   { minRatio: 0.2, label: '★★☆' },
  ONE:   { minRatio: 0,   label: '★☆☆' },
};

// ---- 解锁 ----
export const INITIAL_UNLOCKED_LEVELS = 3;
export const UNLOCK_MIN_STARS        = 1;

// ---- 惩罚 ----
export const WRONG_CLICK_PENALTY       = 10;
export const WRONG_CLICK_COOLDOWN_MS   = 500;

// ---- 事件 ----
export const GAME_EVENTS = {
  DIFF_FOUND:      'game:diffFound',
  DIFF_MISS:       'game:diffMiss',
  TIME_TICK:       'game:timeTick',
  TIME_UP:         'game:timeUp',
  ALL_FOUND:       'game:allFound',
  HINT_USED:       'game:hintUsed',
  SCORE_UPDATED:   'game:scoreUpdated',
  COMBO_START:     'game:comboStart',
  COMBO_END:       'game:comboEnd',
  LEVEL_COMPLETE:  'game:levelComplete',
};
```

---

## 三、关卡总览表

| 关卡 ID | 名称 | 难度 | 限时(s) | 提示数 | 差异数 |
|---------|------|------|---------|--------|--------|
| level-001 | 春日花园 | 简单 | 120 | 4 | 3 |
| level-002 | 夏日海滩 | 简单 | 120 | 4 | 3 |
| level-003 | 秋叶小径 | 简单 | 110 | 4 | 4 |
| level-004 | 冬日雪景 | 简单 | 110 | 3 | 4 |
| level-005 | 星空夜晚 | 简单 | 120 | 4 | 3 |
| level-006 | 森林小屋 | 简单 | 110 | 4 | 4 |
| level-007 | 城市公园 | 简单 | 110 | 3 | 4 |
| level-008 | 热闹集市 | 中等 | 90 | 3 | 5 |
| level-009 | 古镇老街 | 中等 | 90 | 3 | 5 |
| level-010 | 海底世界 | 中等 | 85 | 3 | 6 |
| level-011 | 动物乐园 | 中等 | 90 | 2 | 5 |
| level-012 | 节日烟花 | 中等 | 85 | 3 | 6 |
| level-013 | 校园时光 | 中等 | 90 | 2 | 5 |
| level-014 | 田园风光 | 中等 | 80 | 3 | 6 |
| level-015 | 繁华都市 | 困难 | 70 | 2 | 7 |
| level-016 | 神秘城堡 | 困难 | 65 | 2 | 8 |
| level-017 | 机械工厂 | 困难 | 70 | 2 | 7 |
| level-018 | 迷宫花园 | 困难 | 60 | 1 | 8 |
| level-019 | 太空探险 | 困难 | 65 | 2 | 7 |
| level-020 | 远古遗迹 | 困难 | 60 | 1 | 8 |

---

---

## 四、图片来源推荐

以下是为各关卡主题筛选的免费可商用图片/插画链接。所有图片来源均可免费使用（Unsplash License / Pixabay Content License），适合作为底图进行二次修改后使用。

### 简单关卡（001-007）

**level-001 春日花园**
- [Unsplash: Cherry Blossoms on Green Grass](https://unsplash.com/photos/fallen-pink-cherry-blossoms-scattered-on-green-grass-o2-f9f9ZSGM) — 粉色樱花散落草地，适合作为花园主题底图
- 备选：[Unsplash: Pink Wildflowers Blooming](https://unsplash.com/photos/pink-wildflowers-blooming-in-green-grass-under-a-cloudy-sky-KlevzgPb4T8) — 粉色野花草地

**level-002 夏日海滩**
- [Unsplash: Summer Vacation Composition (Getty Images)](https://unsplash.com/photos/summer-vacation-composition-with-pair-of-yellow-flip-flop-sandals-hat-sunglasses-sun-cream-empty-paper-sheet-and-other-stuff-on-a-beach-sand-background-studio-shot-flat-lay-copy-space-PzzDq293Xj8) — 海滩元素静物组合，物件丰富适合找不同（需二次构图处理为竖版）
- 备选：[Unsplash: Abstract Tropical Beach Scene](https://unsplash.com/illustrations/abstract-tropical-beach-scene-with-palm-tree-and-sun-Br6h_01sn1g) — 热带海滩扁平插画，自带矢量风格

**level-003 秋叶小径**
- [Unsplash: Winding Road Through Autumn Trees](https://unsplash.com/photos/a-winding-road-through-autumn-trees-with-fallen-leaves-oZIjJhiV34Q) — 秋日林间蜿蜒小路，金色落叶
- 备选：[Unsplash: Paved Road Through Autumn Forest](https://unsplash.com/photos/a-paved-road-through-a-forest-with-autumn-foliage-JtMiQjt5rSI) — 秋叶覆盖的林荫道

**level-004 冬日雪景**
- [StockCake: Snowy Winter Village](https://stockcake.com/i/snowy-winter-village_1449809_1099533) — 雪中村庄，有雪屋和传统建筑（需缩放到 750×1334）
- 备选：[Unsplash: Snowy Road with Mountain](https://unsplash.com/photos/a-snowy-road-with-a-mountain-in-the-background-Ywveq6c7EAA) — 星空下雪路，竖版构图

**level-005 星空夜晚**
- [Unsplash: Starry Night Sky (Mehdi Challouf)](https://unsplash.com/photos/starry-night-sky-over-the-starry-night-zLvhDL2lu4s) — 竖版星空摄影，适合作为夜空主题
- 备选：[Unsplash: Dark Blue Starry Sky Illustration](https://unsplash.com/illustrations/a-dark-blue-background-with-stylized-stars-and-clouds-gcsUNmTk490) — 深蓝风格化星空插画

**level-006 森林小屋**
- [Unsplash: Dirt Path Through Dense Leafy Forest](https://unsplash.com/photos/a-dirt-path-winds-through-a-dense-leafy-forest-y6JBmBigidY) — 茂密森林小径，绿意盎然（可叠加小屋元素修改）
- 建议：在 FreePik 搜索 "forest cabin illustration" 可找到更贴合的矢量插画

**level-007 城市公园**
- [Unsplash: Curved Path Through Park with Lake and City Background](https://unsplash.com/photos/curved-path-through-a-park-with-a-lake-and-city-background-1nd97mCX0D8) — 城市公园湖景，有建筑天际线
- 备选：[Unsplash: Person Sitting in City Park](https://unsplash.com/photos/person-sitting-on-a-ledge-with-grass-and-railing-i0n2AqDfrmc) — 城市公园休闲场景

### 中等关卡（008-014）

**level-008 热闹集市**
- [Pixabay: Market Digital Illustration](https://pixabay.com/zh/illustrations/sell-market-digital-7614022/) — 数字风格市场插画，3084×3079px
- 备选：[StockCake: Bustling Market Scene](https://stockcake.com/i/bustling-market-scene_1382031_1095531) — 古老市场场景，彩色摊位

**level-009 古镇老街**
- [Unsplash: Row of Old Stone Houses](https://unsplash.com/photos/row-of-old-stone-houses-on-a-street-47PDmQiCvH0) — 传统石屋老街，建筑细节丰富
- 建议：在 FreePik 搜索 "old town street vector" 可找到更适合修改的矢量插画

**level-010 海底世界**
- [Pixabay: Underwater Coral Fish Sea Reef](https://pixabay.com/zh/illustrations/underwater-coral-fish-sea-reef-8774629/) — 海底珊瑚礁插画，5376×3584px，色彩丰富
- [FreeImages: Beautiful Underwater World Vector](https://www.freeimages.com/vector/beautiful-underwater-world-5125826) — 完整海底世界矢量图，珊瑚、鱼群、水母
- 备选：[FreeImages: Bright Coral Reef with Fish](https://www.freeimages.com/vector/bright-coral-reef-with-fish-vector-5269352) — 明亮珊瑚礁矢量图

**level-011 动物乐园**
- 建议：在 FreePik 搜索 "animal park zoo illustration" 或 "safari flat illustration" 获取扁平风格动物园矢量图
- 建议：unDraw (https://undraw.co) 可搭配多种动物 SVG 插画组合

**level-012 节日烟花**
- 建议：在 FreePik 搜索 "festival fireworks night illustration" 获取烟花矢量插画
- 建议：在 Pixabay 搜索 "fireworks night city illustration" 获取城市烟花场景

**level-013 校园时光**
- 建议：在 FreePik 搜索 "school campus illustration" 或 "school playground flat design" 获取校园场景矢量图
- 建议：在 ManyPixels (https://manypixels.co/gallery) 搜索教育类插画

**level-014 田园风光**
- 建议：在 FreePik 搜索 "countryside landscape illustration" 或 "farm field windmill vector" 获取田园矢量图
- 建议：在 Pixabay 搜索 "countryside illustration" 获取田园风光

### 困难关卡（015-020）

**level-015 繁华都市**
- 建议：在 FreePik 搜索 "city skyline night illustration" 或 "bustling city street vector" 获取都市夜景矢量图
- [StockCake: Busy Urban Street](https://stockcake.com/i/busy-urban-street_1473464_1110563) — 繁忙都市夜景街道

**level-016 神秘城堡**
- [Unsplash: Medieval Castle at Sunset](https://unsplash.com/photos/medieval-castle-at-sunset-surrounded-by-green-foliage-EEut1BwBks0) — 中世纪城堡日落，绿色植被环绕
- 备选：[Unsplash: Castle on a Hill](https://unsplash.com/photos/a-very-tall-hill-with-a-castle-on-top-of-it-_e9qPYXz1gQ) — 山丘上的城堡远景

**level-017 机械工厂**
- 建议：在 FreePik 搜索 "steampunk factory illustration" 或 "mechanical workshop vector" 获取工业风矢量图
- 建议：在 OpenGameArt (https://opengameart.org) 搜索 "factory" 获取游戏用工业场景素材

**level-018 迷宫花园**
- 建议：在 FreePik 搜索 "maze garden illustration" 或 "hedge maze top view" 获取迷宫花园矢量图
- 建议：在 Pixabay 搜索 "garden maze illustration" 获取花园迷宫插图

**level-019 太空探险**
- 建议：在 FreePik 搜索 "space adventure illustration" 或 "solar system planets vector" 获取太空场景矢量图
- 备选：[ArtStation: Free Space Scene Wallpaper](https://christianvichi.artstation.com/projects/g2bNQQ) — 太空场景壁纸（使用 Pixabay 素材合成）

**level-020 远古遗迹**
- 建议：在 FreePik 搜索 "ancient ruins illustration" 或 "temple ruins vector" 获取古遗迹矢量图
- 建议：在 Pixabay 搜索 "ancient ruins illustration" 获取古迹插画

> **使用说明**：上述链接中标注"建议"的条目为指导性搜索方向，美术人员可按关键词在对应平台找到多组候选素材。所有 Unsplash 和 Pixabay 图片均可免费商用，但建议统一经过风格化处理（见 §1.3）后再投入使用。

---

## 五、差异坐标设计方案

以下为每个关卡差异点的设计思路摘要。完整坐标数据见 `levels_answers_plain.json`（位于项目根目录，非客户端可访问路径）。所有坐标基于 750×1334 画布设计，已避开顶部 40px 和底部 60px 安全区。

### 简单关卡（001-007）：3-4 处差异，物体增减 / 颜色变化为主

| 关卡 | 差异设计要点 |
|------|-------------|
| 001 春日花园 | (1) 花丛缺失花朵 (circle, 中左) (2) 蝴蝶颜色变化 (circle, 右上方) (3) 花园小径旁工具消失 (polygon, 中下方) |
| 002 夏日海滩 | (1) 沙滩贝壳消失 (circle, 左下方) (2) 遮阳伞条纹颜色变化 (circle, 右侧) (3) 沙堡塔尖消失 (polygon, 中下方) |
| 003 秋叶小径 | (1) 树枝红叶消失 (circle, 上方) (2) 树干纹理变化 (circle, 右侧) (3) 长椅木板缺失 (polygon, 左下) (4) 多余蘑菇 (circle, 右下) |
| 004 冬日雪景 | (1) 雪人鼻子消失 (circle, 中左) (2) 屋顶积雪形状变化 (polygon, 右上方) (3) 天空多余飞鸟 (circle, 右上) (4) 窗户灯光消失 (circle, 中上方) |
| 005 星空夜晚 | (1) 多余亮星 (circle, 左上) (2) 星座连线缺失一段 (circle, 右侧) (3) 月亮形状细微变化 (polygon, 右上方) |
| 006 森林小屋 | (1) 烟囱炊烟消失 (circle, 中上方) (2) 窗帘颜色变化 (circle, 中左) (3) 树杈多余枝条 (polygon, 右上方) (4) 门前花盆消失 (circle, 左下方) |
| 007 城市公园 | (1) 鸽子消失 (circle, 中上方) (2) 长椅颜色变化 (circle, 左下方) (3) 喷泉水流消失 (polygon, 中下方) (4) 多余自行车 (circle, 右下) |

### 中等关卡（008-014）：5-6 处差异，加入更多元素变化和隐蔽位置

| 关卡 | 差异设计要点 |
|------|-------------|
| 008 热闹集市 | (1) 摊位水果消失 (circle) (2) 遮阳篷颜色变化 (circle) (3) 多余灯笼 (polygon) (4) 招牌文字缺失 (circle) (5) 篮子颜色变化 (circle) |
| 009 古镇老街 | (1) 屋顶瓦片缺失 (circle) (2) 木门颜色变化 (circle) (3) 窗台多余花盆 (polygon) (4) 百叶窗缺失 (circle) (5) 路灯样式变化 (circle) |
| 010 海底世界 | (1) 小丑鱼消失 (circle) (2) 珊瑚颜色变化 (circle) (3) 多余海星 (polygon) (4) 海草缺失 (circle) (5) 贝壳花纹变化 (circle) (6) 多余气泡串 (polygon) |
| 011 动物乐园 | (1) 猴子尾巴消失 (circle) (2) 鹦鹉羽毛颜色变化 (circle) (3) 多余蝴蝶 (polygon) (4) 象牙消失 (circle) (5) 长颈鹿斑点位置变化 (circle) |
| 012 节日烟花 | (1) 烟花消失 (circle) (2) 烟花颜色变化 (circle) (3) 多余火花轨迹 (polygon) (4) 天灯消失 (circle) (5) 观众衣服颜色变化 (circle) (6) 楼房多余窗户灯光 (polygon) |
| 013 校园时光 | (1) 篮球消失 (circle) (2) 钟楼指针时间变化 (circle) (3) 多余书包 (polygon) (4) 树冠叶子缺失 (circle) (5) 旗帜颜色变化 (circle) |
| 014 田园风光 | (1) 奶牛消失 (circle) (2) 风车叶片角度变化 (circle) (3) 多余草垛 (polygon) (4) 栅栏木桩缺失 (circle) (5) 野花颜色变化 (circle) (6) 云形状变化 (polygon) |

### 困难关卡（015-020）：7-8 处差异，隐蔽性更高，部分差异半径缩小

| 关卡 | 差异设计要点 |
|------|-------------|
| 015 繁华都市 | (1) 大楼窗户灯光消失 (circle, 小半径) (2) 广告牌颜色变化 (circle) (3) 多余车辆 (polygon) (4) 路牌缺失 (circle) (5) 红绿灯颜色变化 (circle, 小半径) (6) 多余行人 (polygon) (7) 楼顶卫星天线消失 (circle) |
| 016 神秘城堡 | (1) 塔顶旗帜消失 (circle) (2) 拱窗形状变化 (circle) (3) 多余石像鬼 (polygon) (4) 吊桥铁链缺失 (circle) (5) 彩绘玻璃图案变化 (circle) (6) 城墙多余藤蔓 (polygon) (7) 壁灯火焰消失 (circle, 小半径) (8) 风向标方向变化 (circle, 小半径) |
| 017 机械工厂 | (1) 齿轮缺失齿 (circle) (2) 管道颜色变化 (circle) (3) 多余蒸汽 (polygon) (4) 螺丝消失 (circle, 小半径) (5) 仪表盘读数变化 (circle) (6) 多余扳手 (polygon) (7) 传送带零件消失 (circle) |
| 018 迷宫花园 | (1) 树篱缺失段 (circle) (2) 雕像手臂姿势变化 (circle, 大半径) (3) 多余石凳 (polygon) (4) 玫瑰花丛缺失 (circle) (5) 石子路面颜色变化 (circle) (6) 园艺造型变化 (polygon) (7) 日晷影子变化 (circle) (8) 拱门藤蔓面积变化 (circle) |
| 019 太空探险 | (1) 行星光环消失 (circle, 大半径) (2) 恒星光色变化 (circle, 小半径) (3) 多余小行星 (polygon) (4) 飞船舷窗灯光消失 (circle) (5) 星云旋涡方向变化 (circle, 大半径) (6) 多余人造卫星 (polygon) (7) 月球环形坑消失 (circle) |
| 020 远古遗迹 | (1) 石柱缺失节段 (circle) (2) 象形文字图案变化 (circle) (3) 多余藤蔓 (polygon) (4) 石像头部消失 (circle) (5) 石块颜色变化 (circle) (6) 多余文物 (polygon) (7) 火把支架消失 (circle, 小半径) (8) 马赛克地板图案变化 (circle) |

### 坐标设计原则

1. **空间分布**：每关差异点均匀分布于画布四象限，避免过度集中。
2. **圆形与多边形混用**：约 70% 为圆形命中区（适合点状差异如物体消失/变色），30% 为多边形命中区（适合线状/面状差异如建筑构件、藤蔓）。
3. **半径梯度**：简单关 25-40px、中等关 22-38px、困难关 18-40px。困难关中故意混入小半径（18-22px）差异以增加难度。
4. **安全区避让**：所有差异中心点 y 坐标在 100-1100 范围内，顶点均在有效区域内。
5. **主题关联**：每处差异与关卡名称、场景内容强关联，方便美术师定位修改目标区域。

---

*文档版本：v0.2.0，最后更新 2026-05-18*
