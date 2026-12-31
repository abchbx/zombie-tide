# Pitfalls Research

**Domain:** 《废城尸潮》随机城市、碰撞/弹道、自动战斗、寻路、双端交互与游戏工坊验收  
**Researched:** 2026-12-30，基于当前 PROJECT.md、GSD 模板与本机 `@zseven-w/dsh-game-studio@0.1.0-rc.11` 实际源码  
**Confidence:** MEDIUM——浏览器/工坊契约和算法风险为高置信；数值平衡、性能预算仍需目标设备与真实完整对局校准。

## Critical Pitfalls

> 下列阶段是路线图建议名称，不预设旧项目实现：**P1 可测试世界内核**、**P2 战斗与移动垂直切片**、**P3 八波成长与 Boss**、**P4 双端镜头/输入/音画**、**P5 性能与真实验收/导出**。标成“首版风险门”的数值是建议验收线，不是对现有玩法的既成描述。

### Pitfall 1: 随机摆障碍“看起来是城市”，但出生点被封、道路断路或只有唯一走廊

**What goes wrong:** 障碍与玩家/敌人出生体重叠；出生点位于孤岛；大型僵尸能走的小道重型/Boss 不能走；玩家被随机墙逼入只有单出口的死角；重开时无限重roll地图。

**Why it happens:** 先随机摆矩形再玩游戏，没有从道路骨架生成候选；只在原始网格做连通，未按角色半径膨胀障碍；用一次 BFS 代替“可绕行”；出生安全与刷怪留到最后补；每处直接 `Math.random()`，失败后无法复现。

**How to avoid:**
1. 先铺固定街道/路口可行走骨架，再在非关键道路块放建筑/车辆；使用可注入 seed 的 PRNG，地图、刷怪、掉落分别派生子 seed，记录 `mapSeed/generatorVersion/attempt`。
2. 从同一份障碍几何生成渲染、运动碰撞、LoS 和导航；导航按角色半径做障碍膨胀，普通/重型/Boss 至少两套 clearance。
3. 对玩家出生区到各象限道路抽样点做连通检查；“多条路线”用节点拆分 + 点容量最大流验证至少 2 条除端点外不相交路径，不能只验证一条最短路。
4. 出生安全同时检查：圆与膨胀后障碍不相交、至少两个可行走出口、初始敌人不在 `max(3秒×最快敌人速度, 0.75×世界坐标视口短边)` 内。后续刷怪还须在视口外且与玩家同属可达分量。
5. 候选生成最多 50 次；失败切换一张已知安全的确定性布局并计数，绝不 `while(true)`。

**Warning signs:** 同 seed 两次布局不同；玩家开局不能向四个方向离开；重型/Boss 停在窄口；玩家常被迫沿唯一通道倒退；控制台没有失败 seed；极端 seed 加载时间突然变长。

**Detection / acceptance gate:** 纯逻辑批量跑 10,000 个固定 seed：零重叠出生、零孤岛、零不可达刷怪点、所有抽样目的地满足双点 disjoint 路线；普通与重型导航分别验证。保存每个失败 seed 为永久回归夹具；fallback 必须可玩且上报次数，fallback 率超过 1% 时返回修生成器而不是放宽断言。

**Phase to address:** P1 完成算法与批测；P3 用 Boss/高密度刷怪复验；P5 在导出构建中用固定 seed 抽查。

### Pitfall 2: 移动、视线、双方子弹各用一套碰撞，出现“看得见却打不到”或穿墙

**What goes wrong:** 玩家被一面隐形墙挡住；僵尸能穿同一障碍；自动瞄准判定无遮挡但子弹在枪口即撞墙；喷吐弹穿墙而玩家弹被挡；高速子弹跨过薄墙；Boss 冲撞瞬移穿过障碍。

**Why it happens:** 渲染矩形、移动 AABB、LoS 射线、子弹命中分别硬编码；只检查子弹下一帧圆心；枪口贴墙；为穿透/弹射重复处理同一目标；不同阵营复制逻辑后逐渐漂移。

**How to avoid:**
- 建立唯一 `world.obstacles` 与几何层：`sweepCircle` 管移动/冲撞，`segmentCast` 管 LoS 与弹丸，`raycastAll` 按命中参数 `t` 排序；统一一个 `GEOMETRY_EPS`。
- 运动按角色圆做连续扫掠并滑动；弹丸每固定步用“上一位置→下一位置”线段，消费最早命中，禁止先传送再查重叠。
- LoS 从合法枪口/角色中心到目标中心（必要时加两侧采样点）；自动瞄准和实际开枪必须调用同一函数。枪口非法时先修到最近合法点，不生成墙内子弹。
- 穿透弹维护 `hitTargetIds`，弹射维护剩余次数与最近未命中目标；同一弹丸同一目标只结算一次，反弹不能立即原路重复命中。
- 明确范围攻击是否吃掩体并画出来；不要把“双方子弹被挡”含糊扩展成所有 AoE 都被挡。

