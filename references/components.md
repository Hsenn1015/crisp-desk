# Crisp Desk · 57 种通用组件与聊天专用 Live

T3 和 Hermes 独立报告可用 57 种组件，包括与 Obsidian 共用的 39 种 Sketch 组件、2 种 Mermaid 图解，以及 Crisp 扩展的 12 种数据图表和 4 种工程与汇报图表。需要在原版 Obsidian 插件中直接阅读时，优先使用前 41 种，扩展图表可改用 Markdown 表格。

下列内容仅供排版演练，示例数据为虚构。查找对应的组件名，按实际信息替换字段。完整输出围栏，不能把多份示例的字段混在一起。

**交付前自查**　按下方示例逐个核对组件的字段、分隔符和单位，从原始数据复算正文中的统计结论。预览若提示格式错误、显示意外的组件源码或留白，修正后重新预览。缺数据时改用文字或表格，保留未知项。

## 按场景选组件

**长报告排版**　用一个一级标题开篇，标题后可用引用块说明数据来源和范围。二级标题写短，三级标题写判断。至少三个章节且含数据图、组件表格或指标卡时，阅读器自动添加章节跳转。先给结论，再放证据和下一步。四个核心数字可用 `sketch-grid` 配 `cols: 4`，每行按 `- 数值和单位 | 指标名 | 颜色 | 一句对比` 填写，窄屏自动换列。不要为触发排版添加空章节或凑数。

先回答读者的问题，再选能补充信息的组件。下表省略 `sketch-` 前缀，Mermaid 使用 `mermaid` 围栏。只有一句结论时直接写正文。

| 场景 | 推荐组合 | 怎么用 |
| --- | --- | --- |
| 市场调研 | grid、bar、line、details | 先给关键数字，再比较同单位的价格和按日期排列的趋势。来源编号贴近结论，统计口径放进折叠块。 |
| 经营复盘 | line、waffle、callout | 趋势看变化，构成看份额。分组要互斥，百分数合计为 100，异常原因保持展开。 |
| 选型与购买 | vs、table、meter、radar | 两个方案看差异，多个方案按约束列表。只有评分标准明确时才打分或画雷达图。 |
| 行程与换乘 | timeline、transit、map、flow | 每天一个日期标题紧跟一条时间线。确认的班次用交通卡，有坐标才画地图，只有顺序时用路线条。 |
| 出行准备 | packing、budget | 待办可勾选，费用分预估和已付，注明人数与币种。 |
| 项目排期 | gantt、quadrant、badges | 跨期任务看甘特图，取舍看两个有依据的维度，阶段状态用文字徽章。 |
| 故障排查与系统设计 | timeline、flow、Mermaid | 事件按时间排列。直线步骤用流程条，分支优先用 `flowchart LR` 横排，手机也适用。长流程分阶段画，多方请求用 sequenceDiagram。 |
| 工程评审与复盘 | trace、loadcurve、postmortem、boxplot、combo | 按问题选择请求链路、压测、事故时间轴、耗时分布或季度对比，字段和例子见下文。 |
| 学习与复习 | mindmap、flip、chat、keys | 先画概念层级，再用翻面卡自测。对话演练用气泡，操作组合用快捷键卡。 |
| 练习与习惯 | timer、heatmap、cycle | 专注一次用计时器，按天回顾用热力图，重复机制用循环图。 |
| 阅读与纪念 | excerpt、ticket、vinyl、polaroid、envelope | 摘录保留出处。按内容选择票根、唱片、相框或信封，避免同一段内容重复展示。 |
| 灵感与提醒 | board、sticky、dogear、stamp | 先按主题整理想法，单条提醒用便签或折角，印章只标已经确认的结果。 |
| 混合排版 | row、text、canvas、html | 两个短块用双栏，栏内说明用文字积木。只有位置或连线传递信息时才用画板。简单补充结构可用受限 HTML。 |

### 12 种数据图表怎么选

