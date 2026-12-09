import { useState } from 'react'
import { api } from '../api'
import { Banner, addDays, peso, today, useList } from '../ui'

// One screen for both ledger entry types: kind="credit" (utang) or kind="payment".
const KIND = {
  credit:  { path: 'credits.php',  title: 'Record utang',    empty: 'No utang recorded yet.' },
  payment: { path: 'payments.php', title: 'Record payment',  empty: 'No payments recorded yet.' },
}

export default function Entries({ kind }) {
  const k = KIND[kind]
  const entries = useList(k.path)
  const customers = useList('customers.php')
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState('')

  function saved(msg) {
    setOpen(false); setNotice(msg)
    entries.reload()
    customers.reload()
  }

  return (
    <section>
      <div className="row between">
        <h1>{k.title}</h1>
        {!open && <button className="primary" onClick={() => { setOpen(true); setNotice('') }}>{kind === 'credit' ? 'New utang entry' : 'New payment'}</button>}
      </div>

      <Banner>{entries.error || customers.error}</Banner>
      <Banner kind="ok" onClose={() => setNotice('')}>{notice}</Banner>

      {open && <EntryForm kind={kind} path={k.path} customers={customers.rows} onCancel={() => setOpen(false)} onSaved={saved} />}

      {entries.loading ? <p className="muted">Loading…</p> : entries.rows.length === 0 ? <p className="muted">{k.empty}</p> : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Customer</th>{kind === 'credit' && <th>Items</th>}{kind === 'credit' && <th>Pay by</th>}<th className="num">Amount</th></tr>
            </thead>
            <tbody>
              {entries.rows.map((r) => (
                <tr key={r.id}>
                  <td>{kind === 'credit' ? r.created_at.slice(0, 10) : r.payment_date}</td>
                  <td>{r.customer_name}</td>
                  {kind === 'credit' && <td>{r.items_description}</td>}
                  {kind === 'credit' && <td>{r.due_date}</td>}
                  <td className="num">{peso(kind === 'credit' ? r.amount : r.amount_paid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

// KEY FEATURE: the form never checks the limit itself. The PHP API decides and its 409 message is shown.
function EntryForm({ kind, path, customers, onCancel, onSaved }) {
  const [customerId, setCustomerId] = useState('')
  const [items, setItems] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [due, setDue] = useState(addDays(30)) // pay-by date for a new utang (default 30 days)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const picked = customers.find((c) => String(c.id) === customerId)

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    const body = kind === 'credit'
      ? { customer_id: Number(customerId), items_description: items, amount, due_date: due }
      : { customer_id: Number(customerId), amount_paid: amount, payment_date: date }
    try {
      const res = await api.post(path, body)
      onSaved(`${res.message} ${res.customer.name}'s balance is now ${peso(res.customer.balance)}.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel stack" onSubmit={submit}>
      <Banner>{error}</Banner>
      <div className="grid">
        <label>Customer
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} required>
            <option value="">Select a customer</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        {kind === 'credit' && (
          <label>Items taken
            <input value={items} onChange={(e) => setItems(e.target.value)} maxLength={255} placeholder="e.g. Rice 1kg, cooking oil" required />
          </label>
        )}
        <label>Amount (₱)
          <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </label>
        {kind === 'credit' && (
          <label>Pay by (due date)
            <input type="date" value={due} min={today()} onChange={(e) => setDue(e.target.value)} required />
          </label>
        )}
        {kind === 'payment' && (
          <label>Payment date
            <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required />
          </label>
        )}
      </div>
      {picked && <p className="muted">Balance {peso(picked.balance)} of {peso(picked.credit_limit)} limit.</p>}
      {kind === 'credit' && <p className="muted">If the balance is not paid by the due date, the customer is marked overdue automatically.</p>}
      <div className="row">
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : kind === 'credit' ? 'Save utang' : 'Save payment'}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