**Warning signs:** 调试叠图中可视墙与碰撞墙不重合；近距离隔薄墙双方命中率异常；高刷新率与低刷新率结果不同；穿透/弹射偶发无限连击；Boss 冲锋终点落在建筑内。

**Detection / acceptance gate:** 建立薄墙、墙边、墙角、十字窄口、双墙五组几何夹具。玩家弹、喷吐弹、自动瞄准 LoS、双方移动和 Boss 冲撞在相同输入下共享阻挡结果；用 30/60/120Hz 渲染调度重放同一固定步输入，命中者、伤害、最终位置一致。专项断言：高速弹跨整面薄墙仍命中墙面，穿透/弹射不会重复结算同一目标。

**Phase to address:** P1 建几何层；P2 接自动步枪和喷吐者；P3 接穿透/弹射/Boss；P5 做跨帧率回归。

### Pitfall 3: 自动瞄准选错目标、频繁跳靶，或无目标也持续开火

**What goes wrong:** 最近敌人在墙后，系统选中它后才发现不能打，于是完全不射更近处的第二个可见目标；目标每帧切换；玩家隔着障碍被喷吐者锁定；目标死亡后仍向其射击；换弹被瞄准逻辑重复触发/取消。

**Why it happens:** 先 `nearest()` 再检查 LoS，失败后没有继续候选；距离相同无稳定排序；每帧都换目标；射线用屏幕坐标或上一次镜头位置；武器状态机与目标状态耦合。

**How to avoid:** 每轮射击按“射程→存活→同阵营过滤→统一 LoS”筛全部候选，再按 `(distance, stableEntityId)` 排序；可用小幅 hysteresis 防跳靶，但目标不可见/死亡/超程必须立即失效。无可见目标时停止击发，允许换弹状态独立继续；目标坐标、射程、LoS 全用世界坐标。喷吐者复用同一目标查询，只替换射程/弹丸参数。

**Warning signs:** 枪口左右抖动；射击声不停但没有弹丸/命中；墙后敌人总吸引枪口；`shotsFired` 增长而 `visibleTargetId=null`；目标死亡后仍消耗整匣子弹。

**Detection / acceptance gate:** 固定场景放“近但隔墙、远但可见、等距、将死亡”四类目标，断言选的是最近可见者且等距时稳定；遮挡建立后下一发之前换靶，无可见目标时 `shotsFired` 不增长、自动换弹仍按状态机完成。记录 `targetSwitches/sec`，静止场景不应持续抖动。

**Phase to address:** P2；P3 增加多重弹/喷吐者/Boss 后回归。

### Pitfall 4: A* 能找到路，实战却卡墙、堵门、振荡或每帧重算拖死

**What goes wrong:** 僵尸在 U 形障碍前左右摆动；一群近战堵在单格门口；寻路直线 waypoint 切角穿墙；重型沿普通僵尸路径卡进窄道；玩家跨过路口后全体每帧重寻路；喷吐者贴脸或隔墙停住。

**Why it happens:** 全局网格未膨胀；把动态僵尸写成硬障碍导致路径互相失效；没有局部分离/避障；每个 AI 每帧独立 A*；玩家移动就使所有路径失效；卡死没有可观测状态和恢复策略。

**How to avoid:**
1. 静态障碍驱动网格，普通/重型/Boss 分 clearance；动态单位只做局部避让，不写回全局阻挡图。
2. 路径请求排队并限额，分帧重算（首版 4–10Hz、按实体 ID 错峰）；玩家目标格未变化或变化不足阈值时不重算；有直线通行时跳过中间 waypoint。
3. 局部 steering 的输出仍过统一运动扫掠；窄口用轻微排队/优先级和分离力，不让所有单位争抢同一路径点。
4. 卡死检测：`desiredSpeed>0` 且 0.5 秒位移 `<0.25×radius` 时记一次 stuck 并重寻路；两次失败则选玩家附近最近可达格/备用路径，禁止生产环境直接传送解围。
5. 喷吐者使用“到玩家的路径 + 当前 LoS + 理想射程”状态机：无 LoS 时转移到有射线的可达点，有 LoS 且过近时后撤，不套近战逻辑。

**Warning signs:** `repaths/sec` 随敌人数线性失控；单位在固定两点往返；`pathFailures` 增长但日志没有 seed/位置；大量僵尸速度非零而位置不变；近战全叠在同一个圆心。

**Detection / acceptance gate:** 固定 U 形、S 形、窄门、双侧绕行四类地图，普通与重型分别放入 100 个敌人运行 60 秒；除明确排队状态外，任何单位不得满足“目标可达但连续 3 秒位移 `<0.5×radius`”。记录 P95 寻路耗时、每秒请求数、stuck 次数；第8波峰值加 Boss 召唤时再测，不能只看空地图单僵尸。

