# 03-03 — 成长门禁实测（RED）

正式驱动：`03-03-progress-formal.cjs`。同源全量报告：`03-progress-final-results.json`，SHA-256 `c56f63660d66040a485ad51e29541d4d8d9305c23400a98fe3e87ad45c5fcfcb`。首轮原始报告 `03-progress-first-report.json`，SHA-256 `b018a18532d2760eb478c2cac3b35eebe4ebb2d0ff5072d7e578489f7cc65d4c`，含早期夹具错误，不作为产品结论。

同源全量报告对应源码 SHA-256 `44f83e91036016cd71cd3da63691fd668f9e8882d8bcc68be2d21277ba8ff32c`，官方 HTML SHA-256 `cab97ec5d66f0dad6ed350ad427bd40c1d010564c8fc2f44a6d102810306c258`，源码实际内联且测试期间两文件未变。十组 8 通过，`choices-legal` / `autoplay-clean` 未通过。报告未认证全程自然通关；阶段验证通过 `#test` 设置起始场景，但入队、渲染、切换、重开均由产品运行时处理。

- FIFO `pending=[3,2,1,0]`、抽取序号 `[1,2,3,3]`，132 XP 恰好耗尽、下一阈 84；独立同种重放顺序一致。
- 实际伤害 25→50、射击间隔 8→3 tick、换弹 96→48 tick、移动速度增益 +32 world units/s、生命首层 100→120；四层多重发射角 `[-.12,-.06,0,.06,.12]`，仅扣一发。三层穿透首弹命中四个不同敌人；三层弹射墙序 right/left/right/left，前三次反向，第四面停止，往返只对同一敌人结算一次。
- 两个显式 `__autoplay` 反例 RED（计划第 188、283 行）：playing 传 pickUpgrade 没有专门拒绝并加 1；levelup 传 `a:5` 仍入队 index0，pending 1→0，阶段回到 playing，违规计数未增。正常 title→playing→levelup→playing、rest→playing wave 2、胜/败重开换 seed/layout 通过，正常链零违例。
- 命令层与自动试玩入口分开：显式非法命令索引 −1、3、1.8、99、NaN、null、字符串 `'0'` 全保持 pending=1；缺省 `a` 命令实测被默认成 0 并消费。计划第 173 行 `InputRouter.queue` 签名本来带默认 `a=0`，缺省参数列为规格分歧，不把明确非法的自动试玩索引与默认值混为一谈。
- 仅有 `pierce`、`bounce` 仍未满时，产品给两张合法且不重复的第 3 层卡；三张 / 不重复 / 未满级三条件不可同时满足。保留 RED 并标记规格冲突，不重复卡、不塞满级项；全池满级正常清票。

## 单组复跑

在 `D:\Personal\game\.worktrees\phase3-impl` 下使用已经生成的同源官方构建：

```powershell
$env:ELECTRON_RUN_AS_NODE='1'
$exe='D:\Users\Administrator\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe'
& $exe .planning/phases/03-boss/03-03-progress-formal.cjs --group autoplay-clean --report .planning/phases/03-boss/03-progress-autoplay-rerun.json | Out-String
```

换 `--group choices-legal` 可独立重跑候选组；使用不同的 `--report` 保留历史。省略 `--group` 跑十组。JSON `ok:false` 为失败；源码或构建哈希改变时必须先由负责构建的人重新生成官方 HTML，否则没有产品结论。最后一次自动试玩单组尝试正因并行源码改变而硬拒，没有覆盖正式同源 RED 报告。
