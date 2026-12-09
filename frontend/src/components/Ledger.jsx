import { useEffect, useState } from 'react'
import { api } from '../api'
import { Badge, Banner, peso } from '../ui'

// One customer's balance and full transaction history (read-only). The PHP API computes the running balance.
export default function Ledger({ customerId, onBack }) {
  const [c, setC] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get(`customers.php?id=${customerId}`)
      .then((res) => setC(res.data))
      .catch((e) => setError(e.message))
  }, [customerId])

  if (error) return <Banner>{error}</Banner>
  if (!c) return <p className="muted">Loading ledger…</p>

  return (
    <section>
      <div className="row between">
        <h1>{c.name}</h1>
        {onBack && <button onClick={onBack}>Back to customers</button>}
      </div>
      <div className="flags" style={{ marginBottom: '1rem' }}>
        {c.over_limit && <Badge value="over_limit" />}
        {c.overdue && <Badge value="overdue" />}
        {!c.over_limit && !c.overdue && <Badge value="ok" />}
      </div>

      <div className="stats">
        <div className="stat"><div className="label">Balance (utang)</div><div className="value">{peso(c.balance)}</div></div>
        <div className="stat"><div className="label">Credit limit</div><div className="value">{peso(c.credit_limit)}</div></div>
        <div className="stat"><div className="label">Available credit</div><div className="value">{peso(c.available_credit)}</div></div>
      </div>

      <h2>Transaction history</h2>
      {c.transactions.length === 0 ? <p className="muted">No transactions yet.</p> : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Type</th><th>Details</th><th>Pay by</th><th className="num">Amount</th><th className="num">Running balance</th></tr>
            </thead>
            <tbody>
              {c.transactions.map((t) => (
                <tr key={t.type + t.id}>
                  <td>{t.date}</td>
                  <td><Badge value={t.type} /></td>
                  <td>{t.description}</td>
                  <td>{t.due_date || <span className="muted">-</span>}</td>
                  <td className="num">{t.type === 'payment' ? '−' : '+'}{peso(t.amount)}</td>
                  <td className="num">{peso(t.running_balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
