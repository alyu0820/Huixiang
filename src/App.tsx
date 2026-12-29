import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import type { AnnualDataset, ImportProgress } from './types'
import { nextFrame } from './lib/browser'
import { ExportFormatError, parseImportBlob } from './lib/parse'
import { computeAnnualDataset } from './lib/stats'
import { PRIMARY_YEAR } from './lib/site'
import { AnnualStory } from './components/AnnualStory'
import { Landing } from './components/Landing'
import { ErrorDialog, ProcessingOverlay, Toast } from './components/Overlays'

type View = 'landing' | 'processing' | 'report'

const INITIAL_PROGRESS: ImportProgress = {
  step: 'read',
  percent: 0,
  label: '正在准备读取导出文件',
}

function messageFromError(error: unknown): string {
  if (error instanceof ExportFormatError) return error.message
  if (error instanceof Error && /[\u4e00-\u9fff]/.test(error.message)) return error.message
  return '解析过程中出现了一个意外错误。请确认文件来自 DeepSeek 官方导出，或换一个较新的 Chrome / Edge / Safari 再试。'
}

export default function App() {
  const [view, setView] = useState<View>('landing')
  const [progress, setProgress] = useState<ImportProgress>(INITIAL_PROGRESS)
  const [error, setError] = useState<string | null>(null)
  const [dataset, setDataset] = useState<AnnualDataset | null>(null)
  const [primaryYear, setPrimaryYear] = useState<number | null>(null)
  const [selectedYear, setSelectedYear] = useState<number | null>(null)
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)
  const importSequence = useRef(0)
  const toastTimer = useRef<number | null>(null)

  const showToast = useCallback((message: string) => {
    setToast({ id: Date.now(), message })
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3000)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
    }
  }, [])

  useEffect(() => {
    if (view !== 'processing' && !error) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [view, error])

  function openFilePicker() {
    if (inputRef.current) {
      inputRef.current.value = ''
      inputRef.current.click()
    }
  }

  function failImport(reason: unknown, sequence: number) {
    if (sequence !== importSequence.current) return
    setView('landing')
    setError(messageFromError(reason))
  }

  async function runImportPipeline(blob: Blob, sequence: number) {
    try {
      const exported = await parseImportBlob(blob, {
        onProgress: (nextProgress) => {
          if (sequence !== importSequence.current) return
          setProgress(nextProgress)
        },
      })
      if (sequence !== importSequence.current) return
      setProgress({ step: 'stat', percent: 84, label: '正在本机统计这一年' })
      await nextFrame()
      const nextDataset = computeAnnualDataset(exported)
      if (sequence !== importSequence.current) return
      setProgress({ step: 'report', percent: 96, label: '正在整理报告与年度关键词' })
      await nextFrame()
      await new Promise((resolve) => window.setTimeout(resolve, 220))
      if (sequence !== importSequence.current) return

      // The report is always led by 2026 when the export contains it, even
      // after the calendar turns 2027. Other years are poster-only options.
      const defaultYear = nextDataset.years.includes(PRIMARY_YEAR)
        ? PRIMARY_YEAR
        : nextDataset.years[0]
      setProgress({ step: 'report', percent: 100, label: '年度报告已生成' })
      setDataset(nextDataset)
      setPrimaryYear(defaultYear)
      setSelectedYear(defaultYear)
      setError(null)
      setView('report')
      window.scrollTo(0, 0)
    } catch (reason) {
      failImport(reason, sequence)
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const sequence = ++importSequence.current
    setError(null)
    setProgress(INITIAL_PROGRESS)
    setView('processing')
    void runImportPipeline(file, sequence)
  }

  function resetToLanding() {
    importSequence.current += 1
    setView('landing')
    setDataset(null)
    setPrimaryYear(null)
    setSelectedYear(null)
    setError(null)
    setToast(null)
    setProgress(INITIAL_PROGRESS)
    window.scrollTo(0, 0)
  }

  function handleYearChange(nextYear: number) {
    // Only the poster on the final page follows this; the story stays on 2026.
    setSelectedYear(nextYear)
  }

  const primaryReport = dataset && primaryYear != null ? dataset.reports[primaryYear] : null
  const posterReport = dataset && selectedYear != null ? dataset.reports[selectedYear] : null

  return (
    <>
      <input
        ref={inputRef}
        className="visually-hidden-file"
        type="file"
        accept=".zip,.json,application/zip,application/json,application/x-zip-compressed"
        onChange={handleFileChange}
        tabIndex={-1}
        aria-hidden="true"
      />

      {view === 'landing' && <Landing onChooseFile={openFilePicker} />}

      {view === 'report' && dataset && primaryYear != null && selectedYear != null && primaryReport && posterReport && (
        <AnnualStory
          report={primaryReport}
          posterReport={posterReport}
          nickname={dataset.nickname}
          years={dataset.years}
          onYearChange={handleYearChange}
          onReset={resetToLanding}
          onToast={showToast}
        />
      )}

      {view === 'processing' && <ProcessingOverlay progress={progress} />}

      {error && (
        <ErrorDialog
          message={error}
          onRetry={openFilePicker}
          onClose={() => setError(null)}
        />
      )}

      {toast && <Toast key={toast.id} message={toast.message} />}
    </>
  )
}
