import { useState } from 'react'
import { api } from '../api'
import { Badge, Banner, useList } from '../ui'

const ROLES = ['owner', 'customer']

// A customer login with no linked customer is a sign-up waiting for the owner's decision.
const isPending = (u) => u.role === 'customer' && u.customer_id == null

export default function Users({ me }) {
  const { rows, loading, error, reload } = useList('users.php')
  const customers = useList('customers.php')
  const [form, setForm] = useState(null)       // add/edit form
  const [accepting, setAccepting] = useState(null) // pending user being accepted
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  const pendingCount = rows.filter(isPending).length

  async function remove(u, declined = false) {
    const msg = declined
      ? `Decline ${u.username}? Their sign-up will be deleted.`
      : `Delete account ${u.username}?`
    if (!window.confirm(msg)) return
    setActionError(''); setNotice('')
    try {
      const res = await api.del(`users.php?id=${u.id}`)
      setNotice(declined ? `Declined ${u.username}.` : res.message)
      reload()
    } catch (e) {
      setActionError(e.message)
    }
  }

  return (
    <section>
      <div className="row between">
        <h1>Accounts</h1>
        {!form && !accepting && <button className="primary" onClick={() => setForm({ username: '', role: 'customer', customer_id: '' })}>Add account</button>}
      </div>
      <Banner>{error || actionError}</Banner>
      <Banner kind="ok" onClose={() => setNotice('')}>{notice}</Banner>
      {pendingCount > 0 && !accepting && (
        <p className="muted">
          {pendingCount} {pendingCount === 1 ? 'sign-up is' : 'sign-ups are'} waiting for your decision. Accept or decline below.
        </p>
      )}

      {form && (
        <UserForm
          item={form}
          customers={customers.rows}
          onCancel={() => setForm(null)}
          onSaved={(msg) => { setForm(null); setNotice(msg); reload() }}
        />
      )}

      {accepting && (
        <AcceptForm
          user={accepting}
          customers={customers.rows}
          onCancel={() => setAccepting(null)}
          onSaved={(msg) => { setAccepting(null); setNotice(msg); reload(); customers.reload() }}
        />
      )}

      {loading ? <p className="muted">Loading accounts…</p> : (
        <div className="tablewrap">
          <table>
            <thead><tr><th>Username</th><th>Role</th><th>Customer</th><th></th></tr></thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td>{u.username}{u.id === me.id && <span className="muted"> (you)</span>}</td>
                  <td>{u.role}</td>
                  <td>
                    {isPending(u)
                      ? <Badge value="pending" />
                      : (u.customer_name || <span className="muted">none</span>)}
                  </td>
                  <td className="actions">
                    {isPending(u) ? (
                      <>
                        <button className="primary" onClick={() => { setAccepting(u); setForm(null); setNotice('') }}>Accept</button>
                        <button className="danger" onClick={() => remove(u, true)}>Decline</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => { setForm({ ...u, customer_id: u.customer_id ?? '' }); setAccepting(null); setNotice('') }}>Edit</button>
                        <button className="danger" onClick={() => remove(u)}>Delete</button>
                      </>
                    )}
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

// Accepting a sign-up = create a new customer for it (default) or link it to an existing one, in one step.
function AcceptForm({ user, customers, onCancel, onSaved }) {
  const [customerId, setCustomerId] = useState('') // '' = create a new customer
  const [name, setName] = useState(user.username)
  const [limit, setLimit] = useState('0')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const creating = customerId === ''

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    const body = creating
      ? { role: 'customer', new_customer: { name, credit_limit: limit } }
      : { role: 'customer', customer_id: Number(customerId) }
    try {
      const res = await api.put(`users.php?id=${user.id}`, body)
      onSaved(res.message)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>Accept {user.username}</h2>
      <Banner>{error}</Banner>
      <div className="grid">
        <label>Customer
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">Create a new customer</option>
            {customers.map((c) => <option key={c.id} value={c.id}>Link to {c.name}</option>)}
          </select>
        </label>
        {creating && (
          <>
            <label>Customer name
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
            </label>
            <label>Credit limit (₱)
              <input type="number" min="0" step="0.01" value={limit} onChange={(e) => setLimit(e.target.value)} required />
            </label>
          </>
        )}
      </div>
      <div className="row">
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Accept account'}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function UserForm({ item, customers, onCancel, onSaved }) {
  const editing = Boolean(item.id)
  const [username, setUsername] = useState(item.username)
  const [password, setPassword] = useState('')
  const [role, setRole] = useState(item.role)
  const [customerId, setCustomerId] = useState(String(item.customer_id ?? ''))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    const link = role === 'customer' ? { customer_id: customerId ? Number(customerId) : null } : {}
    try {
      let res
      if (editing) {
        const body = { role, ...link }
        if (password) body.password = password // blank = keep the current password
        res = await api.put(`users.php?id=${item.id}`, body)
      } else {
        res = await api.post('users.php', { username, password, role, ...link })
      }
      onSaved(res.message)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>{editing ? `Edit ${item.username}` : 'Add account'}</h2>
      <Banner>{error}</Banner>
      <div className="grid">
        {!editing && (
          <label>Username
            <input value={username} onChange={(e) => setUsername(e.target.value)} maxLength={60} required />
          </label>
        )}
        <label>{editing ? 'New password' : 'Password'}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required={!editing}
                 placeholder={editing ? 'Leave blank to keep' : 'At least 8 characters'} autoComplete="new-password" />
        </label>
        <label>Role
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        {role === 'customer' && (
          <label>Linked customer (optional)
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">None (not linked yet)</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="row">
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save account'}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
