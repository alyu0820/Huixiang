interface BrandProps {
  compact?: boolean
  light?: boolean
}

export function Brand({ compact = false, light = true }: BrandProps) {
  return (
    <span className={`brand ${light ? 'brand-light' : 'brand-dark'} ${compact ? 'brand-compact' : ''}`}>
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 64 64" width="40" height="40" fill="none">
          <path d="M22 33a10 10 0 0 1 20 0" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
          <path
            d="M12 33a20 20 0 0 1 40 0"
            stroke="var(--brand-blue, #6d86ff)"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <circle cx="32" cy="35" r="4.8" fill="var(--brand-lime, #d8ff63)" />
        </svg>
      </span>
      <span className="brand-copy">
        <span className="brand-name">回响</span>
        {!compact && <span className="brand-sub">HUIXIANG · YEAR IN DIALOGUE</span>}
      </span>
    </span>
  )
}
