# 回响 Huixiang

> 把 DeepSeek 的聊天记录，在浏览器本地变成一份只属于你的年度对话报告。

**在线体验：** <https://alyu0820.github.io/Huixiang/>

回响是一个纯前端 Web 应用：上传 DeepSeek 官方导出的历史对话 ZIP，在浏览器本地完成解析与统计，生成 15 页整屏滚动的《年度回响》，并输出一张 9:16 竖版年度分享海报（1080 × 1920）。无需注册、无需服务器，原始聊天不会离开你的设备。

![回响首页](preview/landing-desktop.png)

## 功能特性

- **本地解析**：浏览器内完成 ZIP 解压与 JSON 解析，支持新版 v3 导出（`chat_sessions/*.json`）与旧版 `conversations.json + mapping`；未知版本明确拒绝。
- **15 页年度回响**：封面、年度总量、对话两端、你的提问、写下的字、代码与用量、十二个月、全年热力、一天作息、一周节奏、高频词与口头禅、话题、最长对话、年度人设、年度金句。一屏一幕整屏吸附，每页进入视口时播放入场动画，翻页节奏完全由你掌控。
- **数据可视化**：月度柱状图、365 天热力图（最忙的一天带皇冠，最长连续以虚线轮廓整体圈出）、24 小时作息（以 04:30 为日界线）、工作日 / 周末节奏、话题占比等。
- **年度人设与主题色**：根据对话习惯匹配九种年度人设之一，故事与海报随人设切换主题配色。
- **9:16 年度分享海报**：Canvas 绘制 1080 × 1920 PNG，含人设印章、回声环、统计带、全年热力图与指向本站的二维码，支持保存与系统分享。
- **年份切换**：主报告固定为 2026 年；最终总结页可切换到其他年份（如 2025）查看对应海报。
- **内置配乐**：解析完成后自动播放《Yuku - Charuzu》（随站点自托管），顶栏可随时开关。
- **响应式**：适配桌面与手机浏览器。
- **隐私优先**：无后端、无埋点、无第三方请求，不上传也不持久化保存原始聊天。

| 年度回响 · 人设页 | 年度分享海报 |
|---|---|
| ![人设页](preview/story-persona-desktop.png) | ![分享海报](preview/annual-report-2026-demo.png) |

## 使用方式

1. 打开 DeepSeek（网页端或移动端）：**设置 → 数据管理 → 导出所有历史对话**，下载导出的 ZIP。
2. 打开 <https://alyu0820.github.io/Huixiang/>，点击「上传导出文件」并选择该 ZIP。
3. 解析完成后进入《年度回响》，向下滚动翻页，共 15 页。
4. 翻到最后一页进入最终总结页，可切换年份、保存 9:16 年度分享海报。

想先体验效果，可以上传仓库里的虚构演示数据包 `public/demo/deepseek-demo-export.zip`（含 2026 年 48 段对话、588 条消息，以及少量 2025 年对话用于年份切换）。

## 快速开始

环境：Node.js 20+。

```bash
npm install
npm run dev          # 启动开发服务器
npm run build        # 类型检查并构建静态站点到 dist/
npm run preview      # 本地预览构建产物
npm test             # 运行单元测试（Vitest）
npm run test:e2e     # 构建后运行端到端验收（Playwright）
npm run make:demo    # 重新生成演示导出包
npm run make:release # 打包可直接部署的静态发布 ZIP
```

`npm run test:e2e` 默认使用 Windows 下的 Microsoft Edge；其他环境可通过 `E2E_BROWSER` 指定 Chromium / Chrome / Edge 可执行文件，或用 `E2E_URL` 指向已启动的服务地址。

## 技术栈

- React 19 + TypeScript + Vite
- Canvas 2D 绘制分享海报，`qrcode-generator` 本地生成二维码
- JSZip 浏览器端解压，`Intl.Segmenter` 中文分词提取关键词
- Vitest 单元测试，Playwright 端到端测试
- GitHub Actions 自动测试并部署到 GitHub Pages

## 项目结构

