# Crisp Desk

在浏览器里和自己的 Hermes 聊天，让它用图表、时间线、卡片和交互页面回答。你也可以直接说想做什么组件，边聊边改，满意后收藏，在另一段对话里换数据复用。

**这是个人自托管项目。** 每位使用者在自己的机器上接入自己的 Hermes。分享源码包即可，请保留自己的聊天数据库、设备配对码、登录地址和模型密钥。

| 我想做什么 | 从这里开始 | 需要什么 |
| --- | --- | --- |
| 先看 41 个组件和写法 | 运行下方预览命令 | Python 3 和浏览器 |
| 在手机、电脑与 Hermes 双向聊天 | [完整接入指南](chat/README.md) | Linux 用户服务、Hermes 网关、Python 3.11+ |
| 在现有 Hermes 渠道生成报告附件 | [安装投递技能](docs/组件与投递.md) | Hermes 和 Python 3 |
| 用其他 Agent 或脚本生成同样的报告 | [命令行投递和收件箱](docs/组件与投递.md) | UTF-8 Markdown 和 Python 3 |
| 添加自己的组件 | [聊天创作、导入、插件格式](docs/组件与投递.md#在聊天中创建和收藏) | 已接入的聊天页 |

## 第一次打开

拿到源码 ZIP 就先解压，进入有本文件的目录。如果拿到 Git 离线包，可从包所在目录执行以下命令，保留版本历史。

```sh
git clone -b main ./crisp-desk.bundle crisp-desk
cd crisp-desk
```

从项目根目录运行下面一条命令。用浏览器打开终端打印的 HTML 文件，点「手机宽度」看窄屏，点「源码」看 Markdown。整个预览过程不需要模型、账号或联网。

```sh
python3 tests/gallery.py
```

总览包括 39 个 Sketch 组件及 Mermaid 流程图、时序图。Mermaid 支持常用语法子集。Obsidian 对照页使用项目自带的静态样例，聊天页和报告独立渲染，无需安装 Obsidian。自定义交互脚本只在聊天页的隔离预览中运行。

## 试着做一个自己的组件

在[完成接入](chat/README.md)后，新建聊天，直接发送下面这句话。

> 帮我做个可以收藏的阅读进度环。示例书《山间来信》共 240 页，已读 90 页。拖动滑块，环上的百分比和剩余页数要一起变。

点「预览」，再点「继续调整」说“加一个每天阅读页数，告诉我还要读几天”。可以只对这次调整勾选「自动预览新版」。每轮完整回复到达后才启动对应预览。试填的数据只供预览，点击「收藏为组件」才安装原模板。

![手机宽度下的阅读进度环草稿](docs/images/reading.png)

点「··· → 组件管理 → 带入聊天」，附上下一本书的数据即可。也可以导入 [阅读进度](examples/阅读进度.json) 或 [出行备忘](examples/出行备忘.json) 试用。

## 一条消息怎么走

1. 浏览器把问题发给自己的 [聊天服务](chat/server.py)。服务在本机 SQLite 保存聊天，按会话区分上下文。
2. [网关渠道插件](chat/crispdesk/adapter.py) 通过同一 Linux 账户的 Unix 套接字接收请求，交给 Hermes 处理。模型、记忆与工具权限来自该 Hermes 实例。
3. Hermes 根据[渠道提示](chat/crispdesk/instructions.py)和[技能](SKILL.md)返回 Markdown。浏览器中的[阅读器](assets/reader.js)把组件代码块转换成卡片。改过的样式和保存的交互进度与原文分开存放。
4. 要生成单条附件或独立收件箱，走[投递脚本](scripts/publish.py)。这种投递不会写入聊天对话，双向聊天也无需经 SSH 同步。

## 继续了解

- [安装、网络、手机配对、升级和故障定位](chat/README.md)
- [组件写法和完整示例](references/components.md) · [调研](references/research.md) · [旅行](references/travel.md)
- [开发、测试与分享干净版本](docs/维护与分发.md)

依赖的 Phosphor Icons 许可说明保留在 [聊天页面](chat/static/index.html) 和 [旅行组件](assets/travel.js) 内。项目自身尚未指定开源许可证。
