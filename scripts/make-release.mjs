import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')
const releaseDir = resolve(root, 'release')
const packageJson = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
const version = packageJson.version
const outputPath = resolve(releaseDir, `huixiang-static-v${version}.zip`)

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const fullPath = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...(await walk(fullPath)))
    else files.push(fullPath)
  }
  return files
}

const zip = new JSZip()
const distDir = resolve(root, 'dist')
const distFiles = await walk(distDir)
for (const file of distFiles) {
  const relativePath = relative(distDir, file).replaceAll('\\', '/')
  zip.file(`web/${relativePath}`, await readFile(file))
}
zip.file('README.md', await readFile(resolve(root, 'README.md')))
zip.file('example-annual-report-2026-demo.png', await readFile(resolve(root, 'preview/annual-report-2026-demo.png')))
zip.file(
  'DEPLOY.txt',
  [
    '回响 · DeepSeek 年度对话报告（静态发布包）',
    '',
    '1. 把 web/ 目录里的全部文件上传到任意静态站点。',
    '2. 站点根目录应为 index.html；无需环境变量、数据库或服务端函数。',
    '3. GitHub Pages（正式站点）：仓库 Huixiang 已配置 .github/workflows/deploy.yml，推送到 main 后自动 npm ci / 测试 / 构建并发布 dist/；首次需在仓库 Settings → Pages → Source 选择 GitHub Actions。正式地址：https://alyu0820.github.io/Huixiang/',
    '4. Cloudflare Pages / Vercel 或任意静态托管：输出目录选择 web，或直接上传压缩包内 web 内容；资源使用相对路径，也可放在 /Huixiang/ 子路径。',
    '5. 海报右下角网站二维码：SITE_URL 已填入正式地址 https://alyu0820.github.io/Huixiang/，构建后海报右下角为指向本站的真实二维码；如更换托管地址，请修改 src/lib/site.ts 后运行 npm run build 与 npm run make:release 重新生成。',
    `6. 本版（v${version}）：主报告年份固定为 2026（即使日历进入 2027）；年份切换只出现在最后的海报页，故事页永远播放 2026。`,
    '7. 九种人设各有主题色，首屏为彩色流光背景；海报为 9:16 竖版（1080×1920），背景为主题辉光 + 同心回声环与径向刻度（已无任何角色立绘素材）。',
    `8. 本版（v${version}）故事共 15 页：“年度细节”已拆成“对话两端 / 你的提问 / 写下的字 / 代码与用量”四个大数字页面；一天作息以凌晨 4:30 为日界线（最晚只取 4:30 之前、最早只取 4:30 之后）；热力图最长连续改回小虚线并把整段连续格子圈在一起。`,
    '9. 首页只保留主按钮“上传导出文件”：右上角重复的上传按钮与“粘贴导出链接”功能已删除；首屏是纯彩色背景，白色页脚位于首屏下方，往下滑一点才出现。',
    '10. 本版（v0.11.0）：首页标题三行（你和 / DeepSeek， / 聊出了一整年。）；内置配乐《Yuku - Charuzu》自托管于 web/music/yuku-charuzu.m4a，导出解析完成进入故事即循环播放，故事与最终页顶栏各有音乐开关；首页“功能与说明”抽屉与最终页底部各有一个“by神码咚吸 · bilibili”入口（https://b23.tv/dLxarkB，新窗口打开）。',
    '11. 项目与仓库统一命名为 Huixiang（拼音正序）。README.md 包含格式、统计口径、隐私与验证说明；示例海报（9:16 竖版，1080×1920）是虚构演示数据。',
    `12. 本版（v${version}）：海报右下角网站二维码去掉白色卡片与边框，模块直接以淡主题色融入深色页脚背景（仍可扫描）；手机端大数字（如“208.4 万”）自适应缩小，数字、单位与标签保持同一行不换行。`,
    '',
  ].join('\n'),
)

await mkdir(releaseDir, { recursive: true })
const buffer = await zip.generateAsync({
  type: 'nodebuffer',
  compression: 'DEFLATE',
  compressionOptions: { level: 9 },
})
await writeFile(outputPath, buffer)
console.log(JSON.stringify({ output: outputPath, bytes: buffer.byteLength, files: distFiles.length + 3 }, null, 2))
