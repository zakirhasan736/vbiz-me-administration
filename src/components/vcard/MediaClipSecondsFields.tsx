import { clipInputValue, parseClipClock } from '@/lib/mediaClip'
import { useEffect, useRef, useState, type ReactNode } from 'react'

type Props = {
  startSeconds: number
  endSeconds: number | null
  onChange: (clip: { startSeconds: number; endSeconds: number | null }) => void
  inputClassName: string
  labelClassName?: string
}

/** Start / end as 00:00:00. A zero end means play through. */
export function MediaClipSecondsFields({
  startSeconds,
  endSeconds,
  onChange,
  inputClassName,
  labelClassName = 'pl-1 text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400',
}: Props) {
  const startRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLInputElement>(null)
  const [startText, setStartText] = useState(() => clipInputValue(startSeconds))
  const [endText, setEndText] = useState(() => clipInputValue(endSeconds))

  useEffect(() => {
    if (document.activeElement !== startRef.current) setStartText(clipInputValue(startSeconds))
  }, [startSeconds])

  useEffect(() => {
    if (document.activeElement !== endRef.current) setEndText(clipInputValue(endSeconds))
  }, [endSeconds])

  const commit = (start: number, end: number) => {
    onChange({ startSeconds: start, endSeconds: end > 0 ? end : null })
  }

  const field = (
    label: string,
    value: string,
    inputRef: { current: HTMLInputElement | null },
    onValue: (next: string) => void,
    onBlur: () => void
  ): ReactNode => (
    <div className="group flex w-full flex-col space-y-1.5">
      <label className={labelClassName}>{label}</label>
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        placeholder="00:00:00"
        value={value}
        onChange={(event) => onValue(event.target.value)}
        onBlur={onBlur}
        className={inputClassName}
      />
    </div>
  )

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-6">
        {field(
          'Start time',
          startText,
          startRef,
          (next) => {
            setStartText(next)
            const start = parseClipClock(next)
            const end = parseClipClock(endText)
            if (start == null || end == null) return
            commit(start, end)
          },
          () => {
            const start = parseClipClock(startText)
            if (start == null) {
              setStartText(clipInputValue(startSeconds))
              return
            }
            setStartText(clipInputValue(start))
            const end = parseClipClock(endText)
            commit(start, end ?? endSeconds ?? 0)
          }
        )}
        {field(
          'End time',
          endText,
          endRef,
          (next) => {
            setEndText(next)
            const start = parseClipClock(startText)
            const end = parseClipClock(next)
            if (start == null || end == null) return
            commit(start, end)
          },
          () => {
            const end = parseClipClock(endText)
            if (end == null) {
              setEndText(clipInputValue(endSeconds))
              return
            }
            setEndText(clipInputValue(end))
            const start = parseClipClock(startText)
            commit(start ?? startSeconds, end)
          }
        )}
      </div>
      <p className="pl-1 text-[11px] font-medium text-slate-400">
        Hours : minutes : seconds. End 00:00:00 plays through.
      </p>
    </div>
  )
}