```text
src/
  App.tsx              应用状态机：landing / processing / story
  components/
    Landing.tsx        首页（标题、上传入口、隐私说明）
    GuideDrawer.tsx    功能与说明抽屉
    AnnualStory.tsx    15 页年度回响、最终总结页与配乐控制
    Overlays.tsx       解析进度、错误与提示
    Icons.tsx / Brand.tsx
  lib/
    parse.ts           ZIP / JSON 解析与格式适配
    stats.ts           年度统计与汇总
    textAnalysis.ts    关键词、话题、口头禅
    persona.ts         年度人设规则、金句与小诗
    theme.ts           九套人设主题色
    poster.ts          1080 × 1920 分享海报绘制
    qr.ts              二维码矩阵生成
    site.ts            站点地址与主报告年份
  styles.css           响应式视觉样式
public/
  demo/                演示导出包
  music/               内置配乐
  favicon.svg
scripts/
  make-demo-export.mjs 演示数据生成
  e2e.mjs              Playwright 验收脚本
  make-release.mjs     静态发布包打包
preview/               页面与海报截图
.github/workflows/
  deploy.yml           GitHub Pages 自动部署
```

## 数据格式

解析入口见 `src/lib/parse.ts`。

**新版 v3 导出（主要支持）**

```text
manifest.json            export_format_version: 3
user.json                仅读取昵称（oauth_profiles[].profile_json.name）
chat_sessions/<id>.json  每个会话一个文件
chat_session_index.json  跳过
*_files/                 附件目录，跳过
```

会话文件中 `messages[].fragments` 仅 `REQUEST`、`RESPONSE`、`TEMPLATE_RESPONSE` 计入正文与关键词；`THINK`、工具调用、搜索结果、附件等不计入。`manifest.json` 版本号不为 3 时直接报错。

**旧版与兼容**：支持带 `mapping` 的 `conversations.json` 及常见数组 / 对象包装结构；损坏的 JSON 条目跳过并提示；输入上限 1 GB / 50,000 个条目，不支持加密 ZIP。

格式适配依据公开社区整理的导出结构资料；仓库内演示数据全部为虚构样本。

## 统计口径

所有时间均按浏览器本地时区与自然年归属。

| 指标 | 说明 |
|---|---|
| 对话数 | 当年至少有一条消息的会话数；跨年对话在两个年份分别计入 |
| 消息数 | 当年 USER / ASSISTANT 消息条数 |
| 字数 | 正文片段去除空白后的字符数 |
| Token 粗估 | 汉字 × 0.6 + 其他非空白字符 × 0.3，仅作量级参考 |
| 活跃天数 / 最长连续 | 有消息的日期去重 / 相邻自然日连续天数 |
| 一天作息 | 24 小时分布；以凌晨 04:30 为一天分界，分别取“最晚一次”和“最早一次” |
| 关键词 / 话题 / 口头禅 | 中文分词加停用词过滤；按七个主题归类命中；口头禅归并常见提问句式，只输出归类计数 |
| 年度人设 / 金句 | 固定规则计分，不涉及 AI 生成或心理测评 |

完整实现见 `src/lib/stats.ts`、`src/lib/textAnalysis.ts`、`src/lib/persona.ts`。

## 隐私说明

- 所有解析与统计都在浏览器标签页内完成，没有后端与上传接口。
- 不写入 localStorage / IndexedDB / Cookie，刷新页面后不保留报告。
- 报告数据集只包含聚合统计、关键词、人设、会话标题与昵称，不保存聊天原文。
- 站点不加载第三方脚本或远程字体；页面内唯一外链为作者 B 站入口，需主动点击。
- 分享前请自行预览：海报不含聊天原文，但会显示昵称、高频词、人设与活跃时间分布。

## 部署

仓库已配置 GitHub Actions（`.github/workflows/deploy.yml`）：推送到 `main` 后自动安装依赖、运行单元测试、构建，并将 `dist/` 发布到 GitHub Pages。当前站点：<https://alyu0820.github.io/Huixiang/>。

构建使用相对资源路径（`base: './'`），也可直接部署到任意静态托管（Cloudflare Pages、Vercel、对象存储等），无需服务端。若更换访问地址，请修改 `src/lib/site.ts` 中的 `SITE_URL` 后重新构建，海报二维码会随之更新。

## 作者

by神码咚吸 · bilibili：<https://b23.tv/dLxarkB>

---

回响（Huixiang）是独立开发的个人项目，与 DeepSeek 官方无关。