先确定要回答的问题，再按下表的列顺序写数据。表中省略 `sketch-` 前缀，完整示例可按围栏名查找。

| 要回答的问题 | 图表 | 每行填写什么 | 注意事项 |
| --- | --- | --- | --- |
| 线上和门店的销售趋势何时分开？ | dual-line 双线趋势图 | 同一时点的两个值 | 同单位、等间隔、从早到晚。缺测时改用表格。 |
| 各渠道贡献了多少订单？ | donut 环形图 | 每个渠道的数量 | 分组互斥，合计覆盖全部订单。优先给原始数量。 |
| 哪个季度两门课销量差距最大？ | grouped-bar 分组柱状图 | 每组的两项数值 | 每组用相同顺序和单位，按柱高比较。 |
| 新购和流失如何改变会员总数？ | waterfall 瀑布图 | 首行期初值，后续每项填带正负号的变化量 | 期末由图表累加，勿再填一遍期末值。 |
| 哪一步流失了最多用户？ | funnel 转化漏斗图 | 依次填写各阶段剩余人数 | 同一批用户、同一观察期，人数不能增加。首层占比和相邻转化率要分清。 |
| 相近投入下，哪些活动收入高、订单多？ | bubble 气泡图 | 横轴值、纵轴值、气泡面积对应的数值 | 三个指标分别标单位。相关性不能证明因果。 |
| 改版后，哪些环节的评分下降了？ | dumbbell 哑铃图 | 每个环节改前、改后的值 | 使用同一量表。看连线长度和两端标签，分别判断幅度与方向。 |
| 访问量增长主要来自哪里？ | stacked-area 堆叠面积图 | 同一时点三种来源的访问量 | 来源互斥、可相加。看总量和每层厚度。 |
| 哪些任务占用了最多工时？ | treemap 矩形树图 | 每项任务的工时 | 按矩形面积看占比，精确差值用表格。 |
| 哪些组已达到交付目标？ | bullet 子弹图 | 各组的实际量、目标量 | 对齐统计周期，写清目标是最低要求还是上限。 |
| 日均温度和温差如何变化？ | band 区间带图 | 每天的下限、均值、上限 | 下限 ≤ 均值 ≤ 上限。注明区间含义，缺一项不要推填。 |
| 哪个环节耗时最不稳定？ | boxplot 箱线图 | 五数摘要或各组原始样本 | 默认五数按非降序填写。原始样本用下文的 samples 模式。 |

**交互**　轻触图形或按 Tab 聚焦数据点查看数值。浏览器独立页面可导出 SVG，T3 内嵌回复可复制 SVG 源码。要继续编辑数据，请另存 Markdown。

**写法**　以下常规写法（原始样本模式除外）每张图最多 48 行数据，双线、堆叠面积、区间带和瀑布图至少两行。环形图和矩形树图用非负数，总量须大于零。漏斗首层须大于零，之后不能增加或为负。气泡面积对应的数值必须大于零，子弹图和堆叠面积图的各项都不能为负。每行用 `标签: 数值`，同一行的多列用英文逗号分隔，例如 `1月: 28, 16`。数字可带小数点，不加千分位、单位或颜色。只在有实际负值且图表允许时写负号。缺失数据不要填零。可在数据前写 `title`、`subtitle`、`unit` 和 `series`。用 `series: 线上, 门店` 指定列名，列名数要和每行的数值个数相同。气泡图等各列单位不同的图，将单位分别写入列名。

### 工程评审和复盘怎么选图

