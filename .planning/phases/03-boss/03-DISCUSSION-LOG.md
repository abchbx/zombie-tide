# Phase 3 Discussion Log

**Date:** 2027-01-01
**Mode:** discuss (askPolicy=never，自决并记录)

## Areas Discussed (auto decisions)

- [auto] [Enemy roster] — Q: 四类僵尸的行为与弹丸规则如何落地？ → Selected: 见 CONTEXT D-01..D-06（walker/runner/heavy/spitter 以 kind 区分；spitter 弹丸复用 projectiles 管线并受障碍阻挡）。
- [auto] [Boss] — Q: 最终 Boss 的生成时机、三能力、预警与召唤上限？ → Selected: 见 D-07..D-11（第 8 波 Boss；charge/slam/summon 状态机，预警窗口；召唤上限且遵守碰撞/波次）。
- [auto] [Waves] — Q: 八波节奏、5 秒休整与胜负唯一结算？ → Selected: 见 D-12..D-15（WAVE_TABLE、rest 5s=300 ticks、victory/defeat 单次迁移）。
- [auto] [Progression] — Q: 经验/连升/三选一冻结与四类升级上限与去重伤害？ → Selected: 见 D-16..D-22（pendingLevelUps FIFO、levelup 冻结、基础属性/多重/穿透/弹射上限、same-projectile hitIds 去重）。
- [auto] [Survival & restart] — Q: 医疗包、过波回血、死亡结算与一键新图重开？ → Selected: 见 D-23..D-27（pickup 回血、清波回血、结算数据、newRun 全量重置与 CLEAR）。
- [auto] [Engineering] — Q: 如何在不改冻结常量/不破坏确定性的前提下集成？ → Selected: 见 D-28..D-33（runtime stats、权威 RNG、combatHash 扩展、#test __phase3Test）。

## Notes

- 无人工提问（askPolicy=never）；所有决定已写入 03-CONTEXT.md 的 decisions 章节。
- Phase 2 尚未完成的 02-03 收尾接口（`__phase2Test.runAll` 聚合、官方构建/playtest/export）在计划中显式标注「待 02-03 收尾复核」。