**Phase to address:** P1 导航查询；P2 近战/喷吐垂直切片；P3 重型/Boss/尸潮拥堵；P5 压力回归。

### Pitfall 5: 八波“能跑完”但节奏失控，成长/Boss/休整造成必死或假时长

**What goes wrong:** 前期无经验可捡、升级三选一空选项；某一波 DPS 门槛突然翻倍；多重弹+穿透+弹射指数放大或无限反弹；休整和选牌时仍受伤；第8波只是超长血条，召唤物无上限；真实总时长远超 8–10 分钟。

**Why it happens:** 波次数值散落代码；只加血不按玩家 DPS/移速/经验曲线建模；总时长没有包含 7 次休整（共 35 秒）；升级分别修改同一公式；召唤/掉落/场上敌人数无硬上限；只测开发者无敌模式。

**How to avoid:**
- 波次全部数据化：`duration/spawnBudget/spawnInterval/typeWeights/hp/speed/damage/xp/maxAlive`，Boss 另列阶段、预警、冲撞、召唤和 AoE 参数；同一模拟时钟驱动波次、休整和升级暂停。
- 升级采用明确顺序：基础值→加法→乘法→弹丸派生；多重弹共享总伤害预算或明确代价，穿透/弹射设置次数和唯一命中集合。三选一先过滤已满级/互斥项，不足时有确定性的通用补救项。
- 医疗包、过波回复和 Boss 召唤都有上限与清理规则；清波判定明确是否包含 Boss 召唤物、场上弹丸和待生成队列。
- 冲撞使用连续碰撞；AoE 预警用模拟时间，不因低 FPS 缩短反应窗口。

**Warning signs:** 某 build 胜率固定为 0% 或 100%；经验连续两分钟无增长；休整时 HP 下降；`ricochetChains` 无上限；第8波时长占总对局一半以上；Boss 召唤数组只增不减。

**Detection / acceptance gate:** 用 30 个固定 seed 和至少三种合法升级倾向跑真实规则机器人：无锁血、无改伤害、无传送。记录每波时长、DPS、承伤、弹药/换弹占比、升级出现次数、死亡原因和实体峰值；有效通关样本中位总时长须为 8–10 分钟，含 35 秒休整。任一 build 无法获得有效升级、休整仍承伤、召唤无上限或总时长靠单一血海波撑长都阻断；机器人胜率只作调参信号，不冒充真人乐趣结论。

**Phase to address:** P3 主门；P5 完整对局与回归。

### Pitfall 6: 可变 delta、后台恢复和重开残留让同一局在不同机器上完全不同

**What goes wrong:** 120Hz 下移动/射速翻倍；卡顿后一帧跨过休整、冲撞预警或整波；切后台回来瞬间死亡；反复重开后敌人速度、刷怪数、声音和事件监听翻倍。

**Why it happens:** 速度按帧而非秒；用 `Date.now()/setTimeout` 分散驱动物理和波次；rAF 恢复后不截断 delta；每次 `startGame()` 再启动一条循环和一组监听器；弹丸、粒子、输入指针、升级弹窗未重置。

**How to avoid:** 单一 rAF + 1/60 秒固定模拟步，累加器最多补 5 步，超出部分丢弃并计数；`visibilitychange/blur` 自动暂停并清输入，恢复后重置 `lastTime`。所有波次/预警/休整用模拟时钟，渲染可插值。监听器和 rAF 只注册一次，重开只重建世界状态；PRNG、对象池游标、path 队列、音频 voice、按键/pointerId 全部重置。

**Warning signs:** 高刷屏 DPS 更高；后台返回后 `elapsed` 突增；每重开一次同一按键触发两次；对象计数基线逐局上升；选牌关闭后旧子弹仍结算伤害。

**Detection / acceptance gate:** 同一 seed/输入日志分别在 30/60/120Hz 人工 rAF 调度下运行，关键事件 tick、HP、击杀和位置一致；注入 2 秒暂停后不得一次补完。连续重开 20 次，rAF/监听器仍为一份，波次/实体/声音计数回到基线，移动和射速不增长。

**Phase to address:** P1 固定步和状态重置；P3 全状态机；P4 后台/音频；P5 重开 soak。

### Pitfall 7: 世界、CSS、Canvas backing store 与镜头坐标混用

**What goes wrong:** 摇杆方向随镜头移动而错；点击升级/静音位置偏移；高 DPR 下输入偏移两倍；角色被镜头边缘夹出屏幕；HUD 跟着镜头移动；震屏改变碰撞或触控映射。