| 场景 | 先回答的问题 | 推荐写法 |
| --- | --- | --- |
| RFC 与架构评审 | 一次请求主要耗在哪里？并行、重试能否缩短？ | trace 展开同一请求的父子调用，核对关键路径。并行耗时不要相加。只有设计方案时用 Mermaid 时序图，勿虚构测量值。 |
| 压测与容量评估 | 哪个实测负载下，延迟或错误率首次超标？ | loadcurve 对齐 QPS、P50、P99 与 5xx。标明实例数、预热、各档持续时间与验收标准。给出最后通过和首次失败的实测档位。 |
| 事故复盘 | 故障影响多长时间，哪些指标先后恢复？ | postmortem 对齐流量、尾延迟、错误率与连接池。用发布和回滚记录标注事件，分清同期变化与已验证的根因。 |
| 服务性能对比 | 是普遍变慢，还是少量慢请求拖长尾部？ | boxplot 按服务或版本比较同一窗口的原始样本。注明样本量、单位、采样方法及是否包含超时请求。 |
| 季度述职 | 总量增长来自哪些业务，增速怎样变化？ | combo 用三类互斥业务堆叠成总量，折线看环比，表格核对分项。先统一口径和单位，再标出影响最大的一项。 |

**工程图写法**　trace、loadcurve、postmortem、combo 各自支持可选的 `title` 和 `subtitle`。数据列以 `|` 分开，逐行格式见下方同名示例。按毫秒填写时延，百分数直接写数值，例如 `0.1` 代表 0.1%。优先单列展示，保留轴标、样本量和异常时段。真实材料先去掉调用标识、敏感参数与用户数据。每图最多 96 行数据。压测、事故复盘、组合图至少两行。窄屏可在图内横向滑动。完整演示见[工程复盘示例](../examples/工程复盘.md)。

- **请求链路**　每行依次写调用名、层级、相对根请求的开始偏移、持续时间、状态。根调用层级为 0，依次写父项及其子项。每个子项的时间区间须落在父项内。状态可写 `200`、`OK`、`MISS`、`SLOW`、`ASYNC` 或 `RETRY`。
- **压测曲线**　按实际 QPS 升序写各档数据，间距可以不同。第二至四列为 P50、P99 和 5xx 百分数。`sla: 150` 表示 150 毫秒时延目标。无分区依据时省略 `zones`。两条已知界线用 `zones: 620, 830`，按 QPS 递增，均须在观测范围内。仅有一个范围内的参考值时，`zones: 620` 只画一条中性参考线，不推断区域或容量上限。
- **事故复盘**　依次写同一天的时刻、入口 QPS、P99、5xx 百分数和连接池使用百分数。注明时区，按时间升序排列。`window` 标出影响起止时刻，最多 6 条 `event` 可标出采样点之间的事件。缺测区间不可用零填补。
- **箱线图两种输入**　默认使用最小值、下四分位数、中位数、上四分位数和最大值，无法从中还原 P95。手中有原始观测值时，在 `sketch-boxplot` 围栏开头写 `mode: samples`，另起一行写 `unit: ms`，每组一行，最多 1000 个样本，例如 `订单服务 | 42, 56, 51, 48, 63, 57, 44, 89`。样本模式优先用竖线分隔组名，也兼容半角或全角冒号。各组独立排序，从 0 起按 `p = (n - 1) × q` 定位，落在两个样本之间时做线性插值。不要把五数摘要当成五个原始样本。
- **组合图**　每行依次写季度、三项数值和总额环比百分数。`series` 的四个名称按该顺序对应数值列。环比为（本期合计 ÷ 上期合计 − 1）× 100，按未舍入的合计计算。缺少上期或分母为零时用 `-`，真实零增长写 `0`。

### 两张图怎么放

- **各有结论**时，依次写同级小标题、第一张图、同级小标题、第二张图。例如“各平台单价”下放柱状图，“用户增长”下放折线图。T3 和 Hermes 离线报告会按正文实际宽度排版，达到 880 像素时并排，窄屏按原顺序堆叠。支持二至四级标题下的 bar、line、waffle 和「12 种数据图表怎么选」中的图表，第二项也可以是最多四步的 timeline。
- **共用一个标题**时，用下方的 `sketch-row` 示例。用 `===` 开始下一列，`+++` 在当前列继续添加组件。手机先读左列，再读右列。
- **需要分开讲解**时，把解释紧跟在对应图后。中间有段落、标题层级不同或指定了图宽时，保留单列。长表格和密集标签优先单列，可以在围栏内首行写 `@style: width=full`。

