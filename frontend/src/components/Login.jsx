import { useState } from 'react'
import { api } from '../api'
import { Banner } from '../ui'

// Demo logins shown under the form (login mode only).
const DEMO = [
  { role: 'Owner', username: 'owner', password: 'owner@1234' },
  { role: 'Customer', username: 'customer', password: 'customer@1234' },
  { role: 'Customer', username: 'gomez', password: 'gomez123' },
]

// Password input with a Show/Hide button inside the field.
function PasswordField({ label, value, onChange, autoComplete, minLength, placeholder }) {
  const [show, setShow] = useState(false)
  return (
    <label>{label}
      <span className="pw">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          minLength={minLength}
          placeholder={placeholder}
          required
        />
        <button
          type="button"
          className="pw-toggle"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
        >
          {show ? 'Hide' : 'Show'}
        </button>
      </span>
    </label>
  )
}

export default function Login({ onLogin }) {
  const [mode, setMode] = useState('login') // 'login' | 'signup'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const signup = mode === 'signup'

  function switchMode() {
    setMode(signup ? 'login' : 'signup')
    setError('')
    setPassword('')
    setConfirm('')
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (signup && !/^[A-Za-z0-9._-]{3,}$/.test(username.trim())) {
      setError('Username must be 3 or more letters, numbers, dots, dashes or underscores. No spaces.')
      return
    }
    if (signup && password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      // Sign up creates a customer account on the PHP side (register.php), then logs in.
      if (signup) await api.post('register.php', { username, password })
      const res = await api.post('auth.php', { username, password })
      onLogin(res.user)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-bg">
      <main className="login">
        <h1>UtangBook</h1>
        <p className="muted">Sari-sari store credit ledger.</p>
        <h2 className="login-mode">{signup ? 'Create an account' : 'Log in'}</h2>
        <form onSubmit={submit} className="stack">
          <Banner>{error}</Banner>
          <label>Username
            <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" maxLength={60} required />
            {signup && <small className="muted" style={{ fontWeight: 400 }}>3 or more letters, numbers, dots, dashes or underscores. No spaces.</small>}
          </label>
          <PasswordField
            label="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={signup ? 'new-password' : 'current-password'}
            minLength={signup ? 8 : undefined}
            placeholder={signup ? 'At least 8 characters' : undefined}
          />
          {signup && (
            <PasswordField
              label="Confirm password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              minLength={8}
            />
          )}
          <button className="primary" disabled={busy}>
            {busy ? (signup ? 'Creating account…' : 'Logging in…') : signup ? 'Sign up' : 'Log in'}
          </button>
        </form>

        <p className="switch">
          {signup ? 'Already have an account?' : 'No account yet?'}{' '}
          <button type="button" className="link" onClick={switchMode}>
            {signup ? 'Log in' : 'Sign up'}
          </button>
        </p>

        {!signup && (
          <section className="demo">
            <h3>Demo accounts</h3>
            {DEMO.map((d) => (
              <div key={d.username} className="demo-row">
                <span className="demo-role">{d.role}</span>
                <span><code>{d.username}</code> / <code>{d.password}</code></span>
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  )
}