**Why it happens:** `clientX` 直接当世界坐标；`canvas.width` 与 CSS 尺寸混用；DPR 在 resize 和输入各乘一次；世界变换与 HUD 变换未分离；大地图镜头 clamp 没处理视口大于地图的情况。

**How to avoid:** 只保留一条输入链：`client → getBoundingClientRect CSS → 去 letterbox → /cameraScale + cameraPosition → world`；渲染反向使用显式矩阵。Canvas backing 尺寸为 `css×min(dpr,2)`，输入不再次乘 DPR。镜头跟随用 `1-exp(-k*dt)`，按地图/视口 clamp，视口更大时居中；HUD/菜单用屏幕空间，震屏只加在渲染世界层，不进入输入和物理。

**Warning signs:** 同一世界点在 resize 前后跳位；拖到固定方向但角色逐渐偏航；`heroOnScreen=false` 时截图看似正常；旋转手机后升级按钮点不中。

**Detection / acceptance gate:** 在地图四角、中心、超宽/超高视口和 DPR=1/2/3 下，对 5 个已知世界地标做 `world→screen→world` 往返，误差不超过 1 CSS px；镜头移动/震屏前后同一触控位移产生同一世界移动向量。断言 hero 屏幕包围盒始终在可玩安全区，HUD 固定。

**Phase to address:** P2 建最小镜头/输入；P4 完善双端与 resize；P5 工坊 heroOnScreen 和实机复验。

### Pitfall 8: 手机横屏仍在滚页面/缩放，松手后继续移动；默认工坊横屏根本没测触摸

**What goes wrong:** 左摇杆拖动时网页滚动或双指缩放；第二根手指覆盖摇杆 pointerId；系统手势/通知触发 `pointercancel` 后角色一直走；同时监听 pointer/touch/mouse 导致一次操作执行两次；横屏报告 clean 但真实手机不可玩。

**Why it happens:** 只靠 `preventDefault()`，未设 CSS `touch-action`；未做 pointer capture 和取消清理；document 级粗暴禁用所有事件；把桌面鼠标横屏当手机；忽略浏览器地址栏、safe-area 和旋转。

**How to avoid:**
- 游戏交互面设 `touch-action:none; overscroll-behavior:none; user-select:none`，优先只使用 Pointer Events；如需 Touch fallback，按能力分支，不能与 pointer 双绑同一动作。
- 摇杆保存唯一 `pointerId`，`setPointerCapture`；处理 `pointerup/pointercancel/lostpointercapture/blur/visibilitychange`，统一清零。第二指只能操作允许的 UI，不能抢占摇杆。
- 用 `100dvh`、`viewport-fit=cover` 和 safe-area padding；旋转/resize 时清输入并重算坐标，竖屏给明确横屏提示。
- 游戏面禁浏览器手势，但菜单/按钮仍保留可点区域和可访问的静音/暂停操作。

**Warning signs:** `pointercancel` 后输入向量非零；一次 tap 开始两局；拖动时 `window.scrollY` 改变；双指后画面比例改变；852×393 截图没有摇杆或按钮落入刘海区。

**Detection / acceptance gate:** 当前 rc.11 的 `game_studio_playtest({portrait:false, platform:"web"})` 是 960×540 且 `touch:false`，只能算桌面横屏。移动横屏至少再跑 `platform:"taptap"`（852×393、touch）或 `platform:"wechat"`（844×390、touch），另用真实手机浏览器验证：连续拖出 Canvas、第二指点静音、系统中断、旋转后均无滚动/缩放/粘住，窗口 `scrollX/scrollY` 保持 0。

**Phase to address:** P2 输入抽象；P4 主门；P5 实机签收。

### Pitfall 9: 音频在开发机有声音，手机首局无声或重开后越来越吵

**What goes wrong:** 页面加载即创建/播放 AudioContext 被挂起；只在第一次 `ensureAudio()` 尝试 resume，系统打断后永远不恢复；自动试玩 tap 被当成真实解锁证据；每次射击/重开新建 context；自动步枪产生无限 audio node。

**Why it happens:** 未把创建/`resume()` 放进可信 `pointerdown/keydown`；已有 context 时提前 return，忽略再次 suspended/interrupted；静音只停 BGM 未停 SFX；节点未 `stop/disconnect`；后台恢复没有状态处理。

**How to avoid:** 一个复用 AudioContext；每个可信手势都检查 `state` 并调用 `resume()`，首个开始手势先解锁再进入游戏。静音控制统一 master gain 并持久化，静音时不创建新 voice；Oscillator/BufferSource 结束后 disconnect，限制并发枪声并做同类音效节流。页面隐藏时暂停/挂起，回前台等待下一次手势恢复。设置读取用 try/catch 和 schema 默认值。

**Warning signs:** `audio.state==='suspended'` 但报告标成功；首次 tap 后没有任何 `statechange`；重开音量叠加；活跃 voice 数只增不减；iOS 静音/锁屏恢复后永久无声。