## 流程图 · mermaid-flowchart

```mermaid
flowchart LR
    A["💡 随手记下文字"] --> B{"需要可视化?"}
    B -- "轻量整理" --> C["📦 积木并排 sketch-row"]
    B -- "发散构思" --> D["🎨 2D 自由画板 sketch-canvas"]
    C -- "一键转换" --> D
```

## 时序图 · mermaid-sequence

```mermaid
sequenceDiagram
    autonumber
    actor 用户
    participant 界面 as Crisp Sketch 画板
    participant 存储 as Markdown 源码

    用户->>界面: 拖拽积木 / 手绘批注 / 拉出连线
    activate 界面
    界面->>存储: 原子写入 @item / @stroke / @arrow
    Note over 界面,存储: 锁定视口不跳动 · 全程支持 Cmd+Z 撤销
    存储-->>界面: 纯文本保存完成
    deactivate 界面
    界面-->>用户: 实时渲染低饱和手绘效果
```

## 时间线 · sketch-timeline

### 周六 · 老街与看展

```sketch-timeline
flag mint | 10:00–10:30 | 湖城站寄存行李 · 公交 20 分
clock mint | 11:00–12:00 | 老街小馆午餐 · 步行 10 分
clock mint | 13:00–14:30 | 城市展馆 · 步行 15 分
next mint | 15:00–16:00 | 民宿入住 · 傍晚自由活动
```

### 周日 · 沿湖慢走

```sketch-timeline
clock blue | 09:00–09:30 | 退房寄存行李 · 公交 15 分
clock blue | 10:00–11:30 | 湖岸环线 · 雨天改室内展馆
clock blue | 12:00–13:00 | 老街简餐 · 取行李后公交约 30 分
flag blue | 14:00–15:00 | 湖城站候车 · 留足进站时间
```

## 交通房卡 · sketch-transit

```sketch-transit
type: rail
title: 去程 · 示例
date: 周六
from: 南城站
from-sub: 08:30
to: 湖城站
to-sub: 10:00
duration: 90 分
```

## 旅行账本 · sketch-budget

```sketch-budget
title: 两人合计 · 估算
base: CNY
budget: 1200
[ ] 交通 | blue | 两人往返 | 400 CNY
[ ] 住宿 | wheat | 双人间一晚 | 320 CNY
[ ] 餐饮 | mint | 两天餐费 | 240 CNY
[ ] 市内 | lilac | 公交与门票 | 100 CNY
```

## 打包清单 · sketch-packing

```sketch-packing
title: 行前打包
cols: 2
--- 随身 | blue
[ ] 身份证件
[ ] 充电线
--- 沿湖 | mint
[ ] 折叠伞
[ ] 防滑鞋
```

## 路线地图 · sketch-map

```sketch-map
mode: real
title: 杭州西湖 · 站点顺序
--- 周六 | mint
断桥 | 30.259, 120.150 | 景点 | 09:00 | 沿白堤向西
孤山 | 30.252, 120.140 | 景点 | 10:00 | 小憩
曲院风荷 | 30.248, 120.127 | 公园 | 11:30 | 午餐
```

## 排期轨 · sketch-gantt

```sketch-gantt
style: vellum
title: 新版阅读页 · 四周计划
cols: 第 1 周, 第 2 周, 第 3 周, 第 4 周
today: 2.2
--- 设计
访谈 | 1..1.9 | 100 | mint | 已完成
交互验证 | 1.6..2.9 | 50 | blue | 试用中
--- 开发与验收
移动适配 | 2.6..4 | 0 | lilac | 待开始
交付 | 4 | 0 | wheat | * 验收
```

## 柱状图 · sketch-bar

```sketch-bar
title: 资料来源
subtitle: 本周 · 共 12 份
unit: 份
产品文档: 6 mint
用户访谈: 4 blue
研究论文: 2 wheat
```

