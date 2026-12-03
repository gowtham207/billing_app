import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { apiError } from '@/api'
import { useSession } from '@/session'
import './SignIn.css'

const workspaceUrl = import.meta.env.VITE_WORKSPACE_URL || (import.meta.env.DEV ? 'http://localhost:5173/login' : '')

export function LoginPage() {
  const session = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [remember, setRemember] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)

  if (session.accessToken && session.user) return <Navigate to="/" replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setPending(true)
    setError('')
    try {
      await session.login(email, password, remember)
    } catch (reason) {
      setError(apiError(reason))
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  return (
    <main className="signin-page">
      <section className="signin-content" aria-labelledby="signin-title">
        <header className="signin-heading">
          <div className="signin-brand">
            <span className="signin-mark" aria-label="PeakSuite" role="img">P</span>
            <span className="signin-badge"><LockKeyhole size={12} aria-hidden="true" /> Admin console</span>
          </div>
          <h1 id="signin-title">Console sign in</h1>
          <p>Manage organizations, workspace users, and platform permissions.</p>
        </header>
        <form className="signin-form" onSubmit={submit} aria-busy={pending}>
          <label className="signin-field">
            <span>Administrator email</span>
            <input autoComplete="username" name="email" type="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <div className="signin-field">
            <div className="signin-field-heading">
              <label htmlFor="signin-password">Password</label>
              <button className="signin-link" type="button" aria-expanded={showHelp} aria-controls="signin-help" onClick={() => setShowHelp(!showHelp)}>Reset credentials</button>
            </div>
            <div className="signin-password">
              <input id="signin-password" autoComplete="current-password" name="password" type={visible ? 'text' : 'password'} placeholder="Enter console password" value={password} onChange={(event) => setPassword(event.target.value)} required />
              <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
                {visible ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          <p id="signin-help" className="signin-help" hidden={!showHelp}>Contact your platform administrator for account recovery.</p>
          <label className="signin-remember">
            <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
            Trust this browser
          </label>
          {error && <p className="signin-error" role="alert">{error}</p>}
          <button className="signin-submit" type="submit" disabled={pending}>
            {pending ? 'Signing in…' : 'Sign in to Admin console'}
            {pending ? <LoaderCircle size={16} className="motion-safe:animate-spin" aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />}
          </button>
        </form>
        <footer className="signin-footer">
          {workspaceUrl && <p>Looking for your workspace? <a className="signin-link" href={workspaceUrl}>Sign in to PeakSuite</a></p>}
          <p>Reserved for platform administrators.</p>
        </footer>
      </section>
    </main>
  )
}
