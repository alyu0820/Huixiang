import { useEffect, useRef } from 'react'
import type { ImportProgress } from '../types'
import { IconArrowUpRight, IconClose, IconLock, IconRefresh, IconUpload } from './Icons'

const PROCESS_STEPS = [
  { step: 'read', label: '读取导出文件' },
  { step: 'unpack', label: '解开并识别对话' },
  { step: 'stat', label: '在本机统计' },
  { step: 'report', label: '生成年度报告' },
] as const

export function ProcessingOverlay({ progress }: { progress: ImportProgress }) {
  const activeIndex = Math.max(
    0,
    PROCESS_STEPS.findIndex((item) => item.step === progress.step),
  )
  const clampedPercent = Math.max(0, Math.min(100, progress.percent))
  return (
    <div className="modal-backdrop processing-backdrop" role="dialog" aria-modal="true" aria-labelledby="processing-title">
      <div className="processing-window">
        <div className="processing-topline">
          <span className="processing-badge">
            <i />
            LOCAL COMPUTING
          </span>
          <span className="processing-private">
            <IconLock size={16} /> 原文不离开此页面
          </span>
        </div>
        <div className="processing-copy">
          <h2 id="processing-title">正在把这一年的对话，拼回成故事。</h2>
          <p>{progress.label}</p>
        </div>
        <div
          className="processing-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={clampedPercent}
          aria-label="解析进度"
        >
          <span style={{ width: `${clampedPercent}%` }} />
        </div>
        <div className="processing-percent-row">
          <span>{String(clampedPercent).padStart(2, '0')}%</span>
          <small>所有计算都在这个浏览器标签页里完成</small>
        </div>
        <ol className="processing-steps">
          {PROCESS_STEPS.map((item, index) => {
            const state = index < activeIndex ? 'done' : index === activeIndex ? 'active' : 'waiting'
            return (
              <li key={item.step} className={`is-${state}`}>
                <span className="processing-step-index">{state === 'done' ? '✓' : `0${index + 1}`}</span>
                <span>{item.label}</span>
              </li>
            )
          })}
        </ol>
        <div className="processing-foot">
          <span className="processing-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>较大的导出包可能需要一点时间。请不要关闭这个标签页。</span>
        </div>
      </div>
    </div>
  )
}

export function ErrorDialog({
  message,
  onRetry,
  onClose,
  externalUrl = null,
}: {
  message: string
  onRetry: () => void
  onClose: () => void
  externalUrl?: string | null
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    dialogRef.current?.focus()
    return () => previous?.focus?.()
  }, [])
  return (
    <div className="modal-backdrop error-backdrop" role="presentation" onClick={onClose}>
      <div
        className="error-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="error-title"
        aria-describedby="error-message"
        tabIndex={-1}
        ref={dialogRef}
        onClick={(event) => event.stopPropagation()}
      >
        <button className="modal-close error-close" type="button" onClick={onClose} aria-label="关闭提示">
          <IconClose size={20} />
        </button>
        <span className="error-glyph">?</span>
        <span className="section-kicker">NO ECHO THIS TIME</span>
        <h2 id="error-title">这次没有读出来。</h2>
        <p id="error-message">{message}</p>
        <div className="error-actions">
          {externalUrl && (
            <button
              className="btn btn-ink error-open-link"
              type="button"
              onClick={() => window.open(externalUrl, '_blank', 'noopener,noreferrer')}
            >
              <IconArrowUpRight size={18} /> 在浏览器打开链接
            </button>
          )}
          <button className={externalUrl ? 'btn btn-outline' : 'btn btn-ink'} type="button" onClick={onRetry}>
            <IconUpload size={18} /> {externalUrl ? '选择已下载的 ZIP' : '重新选择文件'}
          </button>
          <button className="btn btn-outline" type="button" onClick={onClose}>
            <IconRefresh size={18} /> 回到首页
          </button>
        </div>
        <small>如果文件来自旧版本或二次整理，请在报告下方保留原始导出包，不要尝试改字段后反复导入。</small>
      </div>
    </div>
  )
}

export function Toast({ message }: { message: string }) {
  return (
    <div className="toast" role="status" aria-live="polite">
      <span>✓</span>
      {message}
    </div>
  )
}
