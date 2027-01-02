# 03-03 规格修订证据：D-17 通用补位

- 日期：2027-01-02
- 修订者：Lead
- 原因：未满级升级池仅剩 2 项时，D-17/03-RESEARCH:208 要求补足通用属性；原 `choices-legal` 的“三张或全满级”断言与该规则冲突。
- 修订内容：`GENERIC_FALLBACK = { id:'genericSurge', name:'应急强化', bonus:0.05 }`；仅当 `eligible.length` 为 1–2 时按固定顺序追加一张，不进入 `UPGRADE_POOL`、不写入 `levels`、不消耗额外随机数；选择时 `surgeStacks += 1`，伤害按 `(1 + 0.05 * surgeStacks)` 乘算；`eligible.length === 0` 仍返回 `[]` 并直接回 `playing`。

## 同源报告

- 进度：`.planning/phases/03-boss/03-progress-upgrade-index-after.json` — `ok:true`，10/10 组通过。
- 生存：`.planning/phases/03-boss/03-survival-upgrade-index-after.json` — `ok:true`，7/7 组通过。
- 源码 SHA-256：`165a32c6ab2c619b9a0ba2615c1990a4786e85db1064fc1feb18468303a619f5`
- 工坊构建 ID：`c5f13d4b9a27`
- 构建完整性：两份报告均为 `sourceIncluded=true`；`sourceHash` 与上述源码一致。

## 断言修订范围

`choices-legal` 仅新增/调整通用项语义：池项必须未满级且互不重复，通用项最多一张且 id 为 `genericSurge`，选择通用项只增加 `surgeStacks`、不改变 `levels`；保留无效索引、确定性、3 张/空池、pending FIFO 等检查。其他组断言未放宽。
