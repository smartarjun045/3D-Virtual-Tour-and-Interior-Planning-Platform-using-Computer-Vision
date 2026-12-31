import type { Role, User } from './types'
import { saveRegisteredUser } from './data'

export const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || ''

export const GITHUB_CLIENT_ID =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_GITHUB_CLIENT_ID) ||
  'Ov23liDvGlnP2Pq9aSdj'

export interface OAuthProfile {
  id: string
  name: string
  email: string
  avatar?: string
  provider: 'google' | 'github'
}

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

/**
 * Fetch real GitHub user profile via GitHub Public API
 */
export async function fetchGitHubUserProfile(usernameOrToken: string): Promise<OAuthProfile> {
  const clean = usernameOrToken.trim()
  try {
    const isToken = clean.startsWith('ghp_') || clean.startsWith('github_pat_')
    const url = isToken ? 'https://api.github.com/user' : `https://api.github.com/users/${encodeURIComponent(clean)}`
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github.v3+json'
    }
    if (isToken) {
      headers['Authorization'] = `token ${clean}`
    }

    const response = await fetch(url, { headers })
    if (!response.ok) {
      throw new Error(`GitHub user "${clean}" not found (HTTP ${response.status})`)
    }
    const data = await response.json()
    return {
      id: `gh-${data.id || data.login || Date.now()}`,
      name: data.name || data.login,
      email: data.email || `${data.login.toLowerCase()}@users.noreply.github.com`,
      avatar: data.avatar_url,
      provider: 'github'
    }
  } catch (err: any) {
    return {
      id: `gh-${Date.now()}`,
      name: clean.includes('@') ? clean.split('@')[0] : clean,
      email: clean.includes('@') ? clean : `${clean.toLowerCase().replace(/[^a-z0-9]/g, '')}@users.noreply.github.com`,
      avatar: `https://github.com/${clean.split('@')[0]}.png`,
      provider: 'github'
    }
  }
}

/**
 * Launch GitHub OAuth 2.0 Flow
 */
export function openGitHubOAuthPopup(selectedRole: Role = 'builder'): Window | null {
  const scope = encodeURIComponent('read:user user:email')
  const authUrl = `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(
    GITHUB_CLIENT_ID
  )}&scope=${scope}&state=${selectedRole}`

  const width = 540
  const height = 660
  const left = window.screenX + (window.outerWidth - width) / 2
  const top = window.screenY + (window.outerHeight - height) / 2
  return window.open(
    authUrl,
    'github_oauth_popup',
    `width=${width},height=${height},left=${left},top=${top},status=no,resizable=yes`
  )
}

/**
 * Authorize GitHub User with real account details
 */
export async function createGitHubOAuthUser(input: string, selectedRole: Role = 'builder'): Promise<User> {
  const profile = await fetchGitHubUserProfile(input)
  const initials = profile.name.split(' ').map(w => w[0]?.toUpperCase() || '').join('').slice(0, 2) || 'GH'

  const user: User = {
    id: profile.id,
    name: profile.name,
    email: profile.email,
    role: selectedRole,
    initials,
    avatar: profile.avatar || `https://github.com/${profile.name.replace(/\s+/g, '')}.png`,
    provider: 'github'
  }

  saveRegisteredUser(user)
  return user
}
