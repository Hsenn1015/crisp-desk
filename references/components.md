# Crisp Desk · 41 种通用组件与聊天专用 Live

下列内容仅供排版演练，示例数据为虚构。查找对应的组件名，按实际信息替换字段。完整输出围栏，不能把多份示例的字段混在一起。

## 按场景选组件

先回答读者的问题，再选能补充信息的组件。下表省略 `sketch-` 前缀，Mermaid 使用 `mermaid` 围栏。只有一句结论时直接写正文。

| 场景 | 推荐组合 | 怎么用 |
| --- | --- | --- |
| 市场调研 | grid、bar、line、details | 先给关键数字，再比较同单位的价格和按日期排列的趋势。来源编号贴近结论，统计口径放进折叠块。 |
| 经营复盘 | line、waffle、callout | 趋势看变化，构成看份额。分组要互斥，百分数合计为 100，异常原因保持展开。 |
| 选型与购买 | vs、table、meter、radar | 两个方案看差异，多个方案按约束列表。只有评分标准明确时才打分或画雷达图。 |
| 行程与换乘 | timeline、transit、map、flow | 每天一个日期标题紧跟一条时间线。确认的班次用交通卡，有坐标才画地图，只有顺序时用路线条。 |
| 出行准备 | packing、budget | 待办可勾选，费用分预估和已付，注明人数与币种。 |
| 项目排期 | gantt、quadrant、badges | 跨期任务看甘特图，取舍看两个有依据的维度，阶段状态用文字徽章。 |
| 故障排查与系统设计 | timeline、flow、Mermaid | 事件按时间排列。直线步骤用流程条，分支用 flowchart，多方请求用 sequenceDiagram。 |
| 学习与复习 | mindmap、flip、chat、keys | 先画概念层级，再用翻面卡自测。对话演练用气泡，操作组合用快捷键卡。 |
| 练习与习惯 | timer、heatmap、cycle | 专注一次用计时器，按天回顾用热力图，重复机制用循环图。 |
| 阅读与纪念 | excerpt、ticket、vinyl、polaroid、envelope | 摘录保留出处。按内容选择票根、唱片、相框或信封，避免同一段内容重复展示。 |
| 灵感与提醒 | board、sticky、dogear、stamp | 先按主题整理想法，单条提醒用便签或折角，印章只标已经确认的结果。 |
| 混合排版 | row、text、canvas、html | 两个短块用双栏，栏内说明用文字积木。只有位置或连线传递信息时才用画板。简单补充结构可用受限 HTML。 |

### 两张图怎么放

- **各有结论**时，依次写同级小标题、第一张图、同级小标题、第二张图。例如“各平台单价”下放柱状图，“用户增长”下放折线图。T3 和 Hermes 离线报告会按正文实际宽度排版，达到 880 像素时并排，窄屏按原顺序堆叠。支持二至四级标题下的 bar、line、waffle，第二项也可以是最多四步的 timeline。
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
