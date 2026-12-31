import type { Role, User } from './types'
import { saveRegisteredUser } from './data'
import { API_BASE_URL, apiUrl } from './api'

export const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || ''

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: any) => void
          prompt: (notification?: any) => void
          renderButton: (parent: HTMLElement, options: any) => void
        }
        oauth2: {
          initTokenClient: (config: any) => {
            requestAccessToken: () => void
          }
        }
      }
    }
  }
}

/**
 * Decode JWT payload from Google credential token
 */
export function parseJwtPayload(token: string): any {
  try {
    const base64Url = token.split('.')[1]
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const jsonPayload = decodeURIComponent(
      window
        .atob(base64)
        .split('')
        .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    )
    return JSON.parse(jsonPayload)
  } catch (e) {
    console.error('Failed to parse JWT payload', e)
    return null
  }
}

/**
 * Trigger Real-Time Google OAuth flow
 */
export async function triggerGoogleOAuth(selectedRole: Role = 'buyer'): Promise<User> {
  return new Promise((resolve, reject) => {
    if (!GOOGLE_CLIENT_ID) {
      reject(new Error('Google sign-in is not configured. Set VITE_GOOGLE_CLIENT_ID and rebuild the app.'))
      return
    }
    if (typeof window === 'undefined' || !window.google?.accounts?.oauth2) {
      reject(new Error('Google Identity Services did not load. Check your connection or browser settings and retry.'))
      return
    }

    try {
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'email profile openid',
        callback: async (tokenResponse: any) => {
          if (tokenResponse.error) {
            reject(new Error(tokenResponse.error_description || tokenResponse.error))
            return
          }
          try {
            const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${tokenResponse.access_token}` }
            })
            if (!response.ok) throw new Error(`Google profile request failed (${response.status}).`)
            const info = await response.json()
            if (typeof info.sub !== 'string' || typeof info.email !== 'string') {
              throw new Error('Google did not return a valid account profile.')
            }
            const name = info.name || info.given_name || 'Google User'
            const initials = name.split(' ').map((w: string) => w[0]?.toUpperCase() || '').join('').slice(0, 2) || 'GU'
            const user: User = {
              id: `goog-${info.sub}`,
              name,
              email: info.email,
              role: selectedRole,
              initials,
              avatar: info.picture,
              provider: 'google'
            }
            saveRegisteredUser(user)
            resolve(user)
          } catch (error) {
            reject(new Error(`Failed to retrieve Google profile: ${error instanceof Error ? error.message : 'Unknown error'}`))
          }
        }
      })
      client.requestAccessToken()
    } catch (error) {
      reject(error instanceof Error ? error : new Error('Google sign-in could not be started.'))
    }
  })
}

export async function triggerGitHubOAuth(selectedRole: Role = 'buyer'): Promise<User> {
  if (selectedRole === 'admin') {
    throw new Error('Administrator access must be assigned by the platform owner.')
  }
  if (!API_BASE_URL) {
    throw new Error(
      'GitHub sign-in needs the deployed API. Deploy the backend and set the VITE_API_BASE_URL GitHub Actions variable.',
    )
  }

  let apiOrigin: string
  try {
    apiOrigin = new URL(API_BASE_URL).origin
  } catch {
    throw new Error('The configured API URL is invalid. Check VITE_API_BASE_URL.')
  }

  return new Promise((resolve, reject) => {
    const popup = window.open(
      apiUrl(`/api/auth/github/start?role=${encodeURIComponent(selectedRole)}`),
      'github_oauth_popup',
      'width=540,height=660,popup=yes',
    )
    if (!popup) {
      reject(new Error('The GitHub sign-in popup was blocked. Allow popups and retry.'))
      return
    }

    let closedTimer = 0
    let timeoutTimer = 0
    const cleanup = () => {
      window.removeEventListener('message', handleMessage)
      window.clearInterval(closedTimer)
      window.clearTimeout(timeoutTimer)
    }
    const fail = (message: string) => {
      cleanup()
      if (!popup.closed) popup.close()
      reject(new Error(message))
    }
    const handleMessage = (event: MessageEvent<unknown>) => {
      if (
        event.origin !== apiOrigin ||
        event.source !== popup ||
        !event.data ||
        typeof event.data !== 'object'
      ) {
        return
      }

      const message = event.data as Record<string, unknown>
      if (message.type !== 'smartestate:github-auth') return
      if (typeof message.error === 'string') {
        fail(message.error)
        return
      }
      if (!message.profile || typeof message.profile !== 'object') {
        fail('GitHub returned an invalid account profile. Please retry.')
        return
      }

      const profile = message.profile as Record<string, unknown>
      if (
        typeof profile.id !== 'string' ||
        typeof profile.name !== 'string' ||
        typeof profile.email !== 'string' ||
        profile.role !== selectedRole ||
        profile.provider !== 'github'
      ) {
        fail('GitHub returned an invalid account profile. Please retry.')
        return
      }

      const initials =
        profile.name
          .split(/\s+/)
          .map((word) => word[0]?.toUpperCase() || '')
          .join('')
          .slice(0, 2) || 'GH'
      const user: User = {
        id: profile.id,
        name: profile.name,
        email: profile.email,
        role: selectedRole,
        initials,
        avatar: typeof profile.avatar === 'string' ? profile.avatar : undefined,
        provider: 'github',
      }
      cleanup()
      saveRegisteredUser(user)
      resolve(user)
    }

    window.addEventListener('message', handleMessage)
    closedTimer = window.setInterval(() => {
      if (popup.closed) fail('GitHub sign-in was closed before it completed.')
    }, 500)
    timeoutTimer = window.setTimeout(
      () => fail('GitHub sign-in timed out. Please close the popup and retry.'),
      120_000,
    )
  })
}
