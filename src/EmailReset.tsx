import { passwordMin } from './passwordPolicy'
import { useEffect, useState, type FormEvent } from 'react'
import { request } from './workspace'

type Proof = { ticket: string; choices: { id: string; kind: string }[] }
const labels: Record<string, string> = {
  email: 'Email', google: 'Google', github: 'GitHub', admin: 'Admin',
}

export default function EmailReset({ initial, onSaved, onStep }: {
  initial: string
  onSaved: (email: string) => void
  onStep: (active: boolean) => void
}) {
  const [email, setEmail] = useState(initial.includes('@') ? initial : '')
  const [sent, setSent] = useState(false)
  const [proof, setProof] = useState<Proof>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retryAt, setRetryAt] = useState(0)
  const [wait, setWait] = useState(0)
  const [generation, setGeneration] = useState(0)
  useEffect(() => {
    if (!retryAt) return
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000))
      setWait(seconds)
      if (!seconds) setRetryAt(0)
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [retryAt])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    setError('')
    setBusy(true)
    try {
      if (proof) {
        const password = String(form.get('password'))
        if (password !== form.get('confirm')) throw Error('Passwords do not match.')
        await request('/reset/finish', {
          password, ticket: proof.ticket, account: form.get('account') || proof.choices[0].id,
        }, '')
        onSaved(email)
      } else if (sent && !(event.nativeEvent as SubmitEvent).submitter?.hasAttribute('data-resend')) {
        setProof(await request<Proof>('/reset/verify', { email, code: form.get('code') }, ''))
      } else {
        await request('/reset/request', { email: email.trim() }, '')
        setEmail(email.trim())
        setSent(true)
        onStep(true)
        setGeneration(n => n + 1)
        setRetryAt(Date.now() + 60000)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="owner-password email-reset">
    <form key={proof ? 'password' : sent ? 'otp' + generation : 'email'} onSubmit={submit}>
      {proof ? <>
        <p>Verified · {email}</p>
        {proof.choices.length > 1 && <label>Choose a workspace
          <select name="account" required defaultValue="">
            <option disabled value="">Select workspace</option>
            {proof.choices.map(({id, kind}) => <option key={id} value={id}>{labels[kind]}</option>)}
          </select>
        </label>}
        <input hidden readOnly autoComplete="username" value={email}/>
        <label>New password · {passwordMin}–256 characters
          <input required type="password" autoComplete="new-password" name="password" minLength={passwordMin} maxLength={256}/>
        </label>
        <label>Confirm password
          <input required type="password" autoComplete="new-password" name="confirm" minLength={passwordMin} maxLength={256}/>
        </label>
        <small>Saving signs you out on all devices.</small>
      </> : sent ? <>
        <p role="status">If {email} is registered, check your inbox and spam for the latest six-digit code from Neon. It expires in 5 minutes.</p>
        <label>Email verification code
          <input required name="code" autoFocus autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} placeholder="000000"/>
        </label>
      </> : <label>Registered email
        <input required type="email" autoComplete="email" value={email} maxLength={254} onChange={e => setEmail(e.target.value)}/>
      </label>}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>{busy ? 'Please wait…' : proof ? 'Save new password' : sent ? 'Verify code' : 'Send email code'}</button>
      {sent && !proof && <button data-resend formNoValidate disabled={busy || wait > 0}>
        {wait ? 'Resend in ' + wait + 's' : 'Resend code'}
      </button>}
      {sent && <button type="button" disabled={busy} onClick={() => {
        setSent(false); setProof(undefined); setError(''); onStep(false)
      }}>Start over</button>}
    </form>
  </div>
}
