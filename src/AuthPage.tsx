import { passwordMin } from './passwordPolicy'
import EmailReset from './EmailReset'
import AdminPassword from './AdminPassword'
import './recovery.css'
import React, { useState } from 'react'
import type { Role, User } from './types'
import { request, type Session } from './workspace'
import { GOOGLE_CLIENT_ID, triggerGitHubOAuth, triggerGoogleOAuth } from './authService'

interface AuthProps {
  onSignIn: (session: Session, remember?:boolean) => Promise<void>
  onClose?: () => void
  initialMode?: 'signin' | 'register'
}

export default function AuthPage({ onSignIn, onClose, initialMode = 'signin' }: AuthProps) {
  const [mode, setMode] = useState<'signin' | 'register'>(initialMode)
  
  React.useEffect(() => {
    if (!GOOGLE_CLIENT_ID || document.getElementById('google-identity')) return
    const script = document.createElement('script')
    script.id = 'google-identity'
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onerror = () => script.remove()
    document.head.appendChild(script)
  }, [])

  // Sign In Form State
  const [signInEmail, setSignInEmail] = useState('')
  const [signInPassword, setSignInPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  
  // Register Form State
  const [regName, setRegName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regRole, setRegRole] = useState<Role>('buyer')
  const [regAgreed, setRegAgreed] = useState(true)

  const [isAuthenticating, setIsAuthenticating] = useState<string | null>(null)

  // Feedback / Status
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  async function authenticate(e: React.FormEvent) {
    e.preventDefault()
    if(isAuthenticating)return
    setErrorMsg('')
    setIsAuthenticating('email')
    try {
      if(mode==='register'&&!regAgreed)throw Error('Please accept the terms to continue.')
      const session=await request<Session>(mode==='signin'?'/login':'/register',
        mode==='signin'?{email:signInEmail.trim(),password:signInPassword}:
        {name:regName.trim(),email:regEmail.trim(),password:regPassword,role:regRole},'')
      await onSignIn(session,mode==='signin'&&rememberMe)
    } catch(error){
      setErrorMsg(error instanceof Error?error.message:'Please try again.')
    } finally {setIsAuthenticating(null)}
  }

  const [codeStep, setCodeStep] = useState(false)
  const [recovering, setRecovering] = useState(false)
  const [verified, setVerified] = useState<Session>()
  React.useEffect(() => {
    if (verified) return () => {
      void request('/logout', {}, verified.token).catch(() => {})
    }
  }, [verified])

  function recoveryMode(active: boolean, email?: string) {
    setVerified(undefined)
    setCodeStep(false)
    setRecovering(active)
    setSignInPassword('')
    setShowPassword(false)
    setErrorMsg('')
    setSuccessMsg(email ? 'Password saved. Sign in with your new password.' : '')
    if (email) setSignInEmail(email)
  }

  async function finishProvider(session: Session) {
    if (!recovering) return onSignIn(session, rememberMe)
    setIsAuthenticating(null)
    if (session.user.role !== 'admin' &&
        (session.user.provider !== 'google' || !session.user.email.toLowerCase().endsWith('@gmail.com'))) {
      void request('/logout', {}, session.token).catch(() => {})
      throw Error('For email registrations, verify the matching Gmail address. Otherwise use your usual sign-in method.')
    }
    setVerified(session)
  }

  // Live Real-Time Google OAuth
  const handleGoogleClick = async () => {
    setErrorMsg('')
    setSuccessMsg('')
    setIsAuthenticating('google')
    try {
      const user = await triggerGoogleOAuth(regRole || 'buyer')
      await finishProvider(user)
    } catch (err: any) {
      setIsAuthenticating(null)
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed. Please retry.')
    }
  }

  const handleGitHubClick = async () => {
    setErrorMsg('')
    setSuccessMsg('')
    setIsAuthenticating('github')
    try {
      const user = await triggerGitHubOAuth(regRole)
      await finishProvider(user)
    } catch (error) {
      setIsAuthenticating(null)
      setErrorMsg(
        error instanceof Error ? error.message : 'GitHub sign-in failed. Please retry.',
      )
    }
  }

  return (
    <div className="account-shell" style={{
      minHeight: '100vh',
      width: '100%',
      background: 'linear-gradient(135deg, #090d16 0%, #0f172a 50%, #172033 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '28px 16px',
      color: '#f8fafc',
      position: 'relative',
      overflow: 'hidden'
    }}>
      <div className="account-wrap"><div className="account-image"><span>3D Interior Planning Platform</span><h2>Make it yours.</h2><p>Bring in your plan, arrange the rooms and keep your designs in your private workspace.</p></div>
        {/* Right Side: Auth Form */}
        <div style={{
          flex: '1 1 55%',
          padding: '40px 38px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          background: 'rgba(15, 23, 42, 0.7)'
        }}>
          {onClose && (
            <button
              onClick={onClose}
              aria-label="Close"
              style={{
                position: 'absolute',
                top: '20px',
                right: '20px',
                background: 'rgba(255, 255, 255, 0.08)',
                border: 'none',
                color: '#94a3b8',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                fontSize: '16px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              ✕
            </button>
          )}

          {recovering ? <div className="recovery">
            <h2>Reset password</h2>
            {verified ? <AdminPassword recovery={verified} onSaved={email => recoveryMode(false, email)} />
              : <EmailReset initial={signInEmail} onSaved={email => recoveryMode(false, email)}
                  onStep={active => { setCodeStep(active); setErrorMsg('') }} />}
            {!verified && !codeStep && <p className="reset-alternative">Or verify with a linked account</p>}
          </div> : <>
          {/* Mode Switcher Tabs */}
          <div style={{
            display: 'flex',
            background: '#1e293b',
            borderRadius: '10px',
            padding: '4px',
            marginBottom: '22px',
            border: '1px solid #334155'
          }}>
            <button
              onClick={() => { setShowPassword(false); setMode('signin'); setErrorMsg(''); setSuccessMsg(''); }}
              style={{
                flex: 1,
                padding: '10px',
                background: mode === 'signin' ? '#3b82f6' : 'transparent',
                color: mode === 'signin' ? '#ffffff' : '#94a3b8',
                border: 'none',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
            >
              Sign In
            </button>
            <button
              onClick={() => { setShowPassword(false); setMode('register'); setErrorMsg(''); setSuccessMsg(''); }}
              style={{
                flex: 1,
                padding: '10px',
                background: mode === 'register' ? '#3b82f6' : 'transparent',
                color: mode === 'register' ? '#ffffff' : '#94a3b8',
                border: 'none',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
            >
              Register
            </button>
          </div>

          </>}
          {!verified && !codeStep && <>
          {/* Real-Time OAuth Buttons (Google & GitHub) */}
          <div className="provider-buttons" style={{ display: 'flex', gap: '12px', marginBottom: '18px' }}>
            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={!!isAuthenticating}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                padding: '12px 14px',
                background: '#ffffff',
                color: '#1e293b',
                border: 'none',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                transition: 'transform 0.15s ease'
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.17 0 9.97 0 12s.45 3.83 1.25 5.42l4.03-3.15z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
              </svg>
              <span>{isAuthenticating === 'google' ? 'Authorizing Google…' : 'Continue with Google'}</span>
            </button>

            <button
              type="button"
              onClick={handleGitHubClick}
              disabled={!!isAuthenticating}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                padding: '12px 14px',
                background: '#24292f',
                color: '#ffffff',
                border: '1px solid #444c56',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                transition: 'transform 0.15s ease'
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#ffffff">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
              </svg>
              <span>{isAuthenticating === 'github' ? 'Connecting to GitHub…' : 'Continue with GitHub'}</span>
            </button>
          </div>

          </>}
          {!recovering && <>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '2px 0 16px 0' }}>
            <div style={{ flex: 1, height: '1px', background: '#334155' }} />
            <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>{mode==='signin'?'Or with password':'Or with email'}</span>
            <div style={{ flex: 1, height: '1px', background: '#334155' }} />
          </div>

          </>}
          {/* Feedback Messages */}
          {errorMsg && (
            <div style={{
              padding: '10px 14px',
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              borderRadius: '8px',
              color: '#fca5a5',
              fontSize: '12px',
              marginBottom: '14px'
            }}>
              ⚠️ {errorMsg}
            </div>
          )}
          {successMsg && (
            <div style={{
              padding: '10px 14px',
              background: 'rgba(16, 185, 129, 0.15)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              borderRadius: '8px',
              color: '#6ee7b7',
              fontSize: '12px',
              marginBottom: '14px'
            }}>
              ✓ {successMsg}
            </div>
          )}

          {/* Mode 1: Sign In */}
          {recovering && <button type="button" className="reset-link" disabled={!!isAuthenticating}
            onClick={() => recoveryMode(false)}>← Back to sign in</button>}
          {!recovering && mode === 'signin' && (
            <form onSubmit={authenticate} style={{ display: 'flex', flexDirection: 'column', gap: '13px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '5px' }}>
                  Email or admin username
                </label>
                <input
                  type="text"
                  autoCapitalize="none"
                  autoComplete="username"
                  aria-label="Email or admin username"
                  spellCheck={false}
                  value={signInEmail}
                  onChange={e => setSignInEmail(e.target.value)}
                  placeholder="Email or admin username"
                  required
                  style={{
                    width: '100%',
                    padding: '11px 14px',
                    background: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '13px',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#cbd5e1' }}>
                    Password
                  </label>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    minLength={passwordMin} maxLength={256}
                    autoComplete="current-password"
                    value={signInPassword}
                    onChange={e => setSignInPassword(e.target.value)}
                    placeholder="Enter password"
                    required
                    style={{
                      width: '100%',
                      padding: '11px 40px 11px 14px',
                      background: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '13px',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{
                      position: 'absolute',
                      right: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      fontSize: '14px'
                    }}
                  >
                    {showPassword ? '🙈' : '👁️'}
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', margin: '2px 0' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#94a3b8', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={e => setRememberMe(e.target.checked)}
                    style={{ accentColor: '#3b82f6', cursor: 'pointer' }}
                  />
                  Remember my session
                </label>
                <button type="button" className="reset-link" disabled={!!isAuthenticating}
                  onClick={() => recoveryMode(true)}>Forgot password?</button>
              </div>

              <button
                type="submit" disabled={!!isAuthenticating}
                style={{
                  padding: '12px',
                  background: 'linear-gradient(135deg, #3b82f6, #2563eb)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '9px',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(59, 130, 246, 0.4)',
                  marginTop: '4px'
                }}
              >
                Sign In to Workspace →
              </button>

            </form>
          )}

          {/* Mode 2: Register */}
          {mode === 'register' && (
            <form onSubmit={authenticate} style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '4px' }}>
                  Full Name
                </label>
                <input
                  type="text"
                  value={regName}
                  onChange={e => setRegName(e.target.value)}
                  placeholder="e.g. Arjun Sharma"
                  required
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    background: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '13px',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '4px' }}>
                  Email Address
                </label>
                <input
                  type="email"
                  value={regEmail}
                  onChange={e => setRegEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    background: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '13px',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '4px' }}>
                  Choose Your Account Role
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  {[
                    { role: 'buyer' as Role, label: 'Home Buyer', icon: '🏡' },
                    { role: 'builder' as Role, label: 'Builder / Dev', icon: '🏗️' },
                    { role: 'owner' as Role, label: 'Property Owner', icon: '🔑' },
                  ].map(item => (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => setRegRole(item.role)}
                      style={{
                        padding: '8px 10px',
                        background: regRole === item.role ? 'rgba(59, 130, 246, 0.2)' : '#0f172a',
                        border: regRole === item.role ? '1.5px solid #3b82f6' : '1px solid #334155',
                        borderRadius: '8px',
                        color: regRole === item.role ? '#ffffff' : '#94a3b8',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span>{item.icon}</span>
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#cbd5e1', marginBottom: '4px' }}>
                  Password (min {passwordMin} characters)
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    minLength={passwordMin} maxLength={256}
                    value={regPassword}
                    onChange={e => setRegPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder={`At least ${passwordMin} characters`}
                    required
                    style={{
                      width: '100%',
                      padding: '10px 40px 10px 14px',
                      background: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '13px',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{
                      position: 'absolute',
                      right: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      fontSize: '14px'
                    }}
                  >
                    {showPassword ? '🙈' : '👁️'}
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                <input
                  type="checkbox"
                  id="regAgreed"
                  checked={regAgreed}
                  onChange={e => setRegAgreed(e.target.checked)}
                  style={{ accentColor: '#3b82f6', cursor: 'pointer' }}
                />
                <label htmlFor="regAgreed" style={{ fontSize: '11px', color: '#94a3b8', cursor: 'pointer' }}>
                  I agree to the <span style={{ color: '#38bdf8' }}>Terms of Service</span> and <span style={{ color: '#38bdf8' }}>Privacy Policy</span>.
                </label>
              </div>

              <button
                type="submit" disabled={!!isAuthenticating}
                style={{
                  padding: '11px',
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '9px',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(16, 185, 129, 0.4)',
                  marginTop: '4px'
                }}
              >
                Create Account & Join Platform →
              </button>
            </form>
          )}
        </div>
      </div>

    </div>
  )
}