**Detection / acceptance gate:** 新浏览器上下文无历史手势加载，开始前不得自动发声；第一次真实 tap 后 `state==='running'` 且只创建一个 context，静音不再产生 voice；后台/锁屏恢复、重开 20 次后 context 数和 voice 基线稳定。Headless 的 `page.evaluate(__autoplay)` 不是用户激活，工具结果只能检查状态与错误，真实出声必须在手机/桌面人工确认。

**Phase to address:** P4；P5 实机和 soak 回归。

### Pitfall 10: 前期流畅，第6–8波因对象、寻路、绘制和音频增长降到不可玩

**What goes wrong:** 尸体/弹丸/伤害字/粒子/经验包无限留场；每个僵尸两两全分离；所有敌人每帧 A*；整张大地图每帧绘制；高 DPR 手机 fill-rate 爆炸；对象池复用后残留 `hitSet/path/bounce` 导致诡异命中。

**Why it happens:** 只看平均 FPS，不看 P95/P99 帧时与对象斜率；每帧 `filter/map/splice` 和临时向量制造 GC；没有空间索引/视口裁剪/硬上限；池化只复用内存不完整重置字段；自动武器音频节点持续积累。

**How to avoid:** 建 `entityCounts` 仪表盘（敌人/弹丸/粒子/掉落/文字/audio voices/path jobs）；尸体及时转低成本装饰并封顶，弹丸/粒子/掉落设硬上限与回收策略。邻敌、命中、分离统一空间哈希；A* 请求分帧；静态街道/障碍离屏分块缓存，只画视口；DPR 上限首版取 2。池对象出入池列完整 reset 清单。不要为“优化”改乱确定性模拟顺序。

**Warning signs:** 每波结束后对象基线抬高；FPS 平均值 60 但每隔数秒长帧；P95 寻路超过帧预算；重开后命中旧目标； Chromium `performance.memory` 持续增长而实体数不变。

**Detection / acceptance gate:** 首版压力夹具取第8波设计峰值的 1.5 倍，且至少 100 僵尸/300 弹丸同屏运行 60 秒；记录 P50/P95/P99 frame time、long task、各对象峰值和 path jobs。风险门：`minFps>=30` 只是工坊底线，目标设备还应无连续 5 秒低于 30；完整对局并重开后对象计数回基线，内存无持续单调增长。`performance.memory` 仅作 Chromium 辅助，跨端以对象计数和帧时为准。

**Phase to address:** P1 预留计数器；P2 空间索引；P3 峰值调优；P5 压力/soak 主门。

### Pitfall 11: `__autoplay` 存在、报告 clean，却没有真实移动/射击/通关，验收结论被伪造

**What goes wrong:** 自动驾驶原地不动或只朝经验包走；hook 直接改 `hp/enemy.x/score/wave`；`__gameState()` 暴露的数据让测试侧修改世界；报告 `autoplay=game` 被当作通关；60 秒 clean 被写成“8波8–10分钟已验收”；Web 横屏 clean 被写成“手机触控已验收”。

**Why it happens:** 工坊默认 bot 面向收集游戏；只检测 hook 是否存在；clean 本身不检查胜利/得分/音频/触摸；截图与 `__gameState().fps` 都可能是自报；一次工具调用最长 60 秒；源码试玩与磁盘导出物可能不是同一版本。

**How to avoid:**
1. `window.__autoplay(state)` 只调用生产输入函数（移动向量、暂停、选升级、重开），用可见敌我/障碍做风筝和绕障；禁止无敌、改血、传送、直接删敌人、跳波、自动点“胜利”。
2. `__gameState()` 返回只读快照/复制值；除工坊要求字段外增加 `seed,wave,kills,shotsFired,shotsBlocked,targetId,repaths,stuck,entityCounts,audioState,upgradesChosen,bossPhase,restarts`，用计数证明行为真的发生。
3. 验收报告同时保存 seed、rules overrides、源码/构建版本、`buildCurrent`、截图与原始 JSON。`autoplay=game` 只证明 hook 存在；clean 只作技术冒烟。
4. 采用两条证据链：60 秒内工坊冒烟验证输入/移动/战斗/错误/FPS；完整八波用真实时长对局验证节奏和结算。若另设缩短波次的测试 rules，必须在 game.json 明示且只验状态流转，不能拿它证明 8–10 分钟平衡。
5. 导出后重新打开 `dist/index.html`，检查离线、零网络、开始/重开；不能只信试玩时重新生成的 HTML。

**Warning signs:** `shotsFired=0`、`kills=0`、位移接近 0 却 clean；测试后 score/wave 跳变但没有战斗事件；规则覆盖未记录；`buildCurrent=false`；手机结论只引用 `platform=web`；报告没有地图 seed 或无法复现。

