# 废城尸潮（Zombie Tide）

《废城尸潮》是一款独立开发的 2D 俯视自动射击生存游戏。玩家将在大型废弃城市中利用随机分布的掩体拉扯尸潮，通过升级强化火力，目标是完成 8 波敌人并击败最终 Boss。

## 当前状态

项目当前处于 **Phase 1：可探索的随机城市内核 — 验收修复阶段**。现有版本是城市探索切片，包含固定街道骨架、随机障碍、出生点与连通性验证、桌面/触控移动、滚动镜头、统一碰撞几何、暂停和新图重开；正式射击、敌潮、成长、Boss 与结算属于后续阶段。

Phase 1 的 WR-01 触控指针所有权与 WR-02 出生朝向问题已修复并复审关闭。当前验收仍保留 G-12（官方 TapTap FPS 门未闭合）与 G-13（独立性能测试出现帧时间抖动）两项自动阻断，不能把本快照视为完整游戏或全阶段验收通过版本。详细结论见 `.planning/phases/01-random-city-core/01-VERIFICATION.md`。

## 直接运行

主 HTML：

```text
feicheng-shichao/dist/index.html
```

使用现代桌面或手机浏览器直接打开该文件即可运行当前城市探索切片，无需静态服务器、后端、账号或外部资源请求。

同时保留两份同构建的 Phase 1 导出：

```text
feicheng-shichao/export/phase1-city-core.html
feicheng-shichao/export/phase1-skeleton.html
```

桌面使用 WASD / 方向键移动，Enter / Space / 点击开始，P 暂停/继续，R 重开；触屏设备使用左侧虚拟摇杆，并建议横屏。

## 源码结构

```text
feicheng-shichao/
├── game.js                 # 纯 JavaScript ES2020+ 单文件游戏源码
├── game.json               # 游戏工坊 manifest 与规则参数
├── assets/                 # 本地 SVG slot 素材
├── dist/index.html         # 游戏工坊构建的主 HTML
└── export/                 # 游戏工坊导出的独立 HTML

.planning/
├── PROJECT.md              # 项目目标、范围与约束
├── REQUIREMENTS.md         # v1 需求及追踪关系
├── ROADMAP.md              # 五阶段路线图
├── STATE.md                # 当前执行状态
├── research/SUMMARY.md     # 项目研究摘要
└── phases/01-random-city-core/
    ├── *-PLAN.md           # Phase 1 计划
    ├── *-SUMMARY.md        # 计划执行摘要
    ├── 01-REVIEW*.md       # 审查、处置与修复记录
    ├── 01-VERIFICATION*.md # 验收结论与证据边界
    └── *.cjs               # 实际浏览器/一致性/探针脚本
```

游戏运行时不依赖第三方游戏引擎、npm 运行时包、TypeScript、模块打包器或远程资源。视觉以 Canvas 2D 程序绘制为主，SVG 仅作为工坊 slot 素材。

## 后续构建

后续源码变更继续通过 **DSH 游戏工坊 `@zseven-w/dsh-game-studio@0.1.0-rc.11`** 完成构建、桌面与触控横屏 playtest、必要的人工验收和最终导出：

1. 对 `feicheng-shichao/game.js` 执行 `node --check`。
2. 用 `game_studio_build` 重新生成 `feicheng-shichao/dist/index.html`，不手工拼接正式 HTML。
3. 用 `game_studio_playtest` 分别验证 Web、WeChat 与 TapTap 横屏参数，并复核真实 FPS、错误与外部请求。
4. 验收后用 `game_studio_export` 生成新的独立 HTML；单次短时 clean 结果不替代完整 8 波或完整阶段验收。

## 仓库范围

本仓库只同步当前“废城尸潮”项目及关键规划、验证文档和实际测试脚本。旧实验目录 `zombie-dungeon/`、`zombie-siege/`，以及 `.studio/` 运行状态、浏览器 profile、依赖、图片/二进制、日志、密钥和批量运行产物不纳入版本库。
