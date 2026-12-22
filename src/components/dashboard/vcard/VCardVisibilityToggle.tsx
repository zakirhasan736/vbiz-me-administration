'use client'

type VCardVisibilityToggleProps = {
  id: string
  checked: boolean
  disabled?: boolean
  /** When true, clicks toast via onLockedAttempt instead of toggling. */
  locked?: boolean
  title?: string
  onChange: (next: boolean) => void
  onLockedAttempt?: () => void
  compact?: boolean
  /** Small label above / beside the switch. */
  label?: string
  /** Screen-reader name of the switch. */
  ariaLabel?: string
  /** Optional words for the off / on state, shown next to the label (e.g. Private / Public). */
  stateLabels?: [string, string]
}

export function VCardVisibilityToggle({
  id,
  checked,
  disabled,
  locked,
  title,
  onChange,
  onLockedAttempt,
  compact,
  label = 'Visibility',
  ariaLabel = 'Card visibility',
  stateLabels,
}: VCardVisibilityToggleProps) {
  const isInteractionDisabled = Boolean(disabled) && !locked

  return (
    <div
      className={
        compact
          ? 'flex shrink-0 flex-col items-end gap-1'
          : 'flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 whitespace-nowrap shadow-sm dark:border-white/5 dark:bg-white/5'
      }
      onClick={(e) => {
        e.stopPropagation()
        if (locked) {
          onLockedAttempt?.()
        }
      }}
      title={title}
    >
      <span
        className={
          compact
            ? 'text-[8px] font-semibold tracking-widest text-slate-500 uppercase dark:text-slate-400'
            : 'pointer-events-none text-[10px] font-semibold tracking-widest text-slate-500 uppercase dark:text-slate-400'
        }
      >
        {label}
        {stateLabels ? (
          <span className={checked ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}>
            {' · '}
            {checked ? stateLabels[1] : stateLabels[0]}
          </span>
        ) : null}
      </span>
      <label
        htmlFor={id}
        className={`group flex items-center justify-center ${locked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <div className="relative flex items-center justify-center">
          <input
            id={id}
            type="checkbox"
            role="switch"
            aria-checked={checked}
            aria-label={ariaLabel}
            checked={checked}
            disabled={isInteractionDisabled || locked}
            onChange={(e) => {
              if (locked) {
                e.preventDefault()
                onLockedAttempt?.()
                return
              }
              onChange(e.target.checked)
            }}
            className="peer sr-only"
          />
          <div
            className={`peer h-6 w-10 shrink-0 overflow-hidden rounded-full bg-slate-200 shadow-sm peer-checked:bg-emerald-500 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-emerald-500 after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:border after:border-slate-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-4 peer-checked:after:border-white dark:bg-slate-700 ${
              locked || isInteractionDisabled ? 'opacity-50' : ''
            }`}
          />
        </div>
      </label>
    </div>
  )
}
