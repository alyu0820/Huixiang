import { useEffect, useRef } from 'react'
import { Brand } from './Brand'
import { IconArrowUpRight, IconClose, IconInfo } from './Icons'

interface GuideDrawerProps {
  onClose: () => void
}

/**
 * v0.8.0 · 功能与说明缩减为最基础的隐私声明。
 * 只保留两句话：本地解析不上传、刷新不保留；不展开功能清单与 FAQ。
 */
export function GuideDrawer({ onClose }: GuideDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('keydown', handleKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  return (
    <div className="guide-layer">
      <div className="guide-scrim" aria-hidden="true" onClick={onClose} />
      <aside
        className="guide-drawer guide-drawer--minimal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        data-guide-drawer="true"
      >
        <header className="guide-head">
          <div>
            <span className="guide-kicker">PRIVACY · 隐私说明</span>
            <h2 id="guide-title">你的记录，只留在这里</h2>
          </div>
          <button
            ref={closeRef}
            className="guide-close"
            type="button"
            onClick={onClose}
            aria-label="关闭说明"
          >
            <IconClose size={18} />
          </button>
        </header>

        <div className="guide-body guide-body--minimal">
          <section className="guide-section guide-privacy">
            <p>聊天记录只在这个浏览器里解析，不会上传，也不需要登录。</p>
            <p>关闭或刷新页面后，解析结果不会保留；想留下纪念，请在最后一页保存年度分享海报。</p>
          </section>

          <a
            className="guide-bili"
            href="https://b23.tv/dLxarkB"
            target="_blank"
            rel="noopener noreferrer"
            data-guide-bili="true"
          >
            <span className="guide-bili-dot" aria-hidden="true" />
            by神码咚吸 · bilibili
            <IconArrowUpRight size={13} />
          </a>

          <footer className="guide-foot">
            <Brand compact />
            <p>
              <IconInfo size={14} /> 独立本地工具，非 DeepSeek 官方产品。
            </p>
          </footer>
        </div>
      </aside>
    </div>
  )
}
