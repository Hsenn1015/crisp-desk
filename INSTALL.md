# 安装 Crisp 编辑版

把下面这句话发给能操作目标电脑或服务器的 Agent。需要 Python 3，以及已经能对话的 T3 Code 或 Hermes。示例使用虚构数据。

```text
请按 https://github.com/Hsenn1015/crisp-desk/blob/main/INSTALL.md 安装 Crisp 编辑版，自动识别我在用的 T3 Code 和 Hermes，启用 T3 整篇渲染和适用的报告功能，先备份原配置，再用离线示例验证编辑和导出。
```

## 选择入口

先确认用户实际使用的 Agent、运行主机、账户和配置目录。多个环境不明确时让用户选。只安装正在使用的入口，可同时选多个。远程运行时在对应主机上操作。安装前检查脚本范围，备份要改的配置，保留其他插件和技能。只用本地示例验证，不发送真实消息。缺少工具或权限时说明哪些步骤还没完成。

- T3 中主要用 Codex、Claude、Gemini 等支持 HTML 工具的 Agent，按第一节。
- T3 中选择 Hermes Agent（本地命令型 ACP），按第二节。Hermes 在本机或远程主机都可以，安装位置以 T3 服务所在环境为准。
- 在已有 Hermes 渠道接收独立的可编辑 HTML 报告，按第三节。两种 Hermes 用法可以同时安装。无需部署网页聊天服务或绑定其他人的 NAS。

在新目录获取 `main` 源码，或解压 [main ZIP](https://github.com/Hsenn1015/crisp-desk/archive/refs/heads/main.zip)。以下命令从项目根目录运行。已有这份源码时跳过下载。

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

已有安装先核对并备份，确认要更新时使用 `python3 -B install.py --upgrade`。若检测到同名自定义技能，保留现状并说明冲突。安装器会单独建立临时目录检查投递。确认技能列表中出现 `crisp-desk`。回退时只还原本次备份的技能目录，保留收件箱和原有配置。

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

打开输出的 HTML，点金额将餐费改成 8100，切成已付，应显示已付合计 22,100。勾选交通卡，试着改时间、拖动尺寸、撤销和保存，检查导出的 Markdown 数据。T3 对话内用「复制 Markdown」，独立页面用「保存 Markdown」或「导出 .md」。刷新前先保存。区分文件已生成、技能已加载和真实 T3 会话已内嵌。不要将安装日志、配置、聊天记录发给第三方。