## 折线图 · sketch-line

```sketch-line
title: 近四周离线编辑
unit: 次
color: mint
第1周: 12
第2周: 18
第3周: 15
第4周: 25
```

## 华夫矩阵 · sketch-waffle

```sketch-waffle
title: 70 次离线编辑的场景
subtitle: 按主要使用场景归类
cols: 10
unit: 次
出差: 42 blue
通勤: 21 mint
其他: 7 wheat
```

## 热力打卡 · sketch-heatmap

```sketch-heatmap
title: 四周阅读 · 每格一天
cols: 7
theme: mint
labels: 休息, 15 分, 30 分, 45 分, 60 分以上
data: 2 1 3 0 1 4 3 | 3 1 2 0 3 4 1 | 2 0 1 2 1 3 4 | 3 4 3 1 2 4 3
```

## 雷达图 · sketch-radar

```sketch-radar
title: 两个版本的使用体验
series: 旧版,新版
max: 10
检索: 6,9
离线: 8,9
兼容: 6,7
排版: 5,8
导出: 7,8
```

## 四象限 · sketch-quadrant

```sketch-quadrant
title: 工作台优化顺序
subtitle: 越往右越容易实现，越往上越有价值
tr: 先做
tl: 立项
bl: 暂缓
br: 有空再做
日期切换: 76, 78 mint *
本地搜索: 29, 64 blue
插画换肤: 24, 23 lilac
调整留白: 70, 31 wheat
```

## 评分槽 · sketch-meter

```sketch-meter
title: 编辑体验 · 10 分制
max: 10
启动速度: 8 blue
离线编辑: 9 mint
导出能力: 7 wheat
```

## 对比卡 · sketch-vs

```sketch-vs
left-title: 湖岸慢走
left: 晴天沿湖步行 1.8 公里，中途可在湖心亭休息。
right-title: 城市展馆
right: 雨天改走室内路线，提前预约上午场。
```

## 表格 · sketch-table

```sketch-table
title: 三人团队 · 同一月付口径
产品 | 月费 | 离线编辑 | 迁移限制
青禾 | 78 元 | 支持 | 附件需另存
轻舟 | 60 元 | 不支持 | 可整库导出
山岚 | 108 元 | 支持 | 导出格式受限
```

## 卡片网格 · sketch-grid

```sketch-grid
cols: 2
- 2 天 1 晚 | 双人 | blue | 全程步行与公交
- 530 元/人 | 含往返 | mint | 不含购物及临时加项
```

## 标注卡 · sketch-callout

```sketch-callout
type: warning
title: 暂缓迁移的条件
body: 如重连丢失内容或附件不能批量取回，先保留原库。
```

## 链路条 · sketch-flow

```sketch-flow
离线编辑 | blue
双端重连 | default
检查冲突 | coral
导出复核 | mint
```

## 折叠块 · sketch-details

```sketch-details
title: 数据口径与局限
open: false
body: 把同一次离线会话中的多次保存合并，按主要场景归一类。样本限本团队，不能推出全行业趋势。
```

## 文字积木 · sketch-text

```sketch-text
### 湖边的周末

**周六先看展，周日沿湖走。** 返程前留出一小时取行李，若下雨就改去室内展馆。
```

## 便签 · sketch-sticky

```sketch-sticky
title: 周六出门前
badge: 提醒
color: amber
body: 带上借书证和折叠伞，十点前到车站。
```

## 书摘卡 · sketch-excerpt

```sketch-excerpt
text: 行至水穷处，坐看云起时。
author: 王维《终南别业》
```

## 折角便签 · sketch-dogear

```sketch-dogear
title: 回来再看
body: 比较晴天、雨天两套路线，把都能去的地方留在第一天。
```

## 记忆卡 · sketch-flip

