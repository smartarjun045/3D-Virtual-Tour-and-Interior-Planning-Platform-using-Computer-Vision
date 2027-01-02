import { useEffect, useState, type FormEvent } from 'react'
import { request } from './workspace'

type Status = {
  username: string
  email: string
  verified: boolean
  provider: 'google' | 'github'
  linkedAdmin: boolean
  linkedProvider: 'google' | 'github' | null
}

const providers = { google: 'Google', github: 'GitHub' }

export default function AdminPassword() {
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<Status>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  useEffect(() => {
    if (!open) return
    let active = true
    request<Status>('/admin/password')
      .then((data) => {
        if (active) setStatus(data)
      })
      .catch(() => {
        if (active)
          setError(
            'Could not load sign-in settings. Close and reopen to retry.',
          )
      })
    return () => {
      active = false
    }
  }, [open])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !status) return
    const form = new FormData(event.currentTarget)
    const password = String(form.get('new-password'))
    if (password !== form.get('confirm')) {
      setError('The passwords do not match.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await request<{ username: string }>('/admin/password', {
        username: String(form.get('username')).trim(),
        password,
      })
      setSaved(result.username)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="owner-password">
      <button
        type="button"
        disabled={busy}
        aria-expanded={open}
        onClick={() => {
          setSaved('')
          setStatus(undefined)
          setError('')
          setOpen(!open)
        }}
      >
        Admin password <span>{open ? '−' : '+'}</span>
      </button>
      {open && (
        <div>
          {error && <p role="alert">{error}</p>}
          {!status && !error && <p role="status">Checking verification…</p>}
          {status &&
            (saved ? (
              <p role="status">
                Password saved. Sign in with <b>{saved}</b> or{' '}
                <b>{status.email}</b>. Other sessions for this account have been
                signed out.
              </p>
            ) : status.linkedProvider ? (
              <p>
                This email already has a password for your{' '}
                {providers[status.linkedProvider]} workspace. Sign out and use{' '}
                {providers[status.linkedProvider]} to change it.
              </p>
            ) : !status.verified ? (
              <p>
                Sign out and select Continue with{' '}
                {status.linkedAdmin
                  ? 'Google or GitHub'
                  : providers[status.provider]}{' '}
                for {status.email}. Return here within 10 minutes to set or
                reset your password.
              </p>
            ) : (
              <form onSubmit={save}>
                <p>
                  {providers[status.provider]} verified · <b>{status.email}</b>
                </p>
                <p>
                  Use a new password for this workspace. Saving signs out other
                  sessions.{' '}
                  {status.linkedAdmin
                    ? 'Google, GitHub and password sign-in open the same admin account. Either linked provider can verify a reset.'
                    : 'Use ' +
                      providers[status.provider] +
                      ' for future resets.'}
                </p>
                <label>
                  Admin username
                  <input
                    required
                    name="username"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    pattern="[a-zA-Z0-9][a-zA-Z0-9_.\-]{2,31}"
                    maxLength={32}
                    defaultValue={
                      status.username ||
                      status.email
                        .split('@')[0]
                        .replace(/[^a-zA-Z0-9_.-]/g, '')
                        .slice(0, 32)
                    }
                  />
                </label>
                <small>
                  3–32 characters. Start with a letter or number. Dots,
                  underscores and hyphens are allowed.
                </small>
                <label>
                  New password · 15–256 characters
                  <input
                    required
                    name="new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={15}
                    maxLength={256}
                  />
                </label>
                <label>
                  Confirm password
                  <input
                    required
                    name="confirm"
                    type="password"
                    autoComplete="new-password"
                    minLength={15}
                    maxLength={256}
                  />
                </label>
                <button disabled={busy}>
                  {busy
                    ? 'Saving…'
                    : status.username
                      ? 'Update password'
                      : 'Save password'}
                </button>
              </form>
            ))}
        </div>
      )}
    </section>
  )
}
