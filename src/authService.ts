import type { Role, User } from './types'
import { saveRegisteredUser } from './data'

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
