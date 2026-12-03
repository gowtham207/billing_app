import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Building2, Boxes, Eye, EyeOff, GitBranch, LoaderCircle, Receipt, Users } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { BrandLockup } from '@/components/brand/BrandMark'
import { Button, StatusBadge, useToast } from '@/components/common/ui'
import { useSession } from '@/hooks/session'
import { apiError } from '@/services/api'
import { organizationService } from '@/services/organization.service'
import type { Membership } from '@/types/api'

import './SignIn.css'

const adminUrl = import.meta.env.VITE_ADMIN_URL || (import.meta.env.DEV ? 'http://localhost:5175/login' : '')

export function LoginPage() {
  const session = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [remember, setRemember] = useState(true)
  const [showHelp, setShowHelp] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const submitting = useRef(false)

  if (session.accessToken) return <Navigate to={needsWorkspaceChoice(session) ? '/select-organization' : '/'} replace />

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
          </div>
          <h1 id="signin-title">Sign in to PeakSuite</h1>
          <p>Billing, CRM, and daily operations for your team.</p>
        </header>
        <form className="signin-form" onSubmit={submit} aria-busy={pending}>
          <label className="signin-field">
            <span>Work email</span>
            <input autoComplete="username" name="email" type="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <div className="signin-field">
            <div className="signin-field-heading">
              <label htmlFor="signin-password">Password</label>
              <button className="signin-link" type="button" aria-expanded={showHelp} aria-controls="signin-help" onClick={() => setShowHelp(!showHelp)}>Forgot password?</button>
            </div>
            <div className="signin-password">
              <input id="signin-password" autoComplete="current-password" name="password" type={visible ? 'text' : 'password'} placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} required />
              <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
                {visible ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          <p id="signin-help" className="signin-help" hidden={!showHelp}>Ask your workspace administrator to reset your password.</p>
          <label className="signin-remember">
            <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
            Keep me signed in
          </label>
          {error && <p className="signin-error" role="alert">{error}</p>}
          <button className="signin-submit" type="submit" disabled={pending}>
            {pending ? 'Signing in…' : 'Sign in to Workspace'}
            {pending ? <LoaderCircle size={16} className="motion-safe:animate-spin" aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />}
          </button>
        </form>
        <footer className="signin-footer">
          {adminUrl && <p>Platform administrator? <a className="signin-link" href={adminUrl}>Sign in to Admin console</a></p>}
          <p>PeakSuite Workspace · Technology Peak</p>
        </footer>
      </section>
    </main>
  )
}

export function needsOrganizationChoice(organizations: Membership[], organizationId: string | null) {
  return !organizationId && organizations.some(isActiveOrganization)
}

function isActiveOrganization(organization: Membership) {
  return organization.status === 'active' && organization.member_status === 'active'
}

export function needsWorkspaceChoice(session: { organizations: Membership[]; organizationId: string | null; branchChosen: boolean }) {
  return needsOrganizationChoice(session.organizations, session.organizationId) || (Boolean(session.organizationId) && !session.branchChosen)
}