**Detection / acceptance gate:** 每次自动试玩至少断言：真实开始、英雄产生非零位移、合法射击/命中/击杀计数增长、没有错误/网络、英雄未离屏；另有关卡覆盖证据才允许勾掉“八波/Boss/胜利/死亡/重开”。审查 hook 代码，发现任何写 HP/位置/波次/敌人数组的测试捷径直接判验收失败，而不是删日志。

**Phase to address:** P1 设计只读状态和生产输入接口；P2 起持续使用；P3 全流程；P5 最终证据门。

## Technical Debt Inventory

| Debt | 首版可接受到哪里 | 阻断信号 | 偿还动作 |
|---|---|---|---|
| 地图/掉落/粒子共用 `Math.random()` | 仅一次性纸面原型 | 无法复现失败地图或平衡对局 | 立即抽 seed PRNG；视觉随机走独立流，不扰动玩法 |
| 渲染/移动/LoS/弹丸各自矩形表 | 不接受进入 P2 | 任一“视觉与判定不同”夹具 | P1 合并唯一几何源，禁止再派生手写副本 |
| 每只僵尸每帧 A*、两两分离 | 单敌人切片可暂时保留 | 敌人数达到波次峰值前已超帧预算 | P2 换空间哈希和寻路队列，不等 P5 再救 |
| 用 `setTimeout` 控制波次/冲撞/休整 | 不接受 | 暂停/后台/重开后时序错误 | 全部转固定步模拟时钟 |
| 同时绑定 pointer/touch/mouse 三套完整逻辑 | 不接受 | 一次 tap 双开始、摇杆粘住 | Pointer Events 主链 + 能力分支 fallback |
| `__autoplay` 直接改世界 | 仅允许本地算法试验，任何报告均禁用 | 被用于 clean/通关证据 | 改为生产输入，保留计数器审计 |
| 无上限粒子/尸体/经验包/音频 voice | 单波原型可暂时保留 | 完整两波后基线上升 | P3 前设上限、回收和池 reset 清单 |

## Integration Gotchas

| Integration | What breaks | Prevention |
|---|---|---|
| rc.11 源码试玩 vs 已导出构建 | 工具重新渲染最新源码，旧 dist 可能仍坏；`buildCurrent=false` 时结论错版 | 报告记录 `buildCurrent`；导出后另开 dist 做零网络与重开检查 |
| Web 横屏 vs 手机横屏 | 当前 Web landscape 固定 `touch:false` | 手机至少选 taptap/wechat touch landscape，再做真实浏览器验证 |
| `duration` / `seconds` | `seconds` 最大 60；报告里的 duration 不自动等于游戏完整波次时长 | 把 60 秒冒烟和完整 8–10 分钟对局分列；测试规则显式记录 |
| 默认 autopilot vs 本项目 | 默认只会向 pickup 移动和近距离躲避，不会风筝尸潮/绕障碍 | 实装专用 `__autoplay`，以 shots/kills/位移和卡死计数验收 |
| clean 报告 vs 游戏完成度 | clean 不检查 won、8波、Boss、音频或触控 | 建项目专用断言表，不能把 clean 当全量 UAT |
| 单文件内联 vs 外部素材 | 图片、字体、音频、脚本任一 URL 都会产生网络请求并可能离线缺素材 | 矢量程序化/嵌入 data URI；最终 dist 断网打开，网络监听为零 |
| 模板音频 `ensureAudio` | 已有 context 直接 return，系统再次挂起后不会 resume | 每次可信手势都检查并 resume 现有 context |
| 模板收集器逻辑 | 直线追人、无障碍碰撞、O(n²) 分离、普通 Math.random 不适用本游戏 | 只复用启动/导出/槽位/错误上报模式，不照搬玩法和寻路 |

## Performance Traps

> 阈值应落在目标第8波峰值与目标设备上；下表是触发排查的场景线，不是“低于此规模必然快”的保证。

| Trap | Scale threshold | Prevention |
|---|---|---|
| 两两僵尸分离/命中 | 约 100 个活跃敌人起，或 P95 frame >16.7ms | 空间哈希，只查邻近格；固定更新顺序 |
| 全体每帧重寻路 | `repaths/sec` 随敌人数线性增长且 P95 path job 超预算 | 4–10Hz 错峰、路径缓存、目标格去重、每帧任务上限 |
| 高速弹丸逐子弹全敌人扫描 | 300 发在场弹丸或自动武器+多重弹峰值 | 弹丸也走空间索引；先 swept broad-phase 再精确 cast |
| 大地图全量绘制 | 地图超过视口 2 倍或 DPR≥2 手机出现 fill-rate 长帧 | 静态分块离屏缓存、视口裁剪、DPR 封顶 |
| 粒子/伤害字/尸体增长 | 每波结束计数不回落，或完整两波后基线持续上升 | 硬上限、TTL、低成本合并、池化并完整 reset |
| 自动步枪音频节点 | 连射 60 秒后 voice/node 数仍增长 | 复用 context、并发上限、节流、onended disconnect |
| 后台恢复大 delta | 一次卡顿/切后台后模拟跨越多个状态 | 固定步最多补 5 次；隐藏自动暂停并重置时钟 |

