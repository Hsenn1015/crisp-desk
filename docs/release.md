用 Hermes 生成带有图表、时间线和卡片的回复，在手机和电脑上继续对话，或将结果导出到 Obsidian。

| 下载哪个文件 | 拿到后怎么用 |
| --- | --- |
| `Crisp-Desk-Gallery.html` | 下载到本地后用浏览器打开。离线体验 57 种组件，包括 4 种工程与汇报图表、12 种 Crisp 数据图表、39 种 Sketch 组件和 2 种 Mermaid 图，支持查看源码与手机宽度 |
| `Crisp-Desk.pyz` | 在已配置 Hermes 的网关账户下运行 `python3 Crisp-Desk.pyz`，为已有渠道安装报告技能 |
| `Source code (zip)` | 部署完整聊天服务。解压后在 Linux 主机上阅读 `chat/README.md`，使用 Python 3.11+ 和用户级 systemd |
| `SHA256SUMS.txt` | 用 `shasum -a 256 -c SHA256SUMS.txt` 或 `sha256sum -c SHA256SUMS.txt` 核对前两个文件 |

聊天服务供一人多设备使用，默认只在本机监听。请保留自己的配置和聊天数据库。已有部署请先备份，按指南升级。

[安装聊天](https://github.com/Hsenn1015/crisp-desk/blob/main/chat/README.md) · [技能与其他 Agent 投递](https://github.com/Hsenn1015/crisp-desk/blob/main/docs/组件与投递.md) · [Obsidian 主题和插件](https://github.com/Hsenn1015/obsidian-crisp-sketch)
