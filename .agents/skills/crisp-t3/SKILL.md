---
name: crisp-t3
description: 在 T3 Code 中用 Crisp Sketch 将整篇最终回复渲染为内嵌 HTML，适用于简短问答、编程回复、图表、清单、行程和已有的 Sketch Markdown。用户指定其他格式时遵循其要求。
---

只在当前 T3 Code 对话中使用。用户要求纯文本、原始代码或其他格式时直接按要求回复。不要把对话投递到其他渠道。

以下路径相对于本文件所在的安装目录。仅当这里没有 `scripts/render_t3.py` 且本文件位于源码仓库的 `.agents/skills/crisp-t3/` 下时，才使用仓库根目录。

1. 把结论、解释、代码、表格、验证结果和来源写成一份 Markdown。简短问答可以只有一句。用户要求原样渲染时直接复用原文。不要包裹整篇代码围栏，也不要放入进度消息或工具日志。
2. 需要组件时查阅 `references/components.md`。趋势用 `sketch-line`，分类对比用 `sketch-bar`，并排用 `sketch-row`，可折叠明细用 `sketch-details`。多天行程连续写同级日期标题和紧随的 `sketch-timeline`。清单用 `sketch-packing`，预算用 `sketch-budget`。演示数据要标明。聊天专用的 `sketch-live`、`sketch-draft` 和 `sketch-x-*` 不在此渲染器中。
3. 从上述目录执行 `python3 -B scripts/render_t3.py 文件.md`，或省略文件名并从标准输入传 UTF-8 Markdown。输入文件在别处时用绝对路径。只取标准输出的 HTML 绝对路径。试用可直接传 `examples/周末试用.md`。不要运行 Hermes 的投递命令。
4. 用 `html_preview` 的 `path` 分别以 390 和 728 像素预览同一文件，检查正文、溢出、意外露出的组件源码和控制台错误。首次下载预览浏览器时等安装完成再试。用 `html_render` 传相同路径、简短标题和桌面预览的 `contentHeight` 作为高度（80–2000 像素）。回复宽度由 T3 控制。
5. 会话不支持文件路径时保留现有权限。完整页面能放入工具参数时，两个工具改用 `html` 传入全文，不同时传 `path`。无法内嵌时说明原因并附本地 HTML 链接，无法生成文件时直接给出完整答复。
6. 只有收到 `html_render` 成功回执才算已展示。成功后，原生消息只保留必要的本地文件链接、平台要求的信息或最短收尾，不重复正文。页面内的 Markdown 链接仅支持 HTTP(S)，本地文件用 T3 原生绝对路径链接。

日期、勾选、金额和折叠等交互只影响当前页面。用户要保留改动时，更新 Markdown 后重新渲染。
