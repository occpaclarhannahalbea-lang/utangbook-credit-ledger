import { useCallback, useEffect, useState } from 'react'
import { api } from './api'

// Today as YYYY-MM-DD in the browser's local time (what the PHP date_field() expects).
export function today() {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

// YYYY-MM-DD for n days from today (local time), e.g. addDays(30) = the default pay-by date.
export function addDays(n) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

// Philippine peso, e.g. 1250 -> ₱1,250.00
export function peso(n) {
  return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(n ?? 0)
}

export function Badge({ value }) {
  return <span className={`badge badge-${value}`}>{String(value).replace('_', ' ')}</span>
}

// kind: "error" (red) or "ok" (green). Server messages are shown as-is, including 409 rule violations.
export function Banner({ kind = 'error', children, onClose }) {
  if (!children) return null
  return (
    <div className={`banner banner-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span>{children}</span>
      {onClose && <button type="button" className="link" onClick={onClose}>Dismiss</button>}
    </div>
  )
}

// GET a list from the API: { rows, loading, error, reload }
export function useList(path) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get(path)
      setRows(res.data)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [path])
  useEffect(() => { load() }, [load])
  return { rows, loading, error, reload: load }
}