## Security Mistakes

本作无账号、无后端，首版安全边界应聚焦**零网络、离线完整性、持久化输入健壮性**，不引入泛泛的登录/注入清单。

| Mistake | Risk | Fix |
|---|---|---|
| game.js/SVG/字体/音频留外链 | 离线失败、隐私请求、素材被替换，工坊零网络直接失败 | 全部程序化或 data URI 内联；导出后断网复验 |
| 直接信任 localStorage 的音量/设置/最佳成绩 | 损坏 JSON 或异常类型让启动崩溃 | try/catch、类型/范围校验、默认值回退；存储不可用时内存运行 |
| 把测试专用写状态 API 当正式调试接口 | 单人游戏本身无服务器安全边界，但会让所有验收证据失真 | 正式构建只保留只读快照和生产输入 hook；报告审查源码 |
| 为“配置方便”加入远程脚本/分析 SDK | 破坏零网络与单文件交付，新增供应链面 | 首版不加载任何远程运行时依赖 |

## UX Pitfalls

| Pitfall | User impact | Fix |
|---|---|---|
| 屏外刷怪/喷吐无提示 | 玩家刚看见弹丸就受伤，像“系统作弊” | 刷怪在视口外但给边缘方向提示；远程攻击保留可见预警/弹道 |
| 自动瞄准无状态反馈 | 不知道为何不开枪、在换弹还是无目标 | 准星区分无目标/遮挡/换弹；枪口只指向真实目标 |
| 休整/选牌仍结算世界 | 玩家阅读三选一时死亡 | 模拟暂停、输入隔离、关闭后清残留 pointer；倒计时不偷跑 |
| 触控按钮贴刘海/系统手势区 | 静音、暂停、升级点不中或误触 | safe-area、足够命中区、横竖屏切换后重排并清输入 |
| 障碍视觉与可通过宽度不一致 | 玩家误判窄路，重型堵住显得 AI 笨 | 轮廓对齐碰撞；重型不可通宽度在美术上明确；调试叠图验收 |

## "Looks Done But Isn't" Checklist

### 世界与战斗

- [ ] 不是“生成一张能玩的图”：10,000 seeds 连通、双路线、出生安全与两种 clearance 全部通过，失败可重放。
- [ ] 不是“玩家子弹会撞墙”：移动、LoS、玩家弹、喷吐弹、Boss 冲撞共享几何，高速/穿透/弹射夹具通过。
- [ ] 不是“僵尸会朝玩家走”：U/S/窄门/双侧绕行、100 敌人和第8波拥堵没有可达目标卡死。
- [ ] 不是“自动步枪会发弹”：最近**可见**目标、无目标停火、换弹状态、遮挡后换靶均有计数与断言。
- [ ] 不是“第8波出现 Boss”：完整八波含休整、成长、Boss 三机制、胜/败/新图重开，真实时长中位数为 8–10 分钟。

### 双端与验收

- [ ] 不是“960×540 横屏 clean”：touch landscape + 真实手机无滚动/缩放/粘住，旋转与系统中断可恢复。
- [ ] 不是“headless 没报音频错”：真实首次手势解锁、静音、后台恢复和重开 voice 稳定。
- [ ] 不是“平均 60 FPS”：峰值 P95/P99 帧时、连续低帧、对象基线、20 次重开和完整对局 soak 通过。
- [ ] 不是“存在 `__autoplay`”：hook 只走生产输入，位移/shots/kills 有证据，无锁血/跳波/传送。
- [ ] 不是“工具预览能玩”：`buildCurrent=true`，最终 dist 断网打开、零网络、开始/胜败/重开均正常。

## Recovery Strategies

| When it breaks | Recovery |
|---|---|
| 某些 seed 不连通/出生封死 | 立即打印并归档 seed、生成器版本和导航分量；加入回归；限制50次后安全 fallback，不在线硬等 |
| 已写多套碰撞 | 停止在分支上补丁；先让五个几何夹具通过统一 cast，再逐模块迁移并删旧表 |
| 僵尸成片卡住 | 打开 stuck/path/位置叠图，区分不可达、clearance、局部拥堵和时钟问题；按类别修，不用随机传送掩盖 |
| 第6–8波帧时失控 | 冻结新内容；保存同 seed 峰值快照，按实体计数→path→碰撞→绘制→audio 排序 profile，每次只改一项并对比 P95 |
| 手机页面滚动/摇杆粘住 | 先检查 touch-action 和重复事件绑定，再统一 pointer 清理；桌面横屏结果作废，重跑 touch landscape 与实机 |
| 音频首局无声 | 记录 context state/创建次数/手势来源；把 resume 放回真实手势，排除 autoplay 伪解锁 |
| 波次难度失衡 | 固定 seed/输入/升级倾向，先改 spawnBudget/经验曲线，再改 HP；避免同时改五项失去因果 |
| 自动验收疑似假阳性 | 查看 shots/kills/位移、rules、buildCurrent 和 hook 源码；有写状态捷径就判该报告无效并重跑 |

