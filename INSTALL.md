# 安装或升级 Crisp

把下面这句话发给能操作目标电脑或服务器的 Agent。需要 Python 3，以及已经能对话的 T3 Code 或 Hermes。示例使用虚构数据。

```text
请按 https://github.com/Hsenn1015/crisp-desk/blob/main/INSTALL.md 从最新 main 安装或升级 Crisp，只配置我在用的入口，先备份现有配置，让 T3 默认渲染整篇回复、Hermes 默认用 Crisp 生成调研报告，并用离线示例验证字号、双图布局、编辑和导出。
```

**只更新已装好的 Crisp**　把下面这句话发给 Agent。使用离线包时把 ZIP 一并交给它。

```text
请按所附 Crisp 更新包的 INSTALL.md 升级我已安装的入口。没有附件时按 https://github.com/Hsenn1015/crisp-desk/blob/main/INSTALL.md 使用最新 main。保留配置、链接和自定义内容，离线验收后告知更新结果和备份位置。
```

## 选择入口

先确认用户实际使用的 Agent、运行主机、账户和配置目录。多个环境不明确时让用户选。只安装正在使用的入口，可同时选多个。远程运行时在对应主机上操作。安装前检查脚本范围，备份要改的配置，保留其他插件和技能。只用本地示例验证，不发送真实消息。缺少工具或权限时说明哪些步骤还没完成。

- T3 中主要用 Codex、Claude、Gemini 等支持 HTML 工具的 Agent，按第一节。
- T3 中选择 Hermes Agent（本地命令型 ACP），按第二节。Hermes 在本机或远程主机都可以，安装位置以 T3 服务所在环境为准。
- 在已有 Hermes 渠道接收独立的可编辑 HTML 报告，按第三节。两种 Hermes 用法可以同时安装。无需部署网页聊天服务或绑定其他人的 NAS。

