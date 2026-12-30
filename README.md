# Crisp Desk

在手机和电脑上与自己的 Hermes 聊天。让它把四周的阅读记录画成折线图、把行程排成时间线，或者边聊边做一张可复用的交互卡片。喜欢的回复可以导出成 Markdown，在 [Obsidian Crisp Sketch](https://github.com/Hsenn1015/obsidian-crisp-sketch) 里继续编辑。

**[下载最新源码 ZIP](https://github.com/Hsenn1015/crisp-desk/archive/refs/heads/main.zip)** · [已发布版本](https://github.com/Hsenn1015/crisp-desk/releases/latest) · [接入 Hermes 聊天](chat/README.md) · [只装报告技能](docs/组件与投递.md) · [配套 Obsidian 主题和插件](https://github.com/Hsenn1015/obsidian-crisp-sketch#安装)

![Crisp Desk 中的四周阅读月报，包含每周阅读量、打卡日历和共读会票根](docs/images/overview.png)

图中使用虚构数据。[查看这份月报的 Markdown](examples/阅读月报.md) 可以直接看到组件和并排布局的写法。

## 一句话安装或升级 Crisp

把下面这句话发给能操作你电脑或服务器的 Agent。T3 Code 可以在对话里直接显示回复和卡片，Hermes 还可以生成独立的 HTML 报告。打开新生成的卡片，拖动边缘调大小，点铅笔改内容，关闭前复制或导出 Markdown。

```text
请按 https://github.com/Hsenn1015/crisp-desk/blob/main/INSTALL.md 从最新 main 给我正在使用的入口安装 Crisp，已有安装先备份再升级。让 T3 默认渲染整篇回复，让 Hermes 默认用 Crisp 写调研报告。用离线示例检查报告排版、图表、编辑和导出。
```

**只更新已有安装**，复制这一句即可。

```text
请按 https://github.com/Hsenn1015/crisp-desk/blob/main/INSTALL.md 从最新 main 只升级已安装的 Crisp 入口。保留配置、链接和自定义内容，共享目录只更新一次。离线验证新版报告字号、章节跳转、压测曲线和箱线图，告诉我源码版本、各入口的验证结果和备份位置。
```

[安装与离线升级](INSTALL.md) · [各入口升级命令](INSTALL.md#升级已有安装) · [T3 设置](docs/t3.md) · [按场景选组件](references/components.md#按场景选组件) · [示例行程](examples/周末试用.md)

**全局阅读样式**　在 Mac 本机的 T3 对话中说「打开 Crisp 全局样式」，或[添加「Aa 全局样式」项目按钮](docs/t3.md#调整阅读样式)，从右侧面板调整字号、行距和报告排版。保存后，本机新生成的 Crisp T3 回复沿用设置。正文和卡片默认均为 14 像素，行距 1.7 倍。长报告默认开启章节跳转。[验证新版与自动选图](INSTALL.md#验证新版与自动选图)

新回复右上角的「样式」可以调整正文、卡片字号和行距。调研报告中，[连续两组小标题和短图](references/components.md#两张图怎么放)在正文宽度达到 880 像素时自动并排，窄屏按原顺序阅读。

请用 `main` 源码获取这些功能。旧版 Release 保留原有功能，已生成的 HTML 需用原 Markdown 重新渲染。T3 需要支持 HTML 工具，独立报告需要已有的 Hermes。两种用法均无需搭建网页聊天服务。

## 选一种用法开始

| 想做什么 | 需要准备 | 去哪里操作 |
| --- | --- | --- |
| 预览 57 种组件 | Python 3 和浏览器 | 在最新 main 源码根目录运行 `python3 -B tests/gallery.py`，打开输出路径，选择「数据图表」试用新图，切换手机宽度或查看源码 |
| 让 T3 Code 自动排版回复 | Python 3 和支持 HTML 工具的 T3 会话 | [按当前 Agent 安装，含 Hermes ACP](INSTALL.md) |
| 用手机和电脑与 Hermes 聊天 | 运行 Hermes 的 Linux 主机、Python 3.11+、用户级 systemd | 用完整源码，按[安装和配对指南](chat/README.md)启动网关渠道与网页服务 |
| 在原来的 Hermes 会话收报告 | 已能对话的 Hermes、Python 3 | 在网关主机用 [main 源码安装报告技能](docs/组件与投递.md#给-hermes-安装技能) |
| 让其他 Agent 生成同样的卡片报告 | Python 3、UTF-8 Markdown | 把正文交给[投递脚本](docs/组件与投递.md#从命令行或其他-agent-投递) |
| 只在 Obsidian 中写卡片 | Obsidian 1.5.0+ | 直接安装 [Crisp Sketch Charts 插件和主题](https://github.com/Hsenn1015/obsidian-crisp-sketch)，无需部署聊天服务 |

Crisp Desk、T3 和 Hermes 报告可使用 **57 种组件**。其中 39 种 Sketch 组件和 2 种 Mermaid 图解可与 Obsidian 对照，另有 12 种[数据图表](references/components.md#12-种数据图表怎么选)和 4 种[工程与汇报图表](references/components.md#工程评审和复盘怎么选图)。原版 Obsidian 插件直接阅读时建议用前 41 种或附 SVG。双向聊天目前接入 Hermes。其他 Agent 可以输出独立报告或投递到收件箱。

## 选一张图

| 想回答的问题 | 可用图表 |
| --- | --- |
| 两组指标如何变化，日内波动有多大 | 双线趋势图、区间带图、堆叠面积图 |
| 哪个组进步最多，实际与目标差多少 | 分组柱状图、哑铃图、子弹图 |
| 订单来自哪里，哪个阶段流失最多 | 环形图、矩形树图、转化漏斗图 |
| 期末如何计算，变量有何关系，耗时如何分布 | 瀑布图、气泡图、箱线图 |
| 架构评审中哪段调用最慢，哪个版本尾延迟较高 | 请求链路图、原始样本箱线图 |
| 多大负载下首次超标，回滚后哪些指标恢复了 | 压测曲线、事故复盘图 |
| 季度增量来自哪里，环比多少 | 堆叠柱线组合图 |

[选图和字段顺序](references/components.md#12-种数据图表怎么选) · [工程复盘范例](examples/工程复盘.md) · [16 个可复制示例](references/components.md#双线趋势图--sketch-dual-line) · [带来源和五数概括的调研示例](references/research.md)

## 获取源码并离线试用

用 Git 克隆，或[下载 main 分支 ZIP](https://github.com/Hsenn1015/crisp-desk/archive/refs/heads/main.zip) 并解压到 `crisp-desk-main`。要部署聊天服务，在运行 Hermes 的主机上获取源码。只看效果时可以在自己的电脑上操作。

```sh
git clone https://github.com/Hsenn1015/crisp-desk.git
cd crisp-desk
```

以下命令从同时包含 `install.py`、`chat/`、`examples/` 的项目根目录执行。预览不需要模型、账号、Obsidian 或额外的 Python 包。

```sh
python3 tests/gallery.py
```

用浏览器打开终端打印的 `交付/全部组件预览.html`。也可以试着生成上图里的单篇月报。以下示例使用临时目录，保留原有收件箱。

```sh
HERMES_HOME="$(mktemp -d)" python3 scripts/publish.py report < examples/阅读月报.md
```

打开输出中 `MEDIA:` 后面的 HTML 文件。它只包含这份报告。以上命令适用于 macOS 和 Linux，在 Windows 上可直接下载离线预览文件。

## 完整聊天怎么接入

**这是给一个人多台设备使用的自托管服务。** 一套部署共用同一个 Hermes 身份和工具权限。给朋友分享本仓库，让每个人使用自己的实例。不要分享登录地址、配对码、密钥或数据库。

1. **准备主机**　先确认在 Linux 上运行 `hermes` 能正常对话，找准网关的账户和配置目录。[检查环境](chat/README.md#1-先确认-hermes-可以独立工作)
2. **安装程序**　为网页单独建 Python 虚拟环境。安装脚本同时放置网页、渠道插件和技能。[安装步骤](chat/README.md#2-安装网页插件和技能)
3. **启用渠道**　按指南配置固定的渠道用户标识，启用 `crispdesk` 插件，启动网关和网页服务。检查两个服务和渠道套接字。[启用与检查](chat/README.md#3-让网关加载渠道)
4. **先在电脑试聊**　首次只监听 `127.0.0.1:8417`。远程主机可用 SSH 转发。发送 `/status`，再发一组数据和一次追问。[验收方法](chat/README.md#4-发出第一条消息)
5. **最后连接手机**　用 Tailscale 私网配对，或为独立的 Cloudflare Access 入口配置邮箱登录。[手机与电脑接入](chat/README.md#5-手机和电脑一起用)

只运行 `python3 install.py` 或 `python3 Crisp-Desk.pyz` 会安装报告技能。需要网页聊天时请完成上面五步。默认入口信任本机来源，**不要将它直接转发到公网**。

## 把回复放进 Obsidian

1. 按 [Obsidian 项目安装说明](https://github.com/Hsenn1015/obsidian-crisp-sketch#安装)启用 **Crisp Sketch Charts**。可同时启用 **Crisp Sketch** 主题调整配色、排版和 Mermaid 大小。
2. 先下载或复制[阅读月报样例](examples/阅读月报.md)的 Markdown 源码，保存到笔记库普通目录。切换到阅读视图，应看到折线图、阅读日历和票根。
3. 在 Crisp Desk 中点已完成回复旁的「··· → 下载 .md」。改过卡片时默认导出编辑版，也可以先点「查看 Hermes 原文」。要保留整段对话，用聊天右上角「··· → 下载整段对话」。
4. 把下载的 `.md` 文件放入笔记库。若只要一张卡片，点「复制」，把包含开头和结尾三个反引号的完整代码块粘到目标笔记。

两边通过 Markdown 交换内容，修改导出的笔记不会回写聊天。导出时保留所需图片文件。两端布局和交互可能不同，例如 Desk 的地图是离线示意。Mermaid 支持常用语法子集。`sketch-live`、`sketch-draft` 和自定义 `sketch-x-*` 交互只在 Desk 聊天中运行，想存入笔记可请 Hermes 改用内置组件。

## 在聊天里做自己的组件

在已配对的私网浏览器中，新建聊天，直接告诉 Hermes 你的需求。

> 帮我做个可以收藏的阅读进度环。示例书《山间来信》共 240 页，已读 90 页。拖动滑块，环上的百分比和剩余页数要一起变。

点「预览」，再点「继续调整」说“加一个每天阅读页数，告诉我还要读几天”。可勾选「自动预览新版」跟进本轮的完整回复。试填只影响预览，点击「收藏为组件」才安装原模板。只运行你信任的交互内容。

![手机宽度下的阅读进度环草稿](docs/images/reading.png)

在「··· → 组件管理」点「带入聊天」，换一本书的数据试试。也可以导入[阅读进度](examples/阅读进度.json)或[出行备忘](examples/出行备忘.json)。[查看自定义组件格式](docs/组件与投递.md#在聊天中创建和收藏)

## 一条消息怎么走

1. 浏览器把问题发给自己的[聊天服务](chat/server.py)。服务在服务器本地 SQLite 保存聊天，按会话区分上下文。
2. [网关渠道插件](chat/crispdesk/adapter.py)通过同一 Linux 账户的 Unix 套接字接收请求，交给 Hermes 处理。模型、记忆与工具权限来自该实例。模型请求按 Hermes 配置发往对应服务。
3. Hermes 根据[渠道提示](chat/crispdesk/instructions.py)和[技能](SKILL.md)返回 Markdown。[阅读器](assets/reader.js)把代码块转换成卡片。编辑和保存的交互进度与原文分开存放。
4. 单独的[投递脚本](scripts/publish.py)生成附件或收件箱内容，独立于聊天数据库。网页聊天无需通过 SSH 同步消息。

### 编辑 Hermes 的离线报告

用浏览器打开新生成的 HTML 附件或重新同步的离线收件箱。悬停卡片或点「编辑」，拖动边缘调尺寸，点铅笔修改字段、源码和外观。预览后点「应用」。预算金额、支付状态和清单也可以直接点。点「撤销」可逐步回退。

「Markdown」显示当前编辑版。切换视图或信件时，每封信的修改分别保留在当前页面。**刷新或关闭前请点「导出 .md」**，离线编辑不会改写 NAS 上的原始消息。T3 内嵌回复用「复制 Markdown」带回修改，详见[编辑和保存](docs/t3.md#保存为-markdown)。

## 继续了解

- [安装、网络、手机配对、升级和故障定位](chat/README.md)
- [组件写法和完整示例](references/components.md) · [调研](references/research.md) · [旅行](references/travel.md)
- [开发、测试与分发](docs/维护与分发.md)

Phosphor Icons 的许可声明保留在[聊天页面](chat/static/index.html)和[旅行组件](assets/travel.js)内。项目自身尚未指定开源许可证。