```sketch-flip
front-label: 问题
front: 主动回忆和重新阅读有什么区别？
back-label: 答案
back: 先合上书，凭记忆讲出刚读的内容，再翻开核对遗漏。
```

## 对话气泡 · sketch-chat

```sketch-chat
L | 主持人 | 读完这章，哪个方法最容易试？
R | 记录员 | 先关上书写三个问题，第二天再答一遍。
```

## 印章 · sketch-stamp

```sketch-stamp
已复核 | mint
待确认 | coral
归档 | blue
```

## 徽章 · sketch-badges

```sketch-badges
旅行 | blue
已预订 | mint
需预约 | coral
雨天备选 | amber
室内 | lilac
```

## 票根 · sketch-ticket

```sketch-ticket
style: poster
tag: READING PASS
date: 05.18
title: 周末共读 · 城市与河流
desc: 每人带来一页关于故乡的文字。
meta: 地点: 湖畔书屋 | 时间: 14:00
no: NO. 07
stamp: 读书会
color: mint
```

## 导图 · sketch-mindmap

```sketch-mindmap
周末阅读会
  选书
    散文
    科普
  活动
    共读
    讨论
  分工
    主持
    记录
```

## 灵感墙 · sketch-board

```sketch-board
cols: 3
- 出发前 | wheat | 把周末路线下载到手机，先确认展馆是否开放。
- 路上 | mint | 每个地方只拍一张能代表它的照片。
- 回家后 | lilac | 选三张照片，写一段两百字的旅行笔记。
```

## 快捷键 · sketch-keys

```sketch-keys
title: 笔记常用操作 · macOS
⌘ + P | 打开命令面板 | blue | 命令
⌘ + E | 切换阅读与编辑 | mint | 视图
⌘ + F | 在当前笔记中查找 | lilac | 搜索
```

## 飞轮 · sketch-cycle

```sketch-cycle
center: 学习飞轮
sub: 每周复盘
01 · 读一章
02 · 做一题
03 · 讲给别人
04 · 补齐盲点
```

## 黑胶卡 · sketch-vinyl

```sketch-vinyl
side: SIDE A
cover: 夜航
ep: EP.07
title: 夜航 · 城市里的声音
status: 已听
quote: 清晨第一班电车经过，整条街才慢慢醒来。
meta: 声音日记 · 26 分钟
color: blue
```

## 信封 · sketch-envelope

```sketch-envelope
style: wax
to: 一个月后的自己
from: 窗边书桌
date: 05.18
seal: 启
color: coral
---
这周试着把手机留在书房外，每晚读完十页再睡。

一个月后，再看看哪本书最值得送给朋友。
```

## 番茄钟 · sketch-timer

```sketch-timer
style: braun
title: 整理读书笔记
subtitle: 记下三个可以实践的想法
presets: 25, 15, 5
minutes: 25
rounds: 4
done: 0
color: coral
```

## 相框 · sketch-polaroid

```sketch-polaroid
style: washi
tape: blue
-  | 晨雾里的栈桥 | 05.18 | 清晨 · 湖畔
-  | 傍晚的旧书店 | 05.19 | 暮色 · 老街
```

## 并排双栏 · sketch-row

```sketch-row
cols: 2
=== sketch-line
title: 近四周离线编辑
unit: 次
color: mint
第1周: 12
第2周: 18
第3周: 15
第4周: 25
=== sketch-waffle
title: 70 次离线编辑的场景
cols: 10
unit: 次
出差: 42 blue
通勤: 21 mint
其他: 7 wheat
```

## 自由画板 · sketch-canvas

```sketch-canvas
height: 308
bg: dots
@zone id=z1 x=12 y=12 w=252 h=278 color=blue title="出发前"
@item id=a lang=sketch-sticky x=28 y=60 w=220
title: 提前预约
body: 确认周六展馆的开放时段。
color: mint
@item id=b lang=sketch-dogear x=360 y=60 w=226
title: 老街集合
body: 10:00 在钟楼下碰面，步行去看展。
@arrow from=a to=b color=mint text="确认后"
@label id=n1 x=50 y=214 style=tape color=coral text="记得带证件"
@label id=n2 x=386 y=214 style=pill color=blue text="备选 · 湖边书屋"
```