有更新包时直接解压，进入含 `INSTALL.md` 的目录，跳过下载。否则在新目录获取最新 `main` 源码，或解压 [main ZIP](https://github.com/Hsenn1015/crisp-desk/archive/refs/heads/main.zip)。旧版 Release 不包含本次更新。以下命令从项目根目录运行。**已装过的入口先看[升级已有安装](#升级已有安装)**，新入口按下方对应章节安装。

```sh
git clone --depth 1 --branch main https://github.com/Hsenn1015/crisp-desk.git
cd crisp-desk
```

## 1. T3 普通 Agent

按 [T3 指南](docs/t3.md) 确认技能和个人指令位置，选择当前 Agent 的技能目录。以 Codex 为例。

```sh
python3 -B scripts/install_t3.py "$HOME/.codex/skills"
```

需要自动排版时，先验证本地生成，备份个人指令，再按指南第三步追加只对 T3 会话有效的规则。已配置过就不要重复追加。已有同名技能先对比，保留用户改动，不要直接覆盖。停用时只移除新加的规则。

## 2. T3 中使用 Hermes

适用于 macOS 或 Linux，T3 已经能用本地命令启动 Hermes ACP。先在当前 T3 环境核对 Hermes 实例，确保其原始命令以绝对路径指向正确的 Hermes，参数含有独立的 acp。不要修改全局 hermes 二进制或网关。T3 需要提供 T3CODE_THREAD_ID、T3_ACP_MCP_NODE 和 html_preview / html_render。若只想用独立报告，直接看第三节。

```sh
python3 -B scripts/install_t3.py "$HOME/.local/share/crisp-hermes" --hermes
python3 -c 'import sys; print(sys.executable)'
```

记录打印的技能目录和 Python 3 绝对路径。确认技能目录有 scripts/hermes_t3.py。若已有同名目录，先对比和备份，保留自定义内容。把 T3 里这个 Hermes 实例的原命令和参数保存到本机，配置文件请先备份，保持私密。优先用 T3 的 Provider 设置页面，只改该 Hermes 实例。

- commandPath 设为上面打印的 Python 3 绝对路径。
- commandArgs 依次放入 `-IB`、技能目录下 `scripts/hermes_t3.py` 的绝对路径、原 Hermes 可执行文件的绝对路径、原来的全部参数。每个参数各占一项，保持顺序，不要重复 acp。只接受可信的本地可执行文件。不要把访问令牌填进参数。
- 例如原命令是 `/opt/bin/hermes acp`，Python 是 `/usr/bin/python3`，技能装在 `/home/demo/.local/share/crisp-hermes/crisp-t3`。参数数组应为 `["-IB", "/home/demo/.local/share/crisp-hermes/crisp-t3/scripts/hermes_t3.py", "/opt/bin/hermes", "acp"]`。替换示例路径。勿覆盖其他 Provider 或工作目录。
- 已由其他适配器代理、使用非命令型 Provider、无法安全确认原始参数时，先说明情况。不要套用示例。恢复时将同一个实例的命令和参数还原，确认原有对话能正常使用后再移除新安装文件。

此脚本转交请求和工具调用，仅处理最终文本。纯文本要求、斜杠命令、附件和取消按原样返回。HTML 工具不可用时保留原始回复。此模式不需要修改 Hermes 的 SOUL 或记忆文件。若也要让 Hermes 熟悉组件语法，请装第三节的报告技能。

## 3. 独立的 Hermes HTML 报告

在实际运行 Hermes 的机器和账户下确认它能正常工作，按[技能安装说明](docs/组件与投递.md)核对 `HERMES_HOME`。初次安装运行以下命令。

```sh
python3 -B install.py
hermes skills list
```

确认技能列表中出现 `crisp-desk`。安装器会在临时目录检查投递，保留 Hermes 的现有配置。希望调研自动使用 Crisp 时，在该实例实际加载的个人指令中补充下面这条规则。已有同等规则就跳过，若旧报告规则冲突，先确认用户要保留的行为。

> 写调研报告时默认使用 crisp-desk，先查 references/components.md 的「按场景选组件」，保留来源和数据口径。用户指定其他格式时按其要求执行。仅在用户要求投递时发送到收件箱。

## 升级已有安装

确认当前用户和 Agent 实际加载的技能目录。只更新已经存在的入口，每个目录运行一条命令。命令从解压后的源码根目录执行。两个安装器在目标不存在时都能执行初装，所以只升级时先确认 `crisp-t3` 或 `crisp-desk` 已存在。

| 入口 | 更新命令 |
| --- | --- |
| T3 中的 Codex | `python3 -B scripts/install_t3.py "$HOME/.codex/skills" --upgrade` |
| T3 中的其他 Agent | 同上，将路径替换为[实际技能父目录](docs/t3.md#1-确认安装位置) |
| T3 中的 Hermes ACP | `python3 -B scripts/install_t3.py "$HOME/.local/share/crisp-hermes" --upgrade` |
| 独立 Hermes 报告 | 在网关账户下核对 `HERMES_HOME` 后运行 `python3 -B install.py --upgrade` |

- **已是当前版本**　无需操作，重复执行不产生新备份。
- **旧版已备份**　原版技能已更新。T3 备份在技能父目录的上一级，Hermes 报告备份在 `HERMES_HOME` 下。记下终端打印的完整路径。已有的 ACP 转接脚本会保留，不必再改 Provider 命令或重复添加个人指令。
- **未覆盖**　安装器无法确认原版、发现本地改动或遇到技能链接时，会停止。不要删除目录或强制覆盖。共享链接先核对指向，确认同一实际安装只更新一次。定制版可先用 `python3 -B scripts/install_t3.py "$(mktemp -d)"` 在临时目录生成 T3 原版，供比较差异。Hermes ACP 版在命令末尾加 `--hermes`。

两种 Hermes 入口都在用时分别更新。按下方步骤验证原路径，独立报告另用 `hermes skills list` 确认技能。如果验收失败，保留出错版本并将本次备份的技能目录还原到原路径，保留收件箱及个人配置。更新后新开对话。之前生成的 HTML 要从原 Markdown 重新生成。

另有独立部署的 Crisp Desk 聊天网页时，按[聊天升级说明](chat/README.md)同步更新服务及渠道插件。只安装 T3 或独立报告的用户可跳过。

## 验收与使用

只验证装过的入口。T3 在安装器打印的 `crisp-t3` 目录运行第一条，打开输出路径。使用 Hermes ACP 时，另在源码根目录运行 `python3 -B tests/hermes_t3.py`，模拟 T3 工具成功和失败两种情况。

```sh
python3 -B scripts/render_t3.py examples/周末试用.md
```

独立报告在源码根目录运行以下命令。它调用已安装的脚本，输出写到临时目录。打开 `MEDIA:` 后面的 HTML 路径。

```sh
publisher="${HERMES_HOME:-$HOME/.hermes}/skills/crisp-desk/scripts/publish.py"
demo="$(mktemp -d)" && HERMES_HOME="$demo" python3 -B "$publisher" report < examples/周末试用.md
```

**阅读和编辑**　打开输出的 HTML，点右上角「样式」→「大字」，确认正文和卡片同时放大，再点「恢复默认」。勾选交通卡，把两天餐费改成 8100 并标为已付，合计应为 22,100 日元。拖动卡片尺寸再撤销。刷新前用「复制 Markdown」「保存 Markdown」或「导出 .md」保留修改。导出应含交通卡和金额变化，阅读字号不写入 Markdown。

**调研双图**　把下方虚构示例保存到临时目录的 `双图.md`，用同一入口将上面命令中的 `examples/周末试用.md` 换成该文件的绝对路径。独立报告仍使用临时 `HERMES_HOME`。检查两个标题都有蓝色 H2 标记。正文可用宽度达到 880 像素时两组图文并排，缩窄到 390 像素后先看柱状图，再看折线图。两张图可以分别编辑。

````markdown
## 门店订单最多
```sketch-bar
unit: 单
门店: 66 mint
网店: 48 blue
团购: 26 wheat
```

## 四周订单持续增长
```sketch-line
unit: 单
第1周: 20
第2周: 32
第3周: 38
第4周: 50
```
````

**核对 57 种组件与选图说明**　查看实际安装的 `SKILL.md`，确认包含 RFC、架构评审、压测、复盘和季度述职的选图规则。读取同目录下的[工程示例](examples/工程复盘.md)，用前文对应入口离线渲染。应显示 5 张图，检索样本的 P95 为 111.6 ms，620 QPS 的 P99 为 126 ms。移动到 14:15，四项读数应同步更新。窄屏可在图内滑动。

**核对编辑与导出**　将上例的柱状图围栏名改为 `sketch-donut`，删除三行末尾的颜色单词，保留原数字。重新渲染后，环形图合计应为 140。点任意扇区看明细，把门店改成 76，应用后合计应变为 150。打开独立 HTML 可导出 SVG。要看所有新图，可从源码根目录运行 `python3 -B tests/gallery.py`，用浏览器打开打印的文件并筛选「数据图表」。查看[数据图表字段](references/components.md#12-种数据图表怎么选)和[工程场景选图说明](references/components.md#工程评审和复盘怎么选图)。

更多写法见[按场景选组件](references/components.md#按场景选组件)和[两张图怎么放](references/components.md#两张图怎么放)。验收时分别说明文件是否生成、技能是否加载、真实 T3 会话是否已内嵌。不要将安装日志、配置或聊天记录发给第三方。
