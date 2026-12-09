import { useEffect, useState } from 'react'
import { api } from './api'
import Login from './components/Login'
import Customers from './components/Customers'
import Entries from './components/Entries'
import Ledger from './components/Ledger'
import Users from './components/Users'

// Tabs per role. The PHP API enforces the same rules (401/403); this only hides what a role can't use.
const TABS = {
  owner: [['customers', 'Customers'], ['credit', 'Record utang'], ['payment', 'Record payment'], ['users', 'Accounts']],
  customer: [['account', 'My account']],
}

export default function App() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)
  const [tab, setTab] = useState('')

  // Already logged in? (the PHP session cookie survives a page refresh)
  useEffect(() => {
    api.get('auth.php')
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setChecking(false))
  }, [])

  async function logout() {
    try { await api.del('auth.php') } finally { setUser(null); setTab('') }
  }

  if (checking) return <p className="center muted">Loading…</p>
  if (!user) return <Login onLogin={setUser} />

  const tabs = TABS[user.role] ?? []
  const active = tabs.some(([key]) => key === tab) ? tab : tabs[0]?.[0]

  let screen = null
  if (active === 'customers') screen = <Customers />
  if (active === 'credit') screen = <Entries kind="credit" />
  if (active === 'payment') screen = <Entries kind="payment" />
  if (active === 'users') screen = <Users me={user} />
  if (active === 'account') {
    screen = user.customer_id
      ? <Ledger customerId={user.customer_id} />
      : <p className="muted">Your account is waiting for the store owner to accept it. Please check back later.</p>
  }

  return (
    <>
      <header className="topbar">
        <strong className="brand">UtangBook</strong>
        <nav aria-label="Sections">
          {tabs.map(([key, label]) => (
            <button key={key} className={key === active ? 'tab on' : 'tab'} onClick={() => setTab(key)}>{label}</button>
          ))}
        </nav>
        <div className="who">
          <span>{user.username}</span>
          <button className="ghost" onClick={logout}>Log out</button>
        </div>
      </header>
      <main className="page" key={active}>{screen}</main>
    </>
  )
}