## Pitfall-to-Phase Mapping

| Phase | Pitfalls prevented | Verification required |
|---|---|---|
| **P1 可测试世界内核** | 1 地图连通/出生；2 几何源；4 导航基础；6 固定步；10 可观测性；11 状态接口 | 10,000 seeds；几何五夹具；普通/重型导航；30/60/120Hz 重放；2秒暂停恢复；`__gameState` 只读且含 seed/counters |
| **P2 战斗与移动垂直切片** | 2 统一弹道；3 自动瞄准；4 近战/喷吐绕障；7 坐标链；8 输入抽象；10 空间索引 | 隔墙最近/可见次近目标；无目标停火；高速弹不隧穿；U/S图60秒；镜头坐标往返≤1 CSS px；专用 autoplay 有位移/射击/击杀 |
| **P3 八波成长与 Boss** | 1 Boss clearance；2 穿透/弹射/冲撞；4 尸潮拥堵；5 平衡/成长/休整；6 全状态重置 | 30 seeds×三类升级倾向；八波中位8–10分钟；休整无伤害；召唤/反弹有上限；Boss 不穿墙；20次重开无残留 |
| **P4 双端镜头/输入/音画** | 6 后台暂停；7 滚动镜头；8 手机浏览器手势；9 AudioContext | touch landscape + 实机拖动/多指/取消/旋转；scroll 恒0；DPR/四角镜头；真实手势音频解锁、静音和后台恢复 |
| **P5 性能与真实验收/导出** | 1 固定 seed 抽查；4 峰值寻路；5 完整对局；6 soak；8/9 实机；10 峰值性能；11 证据真实性 | 峰值1.5倍压力、完整对局与重开 soak；P95/P99/对象基线；审核 autoplay 无写状态；`buildCurrent=true`；dist 断网零网络；原始报告归档 |

## Sources

### 一手本地依据

- `D:\Personal\game\.planning\PROJECT.md`——玩法、地图、八波、输入、导出与 collector/landscape 要求。
- `C:\Users\Administrator\.codex\gsd-core\templates\research-project\PITFALLS.md`——本文件结构与风险门格式。
- `C:\Users\Administrator\.codex\agents\gsd-project-researcher.md`——研究交付约束。
- `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\skills\game-studio\SKILL.md`——无构建、collector、导出与试玩流程。
- `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\skills\game-studio\README.zh.md`——`__gameState`、`__autoplay`、工坊使用约束。
- `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\template\collector\game.js`——当前实际模板；DPR/输入/音频/状态/重开/渲染参考。其直线追敌、O(n²) 分离与无几何碰撞不应照搬到本作。
- `C:\Users\Administrator\.dsh\profiles\desktop\node_modules\@zseven-w\dsh-game-studio\lib\mcp-server.js`（包 `0.1.0-rc.11`）——33219 状态契约；33222–33227 平台/touch；33291–33320 默认 autopilot；33327 60秒上限；33730–33761 autoplay/采样；33893–33899 clean 判定；33807–33830 双事件检查；33331–33342 最新源码与 buildCurrent。

### 路径更正

- 初始指定的 `references/runtime-api.md`、`references/testing-guide.md` 在当前 rc.11 安装及该包上游 main 均不存在；本文件未把旧路径内容当依据，改用上述同包 `template/collector/game.js`、SKILL/README 与实际 `lib/mcp-server.js`。

### 浏览器交叉核对

以下来自官方检索摘要；直接全文抓取在本环境被 SSRF 私有地址解析拦截，因此未声称已读取全文：

- [MDN Web Audio best practices](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices)——用户手势中创建或 resume AudioContext。
- [MDN Pointer events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events)、[W3C Pointer Events 3](https://www.w3.org/TR/pointerevents3/)——touch-action 决定浏览器平移/缩放，pointer capture/cancel 生命周期。
- [MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action)——`none` 禁用该交互面的浏览器平移/缩放手势。
- [MDN requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)——回调随刷新率调度，后台标签页暂停；恢复需重置/限制 delta。
- [MDN Optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas)——离屏缓存、DPR、视口/绘制优化方向。

算法阈值与风险门是根据本作需求提出的预防方案；最终数值须由固定 seed 回归、目标设备 profile 和真人完整对局校准。
