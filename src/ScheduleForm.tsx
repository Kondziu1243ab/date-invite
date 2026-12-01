import { useRef, useState } from 'react'

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

type ScheduleFormProps = {
  onScheduled: (date: string) => void
  isSending?: boolean
}

export default function ScheduleForm({
  onScheduled,
  isSending = false,
}: ScheduleFormProps) {
  const [date, setDate] = useState('')
  const [error, setError] = useState('')
  const dateInputRef = useRef<HTMLInputElement>(null)

  function openDatePicker() {
    const input = dateInputRef.current
    if (!input || isSending) return
    try {
      input.showPicker?.()
    } catch {
      // Fallback for browsers that disallow or do not support showPicker()
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!date) {
      setError('Please pick a date first!')
      return
    }
    setError('')
    onScheduled(date)
  }

  return (
    <div className="schedule-form date-step">
      <p className="invite-text text-center date-title">
        When are you free?
      </p>
      <p className="date-subtitle">
        Pick a day that works for our date.
      </p>

      <form onSubmit={handleSubmit} className="date-form">
        <label className="form-field">
          <input
            ref={dateInputRef}
            type="date"
            className="form-input date-input"
            min={todayIso()}
            value={date}
            onClick={openDatePicker}
            onChange={(e) => {
              setDate(e.target.value)
              setError('')
            }}
            disabled={isSending}
            autoFocus
          />
        </label>

        {error ? <p className="form-error">{error}</p> : null}

        <button
          type="submit"
          className="btn btn-primary btn-date-confirm"
          disabled={!date || isSending}
        >
          {isSending ? 'Saving date...' : 'Lock it in'}
        </button>
      </form>
    </div>
  )
}
