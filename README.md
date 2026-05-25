# 找不同 · 抖音小游戏

眼力挑战休闲游戏，在两张相似图片中找出所有差异。

## 目录结构

```
src/
├── main.js                    # 游戏入口：Canvas 初始化 + 场景切换 + 帧循环
├── core/                      # 核心逻辑层
│   ├── crypto.js              # AES-128-CBC 加密/解密
│   ├── levelManager.js        # 关卡注册与查询
│   ├── platformAPI.js         # 抖音平台 API 封装（广告/存储/震动）
│   └── validator.js           # 本地命中校验
├── scenes/                    # 场景层
│   ├── homeScene.js           # 首页关卡选择
│   ├── gameScene.js           # 游戏主场景
│   └── resultScene.js         # 结算场景
├── data/levels/               # 关卡数据（差异坐标已加密）
├── components/                # 可复用 UI 组件
├── config/                    # 全局配置与主题
└── utils/                     # 工具函数
assets/
├── audio/
└── images/levels/             # 关卡图片资源
docs/                          # 设计文档
tools/                         # 构建与维护脚本
```

## 开发

1. 使用抖音开发者工具打开项目
2. 将 `src/data/levels/` 中的关卡图片放入 `assets/images/levels/`
3. 加密关卡差异数据：`node tools/encrypt-levels.js`

## 文档

- [工程规范](docs/ENGINEERING_SPEC.md)
- [安全设计](docs/SECURITY_DESIGN.md)
- [关卡设计指南](docs/LEVEL_DESIGN.md)
