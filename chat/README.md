# 把 Crisp Desk 接到自己的 Hermes

想看效果可以先回[首页](../README.md)离线预览。只要在现有渠道收报告，按[投递指南](../docs/组件与投递.md)安装技能即可。下面是在自己的电脑和手机上双向聊天的完整做法。

**这是一人多设备的设计。** 所有已配对浏览器共用这台 Hermes 的聊天、记忆、工具权限，也可以安装和启停组件。把源码分享给朋友，让对方独立部署。请勿共享自己的访问地址、配对码、数据库或登录环境。

## 1. 先确认 Hermes 可以独立工作

在运行 Hermes 的 Linux 主机上操作，使用网关所属的普通用户。需要 Python 3.11+、`venv`、`pip`、用户级 systemd 和可用的模型配置。下文从源码根目录执行，那里同时有 `install.py` 和 `chat/`。仅浏览网页的手机和电脑无需安装 Python。

如果还没安装 Hermes，先按 [Hermes Agent 官方指南](https://github.com/NousResearch/hermes-agent)安装，运行 `hermes setup`，选好模型。启动 `hermes`，试着问「用一句话介绍自己」。确认模型能回答后退出对话，回到终端。密钥只填到自己机器的 Hermes 配置里。已经能聊天的用户保留现有配置。

还没有源码时，在这台主机上运行下面两条命令。也可以解压[项目 ZIP](https://github.com/Hsenn1015/crisp-desk/archive/refs/heads/main.zip)后进入 `crisp-desk-main`。

```sh
git clone https://github.com/Hsenn1015/crisp-desk.git
cd crisp-desk
```

### 核对运行账户

```sh
whoami
python3 -c 'import sys, venv; print(sys.version); assert sys.version_info >= (3, 11)'
hermes --version
export HERMES_HOME="${HERMES_HOME:-$HOME/.hermes}"
printf 'Hermes 配置目录 %s\n' "$HERMES_HOME"
test -d "$HERMES_HOME/skills" && echo "已找到技能目录"
systemctl --user status hermes-gateway.service --no-pager
```

| 检查结果 | 下一步 |
| --- | --- |
| Python 版本低于 3.11，或缺少 `venv` | 先安装可用的 Python 3.11+ 与对应虚拟环境支持。若使用 `python3.12`，下文创建虚拟环境时也使用这个命令 |
| 没有显示「已找到技能目录」 | 先核对配置目录。如果确实是已初始化的全新配置，在该账户运行 `mkdir -p "$HERMES_HOME/skills"` |
| 找不到网关服务单元 | 使用 `hermes gateway install` 安装网关用户服务。已有自定义服务的用户核对对应服务名。参见 [Hermes 网关命令](https://github.com/NousResearch/hermes-agent/blob/main/hermes_cli/subcommands/gateway.py) |
| 提示无法连接用户服务管理器 | 使用该账户直接登录支持 systemd 用户服务的 Linux 主机。精简 NAS 固件、macOS 和 Windows 暂时不能直接套用这份服务模板 |

如使用独立的 Hermes 配置目录，先将 `HERMES_HOME` 设为该配置的绝对路径，确认网关进程也在使用它。若网关在容器或别的用户下，先统一运行环境。网页进程要能访问同一用户的 `/run/user/<uid>/crispdesk.sock` 和聊天数据库。单纯把网页放到另一个容器里无法连通网关。

### 可选的网关兼容性检查

渠道插件依赖 Hermes 的原生接口。在已经可导入 `gateway` 的 Hermes Python 环境中，可以先做测试。以下为常见安装路径，按实际位置替换。这里使用 Hermes 自己的 Python，下一步才给网页创建独立的 Python 环境。

```sh
agent="$HERMES_HOME/hermes-agent"
PYTHONPATH="$agent" "$agent/venv/bin/python" -B -m unittest discover -s chat -p 'test_gateway.py' -v
```

应看到 3 个测试通过。`skipped` 说明没找到网关模块，需要重新确认解释器和源码路径。如果已找到网关却缺少 `ProcessingOutcome` 等接口，先核对 Hermes 版本和插件接口，再启用渠道。这些测试不调用真实模型。

## 2. 安装网页、插件和技能

在**同一终端**先检查是否有旧程序。这一步可以避免提前改动正在使用的虚拟环境。

```sh
base="$HOME/.local/share/crisp-chat"
for item in "$base/app" "$base/venv" "$HERMES_HOME/plugins/crispdesk" "$HOME/.config/systemd/user/crisp-chat.service"
do
  if [ -e "$item" ] || [ -L "$item" ]; then printf '已存在 %s\n' "$item"; fi
done
```

若列出已装的程序，先看[升级与回退](#升级与回退)。首次安装按顺序执行下方命令，某条失败就先排查。不要用 `sudo`。依赖安装需要访问 Python 包源。

```sh
python3 -m venv "$base/venv"
"$base/venv/bin/python" -m pip install -r chat/requirements.txt
"$base/venv/bin/python" -B scripts/setup_chat.py
```

看到「已放置聊天服务、渠道插件和技能。尚未启用。」就可以继续。脚本会保留已有的相同技能，遇到不同版本或已有程序就停下。[升级办法见下文](#升级与回退)。

| 放在哪里 | 有什么用 |
| --- | --- |
| `~/.local/share/crisp-chat/app/` 和 `venv/` | 网页程序、阅读器和它自己的 Python 环境 |
| `$HERMES_HOME/plugins/crispdesk/` | 让网关识别新的聊天渠道 |
| `$HERMES_HOME/skills/crisp-desk/` | 让 Hermes 知道何时用哪些组件、如何生成报告 |
| `~/.config/systemd/user/crisp-chat.service` | 启动网页服务，默认只监听本机 |
| `~/.local/share/crisp-chat/state/` | 运行后产生的 `chat.sqlite3`、收藏组件 `components/` 和本地作品 `live/`，均为私人数据 |

## 3. 让网关加载渠道

用文本编辑器打开 `$HERMES_HOME/.env`，例如 `nano "$HERMES_HOME/.env"`。保留已有配置，只新增或更新下面这一行。值是渠道内部的固定用户标识，不能改成自己的邮箱或系统用户名。使用 nano 时按 Ctrl + O 保存，回车确认路径，再按 Ctrl + X 退出。

```dotenv
CRISPDESK_ALLOWED_USERS=crispdesk-owner
```

启用插件。技能名带连字符，渠道插件名连写。参见 [Hermes 插件说明](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/features/plugins.md)。

```sh
hermes plugins enable crispdesk
hermes skills list
```

检查列表里有 `crisp-desk`。核对 `$HERMES_HOME/config.yaml` 的 `plugins.enabled` 列表里包含 `crispdesk`。如需手动添加，合并到原列表，保留已启用的其他插件。下面只展示相关部分。

```yaml
plugins:
  enabled:
    - crispdesk
```

等网关当前任务结束再重启，其他渠道也会短暂重连。

```sh
systemctl --user daemon-reload
systemctl --user restart hermes-gateway.service
systemctl --user enable --now crisp-chat.service
systemctl --user is-active hermes-gateway.service crisp-chat.service
test -S "/run/user/$(id -u)/crispdesk.sock" && echo "渠道套接字已就绪"
curl --noproxy '*' -fsS http://127.0.0.1:8417/ -o /dev/null && echo "网页已就绪"
```

应看到两行 `active` 和两条就绪消息。网关启动可能需要一些时间。套接字只允许当前用户访问，保留默认权限。若只在 SSH 登录时服务才运行，请让主机管理员检查用户服务的开机与登出策略。

## 4. 发出第一条消息

在主机本地浏览器打开 [http://127.0.0.1:8417/](http://127.0.0.1:8417/)。若服务装在远端 NAS，在**自己的电脑**另开终端，执行下面的命令，把 `my-gateway` 换成自己的 SSH 别名。保持终端打开，再访问同一个链接。

```sh
ssh -N -L 127.0.0.1:8417:127.0.0.1:8417 my-gateway
```

点「在这台电脑上打开聊天」，新建聊天。按以下顺序验收。

1. 发送 `/status`，应看到 Hermes 的会话信息。能打开网页只说明网页服务已启动。
2. 发送「把周一到周五读的 10、16、9、20、15 页画成柱状图」，然后问「哪天最多？」。应能看到图表，并接着回答周四读了 20 页。
3. 发送「做个可以收藏的阅读进度环，书名《山间来信》，已读 90 页，共 240 页，能拖动滑块」。点「预览」试用，再点「继续调整」让它加上剩余页数。满意后点「收藏为组件」，在另一个会话用「组件管理 → 带入聊天」复用。也可[直接导入示例](../docs/组件与投递.md#在聊天中创建和收藏)。

登录依据是服务器看到的来源 IP。默认 `127.0.0.1` 意味着同主机其他进程或能向此端口做 SSH 转发的人也可能获得权限。只在自己控制的机器上使用。**不要把默认入口交给反向代理或公网隧道**，也不要让转发端口对外监听。

## 5. 手机和电脑一起用

### 方案 A · 个人 Tailscale 网络

让服务器、个人电脑和手机加入同一个受信任的 Tailscale 网络，并确认访问规则允许这两台设备连到服务器的 TCP 8417。分别在**服务器和电脑**运行 `tailscale ip -4`，或在设备列表查看各自的地址。参见 [Tailscale 设备地址](https://tailscale.com/docs/concepts/tailscale-ip-addresses)和 [CLI](https://tailscale.com/docs/reference/tailscale-cli)。

在服务器上用 `mkdir -p "$HOME/.config/crisp-chat"` 建目录。创建 `~/.config/crisp-chat/connection.env`，按下面示例填写，两个 IP 都要换。第一行填服务器，第二行填有权生成配对码的个人电脑。这里只接受回环或 `100.64.0.0/10` 中的 IPv4 地址。

```dotenv
CRISP_BIND=100.80.0.10
CRISP_OWNER=100.80.0.20
CRISP_PORT=8417
```

1. 执行 `systemctl --user restart crisp-chat.service`。现在服务改为监听私网地址，前一步的回环链接和 SSH 转发不再适用。
2. 电脑直接打开 `http://100.80.0.10:8417/`，替换成服务器 IP，点「在这台电脑上打开聊天」。右上角「··· → 连接手机」生成配对码。
3. 手机连好 Tailscale，扫码，或打开同一网址手动输入 8 位配对码。码只用一次，5 分钟内有效。找到刚才的聊天并追问，电脑也应看到新回复。
4. 浏览器凭据与来源地址绑定，有效期 90 天。更换设备或清除站点数据后重新配对。退出登录只注销当前浏览器。要退回本机访问，把两个地址都改回 `127.0.0.1` 并重启。

### 方案 B · 可选的 Cloudflare Access 邮箱登录

适合已有域名、Tunnel 和独立私有网桥的用户。手机可直接通过 HTTPS 访问，流量经过 Cloudflare。聊天仍保存在自己的服务器。此入口可以聊天、使用已安装组件，安装、收藏和启停请回到已配对的私网浏览器。保留本机或方案 A 作为管理入口。

1. 在 Cloudflare Access 建立覆盖整个聊天域名的自托管应用，选择邮箱验证码，只允许自己的邮箱，检查没有绕过策略。记下应用 AUD 和团队域名中 `.cloudflareaccess.com` 前的短名。先配好 Access，再添加公网路由。服务端会校验签名、签发者、受众、有效期和邮箱。参见 [Cloudflare Access 令牌校验](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)。
2. 找到服务器本机拥有、运行 `cloudflared` 的容器可以访问的独立私有网桥 IPv4。示例用 `172.20.0.1`。它必须与 `CRISP_BIND` 不同。用 `systemctl --user edit crisp-chat.service` 添加下面的覆盖项。替换 `--access` 后面五个值，保留其余变量。不要将自己的配置提交到 Git。

```ini
[Service]
ExecStart=
ExecStart=%h/.local/share/crisp-chat/venv/bin/python chat/server.py --bind ${CRISP_BIND} --port ${CRISP_PORT} --owner ${CRISP_OWNER} --state %h/.local/share/crisp-chat/state --access 172.20.0.1 chat.example.org my-team REPLACE_AUD owner@example.org
```

3. 重启后从服务器做未登录检查。把命令中的域名、网桥 IP 和端口改为实际值。必须同时看到 `403` 和正文中的 `Cloudflare Access`。私网地址错误也会返回 403，只有状态码还不足以确认接入成功。

```sh
systemctl --user restart crisp-chat.service
curl --noproxy '*' -sS -w '\n%{http_code}\n' -H 'Host: chat.example.org' http://172.20.0.1:8417/
```

4. 在 Tunnel 新增该域名和 DNS 路由，目标指向上一步已验证的网桥地址 `http://172.20.0.1:8417`，保留原始 Host。用无痕窗口打开 HTTPS 域名，应先要求登录。确认允许的邮箱可正常收发消息。停用时先撤下该域名的路由与 DNS，再移除本次添加的服务覆盖项并重载、重启。

## 使用与数据边界

- 对话使用当前 Hermes 的模型、技能、长期记忆和工具权限。每段聊天有自己的会话，其他渠道的逐条历史不会自动合并。页面等整条回复完成后显示。当前仅支持文本消息，无附件上传和离线聊天。
- 手机回车换行，点箭头发送。电脑按 Shift + 回车换行。断网后在原输入框点「重试」可复用同一请求编号。切换会话保留草稿和阅读位置，刷新标签页可能丢失未发送内容。
- 侧栏支持搜索、分类、归档和回收站。右上角的滑杆调节宽度、字号和密度，偏好保存在当前浏览器。通过「··· → 下载整段对话」导出 Markdown。请勿把导出内容放进公开源码。
- 电脑悬停、手机点顶部铅笔，拖动卡片右边或下边调整尺寸。编辑内容后点「保存」，可用「恢复原版」撤销。改动单独保存到服务器，原回复保留。画板和并排组合按整块调节。
- Live 点「运行」才启动。可用「放大」「并排」「带入追问」继续探索。支持「保存进度」的作品在保存后可跨设备恢复。仅运行可信内容，不要在组件里输入隐私信息。大作品由维护者核对后放在 `state/live/<id>.html`，每份最多 12 MiB。详见[组件手册](../references/components.md)。

## 遇到问题先看哪一层

| 现象 | 检查 |
| --- | --- |
| 找不到技能目录 | 核对 `whoami`、`HERMES_HOME`、`skills/` 和网关的实际配置目录 |
| 打不开网页 | 查 `systemctl --user status crisp-chat.service`。核对端口、当前监听地址、SSH 转发或 Tailscale 连通性 |
| 私网地址返回 403 | 用完整的 `http://IPv4:端口/`，不要用 `localhost`、别名、代理或不同端口。单独访问 API 也会被拒绝 |
| 电脑要求配对、无法生成码 | 核对 `CRISP_OWNER` 与浏览器的实际来源 IP，避免代理。换 IP 后重启服务 |
| 网页正常，消息报渠道未连接 | 查套接字、网关用户、插件列表和 `.env` 的固定用户标识。插件依赖 Hermes 原生渠道接口，更新 Hermes 后重新验收 |
| 能对话，回复只显示原文 | 新建会话，检查技能是否可见，核对组件名称和围栏语法。用内置示例区分生成问题和浏览器问题 |
| 公网登录后仍 403 | 检查域名、Host、团队短名、AUD、邮箱大小写和服务器能否读取 Access 公钥 |

```sh
journalctl --user -u crisp-chat.service -n 50 --no-pager
journalctl --user -u hermes-gateway.service -n 50 --no-pager
```

日志可能包含对话或账号信息，分享前请删去私人内容。

## 升级与回退

源码和运行目录分开。只用独立报告时看[技能升级说明](../docs/组件与投递.md#升级与撤销)。聊天网页从安装目录的 `app/` 加载阅读器，更新个人技能不会自动更新网页。

**从 `df5e40a` 升级本次报告样式**　如果只改了阅读器、聊天样式和独立报告技能，可按以下步骤更新。先核对源版本、运行目录和本地修改。其他版本或服务代码、插件、依赖也有改动时，按下方完整流程更新。

1. 备份现有的 `app/` 和独立报告技能，按[升级已有安装](../INSTALL.md#升级已有安装)更新技能。保留个人配置、服务覆盖项和聊天记录。
2. 确认没有生成中的回复。将本次变动的 `assets/` 文件、`scripts/t3_editor.css`、`scripts/t3_editor.js` 和 `chat/static/chat.css` 按相对路径同步到 `app/`。遇到本地定制先比较差异。
3. 运行 `systemctl --user restart crisp-chat.service` 让内存中的阅读器资源重新加载，再运行 `systemctl --user is-active crisp-chat.service`。刷新网页，打开含数据图表和多个章节的报告，确认标题、快速跳转和图表显示正常。聊天网页字号跟随外观设置，独立 HTML 需重新生成。如更新失败，恢复备份的程序文件并重启聊天服务。

**完整升级**

1. 完成正在运行的任务，记录当前版本，停掉 `crisp-chat.service` 和 `hermes-gateway.service`。这也会暂停其他 Hermes 渠道。
2. 把 `~/.local/share/crisp-chat/state/`、连接配置、服务覆盖项、Hermes 的 `.env` 和 `config.yaml` 备份到仅自己可读的仓库外目录。保存旧的 `app/`、`venv/`、用户服务文件、`plugins/crispdesk/` 和 `skills/crisp-desk/`，将这五项从原位置移出。旧插件和技能放在扫描目录之外。不要移走当前 `state/`。
3. 从新源码重复第 2、3 步。保留原有授权，核对服务覆盖项，再按第 4 步复测。已配置私网时，请在授权电脑上按当前 `CRISP_BIND` 和 `CRISP_PORT` 测试网页和试聊。失败时停止两项服务，移出新程序，把旧程序放回原路径，虚拟环境也要还原到原路径。若需恢复数据库，先保留失败时的完整 `state/`，恢复旧快照会丢失快照之后的新增记录。
4. 运行 `systemctl --user daemon-reload` 后重启网关和聊天服务。若只想停用网页，运行 `systemctl --user disable --now crisp-chat.service`。彻底停用渠道时再从已启用列表移除 `crispdesk`，移除对应的 `CRISPDESK_ALLOWED_USERS` 变量并重启网关。无需删除聊天数据。

升级后刷新页面并新开会话。可用[模拟压测问题](../INSTALL.md#验证新版与自动选图)核对选图和数值。若图表显示格式提示，展开查看行号和原文。若新旧页面表现不同，先核对运行中的服务版本与浏览器实际加载的资源。