export function SelectOrganizationPage() {
  const session = useSession()
  const navigate = useNavigate()
  const toast = useToast()
  const [pending, setPending] = useState('')
  const [changingOrganization, setChangingOrganization] = useState(false)
  const choosingOrganization = changingOrganization || needsOrganizationChoice(session.organizations, session.organizationId)
  const branches = useQuery({
    queryKey: ['branches', session.organizationId],
    enabled: Boolean(session.organizationId) && !choosingOrganization,
    queryFn: () => organizationService.branches(session.organizationId!),
  })
  useEffect(() => {
    if (choosingOrganization || !branches.data || session.branchChosen) return
    if (branches.data.length === 0) session.skipBranch()
    if (branches.data.length === 1) session.setBranchId(branches.data[0].id)
  }, [branches.data, choosingOrganization, session])
  if (!session.ready) return <p className="grid min-h-screen place-items-center bg-canvas text-sm text-muted">Loading session…</p>
  if (!session.accessToken) return <Navigate to="/login" replace />
  if (!needsWorkspaceChoice(session)) return <Navigate to="/" replace />
  const activeOrganizations = session.organizations.filter(isActiveOrganization)
  const currentOrganization = activeOrganizations.find((organization) => organization.id === session.organizationId)
  return (
    <AuthCard
      title={choosingOrganization ? 'Choose an organization' : 'Choose a branch'}
      subtitle={choosingOrganization ? 'Select the organization you want to open.' : `Select the branch for ${currentOrganization?.display_name || 'this organization'}.`}
    >
      {choosingOrganization ? (
        <div className="space-y-2">
          {session.organizations.map((organization) => {
            const selectable = isActiveOrganization(organization)
            return (
              <button
                key={organization.id}
                type="button"
                disabled={!selectable || pending === organization.id}
                className="flex w-full items-center gap-3 rounded-xl border border-line px-3 py-3 text-left hover:bg-brand/10 disabled:cursor-not-allowed disabled:opacity-60"
                onClick={async () => {
                  setPending(organization.id)
                  try {
                    await session.switchOrganization(organization.id)
                    setChangingOrganization(false)
                  } catch (error) {
                    toast(apiError(error), 'error')
                  } finally {
                    setPending('')
                  }
                }}
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand"><Building2 size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{organization.display_name}</span>
                  <span className="block truncate text-xs text-muted">{organization.code}</span>
                </span>
                <StatusBadge value={organization.member_status} />
              </button>
            )
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {branches.isLoading ? <p className="text-sm text-muted">Loading branches…</p> : null}
          {(branches.data ?? []).map((branch) => (
            <button
              key={branch.id}
              type="button"
              className="flex w-full items-center gap-3 rounded-xl border border-line px-3 py-3 text-left hover:bg-brand/10"
              onClick={() => {
                session.setBranchId(branch.id)
                navigate('/')
              }}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand"><GitBranch size={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{branch.name}</span>
                <span className="block truncate text-xs text-muted">{branch.code}</span>
              </span>
            </button>
          ))}
          {activeOrganizations.length > 1 ? <Button className="w-full" variant="secondary" onClick={() => setChangingOrganization(true)}>Change organization</Button> : null}
        </div>
      )}
      <Button className="mt-4 w-full" variant="ghost" onClick={() => session.logout().then(() => navigate('/login'))}>Sign out</Button>
    </AuthCard>
  )
}

function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,0.9fr)_minmax(22rem,1fr)]">
      <aside className="hidden flex-col justify-between bg-sidebar px-10 py-12 text-white lg:flex">
        <BrandLockup tone="light" />
        <div className="max-w-md">
          <p className="text-3xl leading-tight font-semibold tracking-tight">One Platform. Every Business Operation.</p>
          <ul className="mt-8 space-y-4 text-sm text-white/75">
            <li className="flex items-center gap-3"><Users size={16} className="text-cyan" /> CRM pipeline and customer records</li>
            <li className="flex items-center gap-3"><Boxes size={16} className="text-cyan" /> Inventory, stock, and warehouses</li>
            <li className="flex items-center gap-3"><Receipt size={16} className="text-cyan" /> Billing, payments, and reports</li>
          </ul>
        </div>
        <p className="text-xs text-white/50">PeakSuite by Technology Peak</p>
      </aside>
      <div className="flex items-center justify-center bg-canvas p-4 sm:p-8">
        <div className="panel w-full max-w-md p-6 sm:p-8">
          <div className="mb-6 lg:hidden">
            <BrandLockup />
            <p className="mt-3 text-sm text-muted">One Platform. Every Business Operation.</p>
          </div>
          <h1 className="text-xl font-semibold">{title}</h1>
          <p className="mt-1 mb-5 text-sm text-muted">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  )
}