## HTML 块 · sketch-html

```sketch-html
<details open>
<summary>阅读会补充材料</summary>
<p>请带一本喜欢的书，提前选好<mark>最想分享的一页</mark>。</p>
</details>
```

## 双线趋势图 · sketch-dual-line

```sketch-dual-line
title: 线上与门店销售额
unit: 万元
series: 线上, 门店
1月: 28, 16
2月: 46, 31
3月: 39, 25
4月: 64, 45
5月: 58, 37
6月: 83, 55
7月: 92, 69
```

## 环形图 · sketch-donut

```sketch-donut
title: 各渠道订单构成
unit: 单
官网: 576
小程序: 358
门店: 218
其他: 128
```

## 分组柱状图 · sketch-grouped-bar

```sketch-grouped-bar
title: 各季度课程销量
unit: 份
series: 基础课, 进阶课
一季度: 62, 40
二季度: 84, 61
三季度: 72, 50
四季度: 104, 84
```

## 瀑布图 · sketch-waterfall

```sketch-waterfall
title: 会员人数变动
unit: 人
月初: 420
新购: 185
到期: -104
回流: 132
退款: -47
```

## 转化漏斗图 · sketch-funnel

```sketch-funnel
title: 从浏览到付费
subtitle: 同一批访客 · 7 天内
unit: 人
浏览: 8000
详情: 5360
加购: 3280
下单: 1840
付费: 1280
```

## 气泡图 · sketch-bubble

```sketch-bubble
title: 广告投入与收入
series: 投入（万元）, 收入（万元）, 订单（单）
春日: 12, 18, 84
夏季: 20, 48, 150
首发: 27, 29, 105
专题: 38, 62, 88
会员: 45, 42, 180
开学: 51, 76, 235
周末: 64, 66, 119
年末: 70, 84, 108
```

## 哑铃图 · sketch-dumbbell

```sketch-dumbbell
title: 改版前后的满意度
subtitle: 满分 100 分
unit: 分
series: 改版前, 改版后
导航: 52, 89
搜索: 63, 84
结算: 72, 93
客服: 58, 80
售后: 76, 68
```

## 堆叠面积图 · sketch-stacked-area

```sketch-stacked-area
title: 不同来源的访问量
unit: 千次
series: 搜索, 推荐, 直接访问
1月: 18, 12, 8
2月: 26, 19, 11
3月: 24, 14, 12
4月: 32, 20, 14
5月: 31, 26, 15
6月: 38, 29, 17
7月: 47, 31, 20
```

## 矩形树图 · sketch-treemap

```sketch-treemap
title: 项目工时分配
unit: 小时
研发: 144
设计: 92
测试: 68
调研: 52
运营: 44
```

## 子弹图 · sketch-bullet

```sketch-bullet
title: 各组实际交付与目标
unit: 件
series: 实际, 目标
一组: 84, 75
二组: 63, 85
三组: 96, 90
四组: 58, 76
五组: 75, 70
```

## 区间带图 · sketch-band

```sketch-band
title: 一周气温变化
unit: °C
series: 最低, 均温, 最高
周一: 18, 22, 26
周二: 20, 25, 30
周三: 22, 28, 33
周四: 19, 24, 29
周五: 15, 21, 25
周六: 17, 22, 27
周日: 21, 26, 32
```

## 箱线图 · sketch-boxplot

```sketch-boxplot
title: 各环节耗时分布
subtitle: 每环节 20 次 · 须线为最小值和最大值
unit: 分钟
准备: 4, 12, 17, 24, 36
讲解: 12, 24, 33, 42, 55
演练: 8, 18, 27, 35, 48
答疑: 3, 9, 13, 18, 24
```

## 请求链路图 · sketch-trace

