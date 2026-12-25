# NodeSeek 抽奖与中奖助手

独立轻量的 NodeSeek 抽奖与中奖跟踪 Tampermonkey 脚本，**零外部 `@require` 依赖**，开箱即用。

> 本脚本基于开源项目 [ruoqianfengshao/nodeseek-issue-template](https://github.com/ruoqianfengshao/nodeseek-issue-template)（作者 `vico`）的抽奖功能整理增强。

## 安装

在 Tampermonkey 中点击直接安装：

[安装 NodeSeek-Lucky-Helper.user.js](https://raw.githubusercontent.com/zzz281-cn/NodeSeek-Lucky-Helper/main/NodeSeek-Lucky-Helper.user.js)

## 功能

- **发帖页「抽奖配置」**：一键插入抽奖模板（开奖时间、奖品数量、起始楼层、去重、回复/互动条件、实时预览），发布后自动将占位符回写为真实帖子 ID。
- **开奖与公布名单**：开奖时间到达后，帖子 #0 楼旁出现「公布中奖名单」按钮，一键将标题改为 `【已开奖】原标题` 并在正文追加 `@中奖人` 名单。
- **右侧「抽奖 / 中奖」双条目与弹窗**：
  - **我发起的抽奖**：状态跟踪、中奖人名单、一键公布与删除记录。
  - **参与与中奖**：拆分为 **「已参与 · 未开奖」**（含实时剩余时间）与 **「已参与 · 已开奖」**（区分 `已中奖` / `未中奖` / `无人中奖` / `待查结果`），支持单条 **「重查」**、一键「清理未中奖」、手动「刷新」、吸顶分区标题、打开自动补查待查结果与历史帖子标题、中奖红点提醒。
- **列表页「已参与 / 已中奖」徽章**：自动对齐在分类标签左侧，适配浅色 / 深色模式，支持通过 `/api/content/list-comments` 自动同步历史回帖并按需探测官方 `/lucky?` 链接。
- **菜单开关**：通过 Tampermonkey 图标菜单可独立开关「抽奖配置」「抽奖跟踪与中奖提醒」「列表页显示已参与徽章」，或手动「立即同步回帖与开奖结果」。

## 更新日志

### v1.1.0
- 修复 `luckyParseLinkFromText` 中缺失 `start` 参数被误解析为 `0` 的问题，并强制开奖链接使用 13 位毫秒时间戳与 `mode=view`。
- 弹窗内「开奖链接」与隐藏查询 `iframe` 统一使用当前站点 `location.origin`，避免 `nodeseek.com` / `www.nodeseek.com` 跨域导致卡在「待查结果」。
- 优化 `luckyNotifyReadWinners` 防误判逻辑：标题「中奖名单」出现后需加载完成并满 `2.2s` 仍无 `.rank-row` 才判定无人中奖，超时放宽至 `14s`。
- 新增「待查结果」单条 **「重查」** 按钮；手动「刷新」上限提升至 `12` 条并支持并发 `2` 查询及排队补查，失败时给出明确提示。

## 说明

- 中奖名单直接读取 NodeSeek 官方 `/lucky` 页面结果，脚本不自行计算中奖人。
- 数据保存在本机浏览器 `localStorage`，不随账号同步。
- 若同时使用其他含抽奖功能的集成脚本，请关闭其中重复的抽奖开关以避免重复显示。
