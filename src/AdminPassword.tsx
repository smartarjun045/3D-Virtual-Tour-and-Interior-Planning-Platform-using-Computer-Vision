import { passwordMin } from './passwordPolicy'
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

export default function AdminPassword({ recovery, onSaved }: {
  recovery?: import('./workspace').Session
  onSaved?: (email: string) => void
} = {}) {
  const personal = recovery && recovery.user.role !== 'admin'
  const token = recovery?.token
  const [open, setOpen] = useState(!!recovery)
  const [status, setStatus] = useState<Status>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  useEffect(() => {
    if (!open) return
    let active = true
    if (personal && recovery) {
      setStatus({ username: '', email: recovery.user.email, provider: 'google',
        verified: true, linkedAdmin: false, linkedProvider: null })
      return
    }
    request<Status>('/admin/password', undefined, token)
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
  }, [open, personal, recovery, token])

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
      const result = await request<{ username: string }>(
        personal ? '/recover' : '/admin/password',
        personal ? { password } : { username: String(form.get('username')).trim(), password },
        token,
      )
      if (onSaved) return onSaved(status.email)
      setSaved(result.username)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="owner-password">
      {!recovery && <button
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
      </button>}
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
              <p>Verification expired. Please verify again.</p>
            ) : (
              <form onSubmit={save}>
                <p>
                  {providers[status.provider]} verified · <b>{status.email}</b>
                </p>
                <p>
                  Saving a new password signs out other sessions.
                </p>
                {!personal && <>
                <label>
                  Username
                  <input
                    readOnly={!!recovery && !!status.username}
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
                </>}
                <label>
                  New password · {passwordMin}–256 characters
                  <input
                    required
                    name="new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={passwordMin}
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
                    minLength={passwordMin}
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