```sketch-trace
title: POST /checkout
subtitle: 单次请求 · 186 ms
checkout | 0 | 0 | 186 | 200
auth | 1 | 2 | 14 | OK
inventory | 1 | 18 | 94 | 200
Redis GET | 2 | 19 | 4 | MISS
SQL SELECT | 2 | 24 | 85 | SLOW
payment #1 | 1 | 114 | 27 | RETRY
payment #2 | 1 | 146 | 30 | OK
emit event | 1 | 177 | 6 | ASYNC
```

## 压测曲线 · sketch-loadcurve

```sketch-loadcurve
title: 结算接口压测
subtitle: 4 个实例 · 预热 5 分钟 · 每档 3 分钟
sla: 150
zones: 620, 830
100 | 20 | 41 | 0.1
250 | 25 | 55 | 0.1
400 | 31 | 74 | 0.2
550 | 40 | 95 | 0.2
620 | 49 | 126 | 0.3
700 | 63 | 168 | 0.6
830 | 92 | 295 | 1.8
950 | 131 | 478 | 4.2
1100 | 207 | 824 | 9.1
```

## 事故复盘图 · sketch-postmortem

```sketch-postmortem
title: 结算服务异常
subtitle: UTC+8 · 每 3 分钟采样
window: 14:08, 14:19
event: 14:08 | 发布
event: 14:16 | 回滚
event: 14:19 | 恢复
14:00 | 470 | 86 | 0.1 | 49
14:03 | 485 | 91 | 0.1 | 52
14:06 | 495 | 96 | 0.2 | 54
14:09 | 530 | 375 | 2.8 | 76
14:12 | 545 | 890 | 11.7 | 94
14:15 | 520 | 1490 | 22.4 | 100
14:18 | 510 | 460 | 6.1 | 81
14:21 | 505 | 118 | 0.3 | 59
14:24 | 490 | 95 | 0.1 | 54
14:27 | 480 | 92 | 0.1 | 51
14:30 | 475 | 88 | 0.1 | 50
```

## 堆叠柱线组合图 · sketch-combo

```sketch-combo
title: 各季度收入与环比
subtitle: 以三类业务合计计算环比
series: 基础, 团队, 定制, 环比
unit: 万元
25Q3 | 42 | 28 | 12 | -
25Q4 | 48 | 34 | 16 | 19.5
26Q1 | 54 | 41 | 19 | 16.3
26Q2 | 61 | 49 | 25 | 18.4
26Q3 | 68 | 58 | 31 | 16.3
26Q4 | 76 | 69 | 41 | 18.5
```

## 交互实验（仅聊天） · sketch-live

拖动滑块，查看每天阅读量对一周总页数的影响。按每天 10 页计算，一周共 70 页。

```sketch-live
<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>一周阅读量</title>
<style>
body{margin:12px;font:15px/1.6 system-ui;color:#213447;--accent:#317a64}
html[data-theme=dark] body{color:#ecf0f6;--accent:#85cfb8}
label{display:flex;justify-content:space-between}
output{font-weight:650;color:var(--accent)}
input{display:block;width:100%;margin:0;height:44px;accent-color:var(--accent)}
</style>
</head>
<body>
<label for="pages">每天阅读量 <output id="daily" for="pages"></output></label>
<input id="pages" type="range" min="1" max="50" value="10">
<output id="week" for="pages"></output>
<script>
const pages = document.getElementById('pages')
function update() {
  const count = Number(pages.value)
  const total = '一周共 ' + count * 7 + ' 页'
  document.getElementById('daily').value = count + ' 页'
  document.getElementById('week').value = total
  window.crispLive?.report('每天 ' + count + ' 页，' + total)
}
pages.addEventListener('input', update)
update()
</script>
</body>
</html>
```

若用户明确提供或已核实 NAS 登记的作品 ID，可将围栏内全部 HTML 换成一行 `@asset: 资源ID`。不要填写路径、网址或猜测的 ID。
