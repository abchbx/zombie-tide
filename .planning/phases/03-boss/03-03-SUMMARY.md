# 03-03 · 成长、升级与弹道验证

## 实现

- 经验按当前等级阈值扣除并保留余量；待选升级按顺序消费，选择期间暂停玩法时钟；同 seed 的升级选项可复现。基础强化和多重射击接入实际战斗流程，重开清空升级与战斗状态。
- 穿透按单发扣预算：一级能命中两个不同敌人，每个敌人仅扣血一次。继续扫掠时扣除已走过的距离，不重复计入射程。
- 反弹使用实际墙面法线计算反射方向。斜向入射验证了切向分量不变，最后一次获准反弹之后仍能飞行，下一次碰墙时预算见底才停止。

## 证据与限制

| 检查 | 结果 |
| --- | --- |
| 独立集成修前 | 8/10；穿透与反弹为 RED，见 `03-03-integration-red-raw.json` |
| 独立集成修后 | 10/10；见 `03-03-integration-after-raw.json`。穿透检查只跟踪单发，反弹使用斜向入射 |
| 原验收脚本不改动重跑 | 4/10；见 `03-03-production-after-raw.json`。失败：levelup-freeze、pending-fifo、basic-stats-real、pierce-no-repeat、bounce-no-repeat、autoplay-clean |
| 工坊 Chrome 横屏冒烟 | 5 秒，title → playing，最低 33 FPS、平均 50 FPS，零脚本错误；不代表八波通关或触屏验收 |

原脚本与独立集成脚本不可互换：原脚本的 XP 断言未扣等级阈值；另有首次墙碰撞、选取强化和 autoplay 状态的夹具差异。原脚本未绿，正式验收保持未完成。

修后源码 SHA-256：`5cdc2e126769b62152ea13bea9292f3210e5047ca3cbce5d4fc1654dbf2460d8`。工坊构建 `26d33f29ca3e`，报告 `sourceIncluded=true`。未提交。
