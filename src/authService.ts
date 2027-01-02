import type { Role, User } from './types'
import { request, type Session } from './workspace'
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
export async function triggerGoogleOAuth(selectedRole: Role = 'buyer'): Promise<Session> {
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
        error_callback: () => reject(new Error('Google verification was cancelled or blocked. Please retry.')),
        callback: async (tokenResponse: any) => {
          if (tokenResponse.error) {
            reject(new Error(tokenResponse.error_description || tokenResponse.error))
            return
          }
          try {
            resolve(await request<Session>('/google',{access_token:tokenResponse.access_token, role:selectedRole},''))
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

export async function triggerGitHubOAuth(selectedRole: Role = 'buyer'): Promise<Session> {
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
        typeof message.token !== 'string' ||
        !['admin','owner','buyer','builder'].includes(String(profile.role)) ||
        profile.provider !== 'github'
      ) {
        fail('GitHub returned an invalid account profile. Please retry.')
        return
      }

      cleanup()
      resolve({user:profile as unknown as User,token:message.token})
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
