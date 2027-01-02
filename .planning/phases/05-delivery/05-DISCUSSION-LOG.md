# Phase 5 Discussion Log

**Date:** 2027-01-01  
**Mode:** autonomous (askPolicy=never; decisions derived from PROJECT/ROADMAP/REQUIREMENTS and locked delivery facts)

## Gray Areas Considered

1. **长流程完整通关如何突破单次 playtest 60s 上限** → 采用 ≤60s 连续分段 + 状态快照对齐，拼接为完整通关记录；禁止 60s smoke 冒充（D-05–D-08）。
2. **双端如何定义“同一套流程”** → 桌面 web 与 wechat/taptap touch 横屏各跑完整八波+Boss+暂停+结算+重开，不只是首屏 smoke（D-09–D-11）。
3. **离线交付验收对象** → 针对 `export/` 最终文件做 `file://` 断网完整通关，并核对与 `buildCurrent` 同源（D-13–D-16）。
4. **验收发现的缺陷如何处理** → 不在 Phase 5 改游戏源码，登记阻断项并回所属阶段修复后重跑（D-19）。
5. **真机检查与自动化证据关系** → 自动化 playtest 为主证据，真机手工检查为发布前必要补充，不互相替代（D-12）。

## Assumptions Recorded

- Phase 3/4 在执行期已落地并集成到被测 worktree；基线源码 SHA-256 仅作设计时参考，执行时重算（D-02）。
- 插件版本维持 0.1.0-rc.11；若变动先复核入参与 clean 公式（D-04）。
- 60 FPS 为优化目标，硬底线为 `fps.min >= 30`（D-10）。

## Deferred

- 更多真机型号与浏览器矩阵（发布后补充，不阻塞本阶段）。
