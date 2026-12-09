import { useState } from 'react'
import { api } from '../api'
import { Badge, Banner, peso, useList } from '../ui'
import Ledger from './Ledger'

export default function Customers() {
  const { rows, loading, error, reload } = useList('customers.php')
  const [form, setForm] = useState(null)       // add/edit form
  const [viewing, setViewing] = useState(null) // customer id whose ledger is open
  const [filter, setFilter] = useState('all')  // all | overdue | over_limit
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  if (viewing) return <Ledger customerId={viewing} onBack={() => setViewing(null)} />

  async function remove(c) {
    if (!window.confirm(`Delete ${c.name}? This also deletes all of their utang, payments and login accounts. It cannot be undone.`)) return
    setActionError(''); setNotice('')
    try {
      const res = await api.del(`customers.php?id=${c.id}`)
      setNotice(res.message)
      reload()
    } catch (e) {
      setActionError(e.message)
    }
  }

  const shown = rows.filter((c) => filter === 'all' || c[filter])

  return (
    <section>
      <div className="row between">
        <h1>Customers</h1>
        <div className="row">
          <label className="inline">Show
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">all customers</option>
              <option value="overdue">overdue only</option>
              <option value="over_limit">over limit only</option>
            </select>
          </label>
          {!form && <button className="primary" onClick={() => setForm({ name: '', phone: '', address: '', credit_limit: '' })}>Add customer</button>}
        </div>
      </div>

      <Banner>{error || actionError}</Banner>
      <Banner kind="ok" onClose={() => setNotice('')}>{notice}</Banner>

      {form && (
        <CustomerForm
          item={form}
          onCancel={() => setForm(null)}
          onSaved={(msg) => { setForm(null); setNotice(msg); reload() }}
        />
      )}

      {loading ? <p className="muted">Loading customers…</p> : shown.length === 0 ? (
        <p className="muted">{rows.length === 0 ? 'No customers yet. Use “Add customer” to start your ledger.' : 'No customers match this filter.'}</p>
      ) : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr><th>Name</th><th>Phone</th><th className="num">Credit limit</th><th className="num">Balance</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{c.phone || <span className="muted">none</span>}</td>
                  <td className="num">{peso(c.credit_limit)}</td>
                  <td className="num">{peso(c.balance)}</td>
                  <td>
                    <div className="flags">
                      {c.over_limit && <Badge value="over_limit" />}
                      {c.overdue && <Badge value="overdue" />}
                      {!c.over_limit && !c.overdue && <Badge value="ok" />}
                    </div>
                  </td>
                  <td className="actions">
                    <button onClick={() => setViewing(c.id)}>Ledger</button>
                    <button onClick={() => { setForm(c); setNotice('') }}>Edit</button>
                    <button className="danger" onClick={() => remove(c)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function CustomerForm({ item, onCancel, onSaved }) {
  const editing = Boolean(item.id)
  const [f, setF] = useState({ name: item.name, phone: item.phone ?? '', address: item.address ?? '', credit_limit: item.credit_limit })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const res = editing ? await api.put(`customers.php?id=${item.id}`, f) : await api.post('customers.php', f)
      onSaved(res.message)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>{editing ? `Edit ${item.name}` : 'Add customer'}</h2>
      <Banner>{error}</Banner>
      <div className="grid">
        <label>Name
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={100} required />
        </label>
        <label>Phone
          <input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} maxLength={30} />
        </label>
        <label>Address
          <input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} maxLength={255} />
        </label>
        <label>Credit limit (₱)
          <input type="number" min="0" step="0.01" value={f.credit_limit} onChange={(e) => setF({ ...f, credit_limit: e.target.value })} required />
        </label>
      </div>
      <div className="row">
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save customer'}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
