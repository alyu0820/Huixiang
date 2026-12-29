import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Brand } from './Brand'
import { GuideDrawer } from './GuideDrawer'
import { PRIMARY_YEAR } from '../lib/site'
import {
  IconClock,
  IconInfo,
  IconLock,
  IconShield,
  IconSpark,
  IconUpload,
} from './Icons'

interface LandingProps {
  onChooseFile: () => void
}

const FEATURE_MINI_HEAT = Array.from({ length: 7 * 25 }, (_, index) => {
  const value = (index * 13 + Math.floor(index / 7) * 5) % 17
  if (value < 5) return 0
  if (value < 9) return 1
  if (value < 13) return 2
  if (value < 16) return 3
  return 4
})

function MiniHeatmap() {
  return (
    <div className="mini-heat" aria-hidden="true">
      {FEATURE_MINI_HEAT.map((level, index) => (
        <i key={index} className={`mini-heat-cell level-${level}`} />
      ))}
    </div>
  )
}

const PREVIEW_NATURAL_HEIGHT = 624
const PREVIEW_NATURAL_WIDTH = 500
const PREVIEW_MAX_SCALE = 1.08

/** Scales the hero preview card/rings to whatever height the desktop hero gives it. */
function useHeroPreviewScale(previewRef: RefObject<HTMLDivElement | null>, innerRef: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const preview = previewRef.current
    const inner = innerRef.current
    if (!preview || !inner) return
    let applied = 0
    const update = () => {
      let next = 1
      if (window.innerWidth >= 981) {
        const availH = preview.clientHeight
        const availW = preview.clientWidth
        if (availH > 0 && availW > 0) {
          next = Math.min(PREVIEW_MAX_SCALE, availH / PREVIEW_NATURAL_HEIGHT, availW / PREVIEW_NATURAL_WIDTH)
          next = Math.max(0.52, Number(next.toFixed(4)))
        }
      }
      if (Math.abs(next - applied) < 0.002) return
      applied = next
      inner.style.setProperty('--preview-scale', String(next))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(preview)
    window.addEventListener('resize', update)
    if (document.fonts?.ready) void document.fonts.ready.then(update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [previewRef, innerRef])
}

export function Landing({ onChooseFile }: LandingProps) {
  const [guideOpen, setGuideOpen] = useState(false)
  const previewRef = useRef<HTMLDivElement>(null)
  const previewInnerRef = useRef<HTMLDivElement>(null)
  const year = PRIMARY_YEAR
  useHeroPreviewScale(previewRef, previewInnerRef)

  return (
    <div className="landing landing--solo">
      <section className="landing-hero" id="top">
        <div className="hero-atmosphere" aria-hidden="true">
          <span className="hero-aurora hero-aurora-a" />
          <span className="hero-aurora hero-aurora-b" />
          <span className="hero-aurora hero-aurora-c" />
          <span className="hero-glow hero-glow-a" />
          <span className="hero-glow hero-glow-b" />
          <span className="hero-gridlines" />
          <span className="hero-scrim" />
        </div>

        <header className="site-header container">
          <a href="#top" className="brand-link" aria-label="回响 首页">
            <Brand />
          </a>
          <div className="header-tools">
            <button
              className="guide-trigger"
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-haspopup="dialog"
            >
              <IconInfo size={15} /> 功能与说明
            </button>
          </div>
        </header>

        <div className="container hero-layout">
          <div className="landing-hero-copy">
            <div className="eyebrow-pill">
              <span className="eyebrow-dot" />
              DeepSeek 年度对话报告
            </div>
            <h1>
              <span className="hero-line">你和</span>
              <br className="hero-br" />
              <span className="hero-line">DeepSeek，</span>
              <br className="hero-br" />
              <span className="hero-line">
                <span className="hero-em">聊出了</span>一整年。
              </span>
            </h1>
            <p className="hero-lead">
              把 DeepSeek 导出的聊天记录，在本地变成只属于你的年度报告。那些深夜的问题、写过的代码、没说完的话，值得一个回声。
            </p>
            <div className="hero-actions">
              <button className="btn btn-lime btn-large" type="button" onClick={onChooseFile}>
                <IconUpload size={21} /> 上传导出文件
              </button>
            </div>
            <p className="hero-export-hint">
              DeepSeek网页端/移动端 →「设置」→「数据管理」→「导出所有历史对话」
            </p>
            <ul className="hero-trust" aria-label="隐私承诺">
              <li>
                <IconLock size={16} /> 原始聊天不上传
              </li>
              <li>
                <IconShield size={16} /> 纯浏览器本地解析
              </li>
              <li>
                <IconSpark size={16} /> 免登录 · 免安装
              </li>
            </ul>
          </div>

          <div className="hero-preview" ref={previewRef} aria-label="DeepSeek 年度报告分享海报示例预览">
            <div className="hero-preview-inner" ref={previewInnerRef} style={{ '--preview-scale': 1 } as CSSProperties}>
            <div className="preview-ring preview-ring-one" aria-hidden="true" />
            <div className="preview-ring preview-ring-two" aria-hidden="true" />
            <div className="stack-sheet stack-sheet-back" aria-hidden="true" />
            <div className="stack-sheet stack-sheet-mid" aria-hidden="true" />
            <article className="stack-card">
              <div className="stack-card-head">
                <span className="mini-brand">回响 · DeepSeek 年度报告</span>
                <span className="stack-year">{year}</span>
              </div>
              <div className="stack-card-label">DEEPSEEK · YEAR IN DIALOGUE</div>
              <div className="stack-card-title">
                把这一年，
                <br />
                留成回声。
              </div>
              <div className="stack-persona">
                <span className="stack-persona-seal">夜</span>
                <span>
                  <b>深夜漫游者</b>
                  <small>夜晚归你，答案也归你。</small>
                </span>
              </div>
              <div className="stack-stat-row">
                <div>
                  <b>38</b>
                  <span>次对话</span>
                </div>
                <div>
                  <b>71</b>
                  <span>个活跃日</span>
                </div>
                <div>
                  <b>9</b>
                  <span>天最长连续</span>
                </div>
              </div>
              <div className="stack-heat">
                <MiniHeatmap />
              </div>
              <div className="stack-card-foot">
                <span>示例报告 · 非真实数据</span>
                <span>9 : 16</span>
              </div>
            </article>
            <div className="floating-tag floating-tag-time">
              <IconClock size={17} /> 23:00 最常开口
            </div>
            <div className="floating-tag floating-tag-word">
              <span>#</span> 代码 · 计划 · 探索
            </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="slim-footer">
        <div className="container slim-footer-inner">
          <Brand light={false} compact />
          <p>独立本地工具 · 非 DeepSeek 官方产品 · 原始聊天不上传 · © 2026 回响 Huixiang</p>
        </div>
      </footer>

      {guideOpen && <GuideDrawer onClose={() => setGuideOpen(false)} />}
    </div>
  )
}
