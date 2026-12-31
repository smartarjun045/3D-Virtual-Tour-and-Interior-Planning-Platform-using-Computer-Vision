import { apiUrl } from './api'
import type { AppStore, User, Layout } from './types'

export type Session = { user: User; token: string }
export type Workspace = AppStore & {
  user: User
  drafts: Record<string, Layout>
}
export const tokenKey = 'planner-session-v2'
export const currentToken = () =>
  typeof window === 'undefined' ? '' : sessionStorage.getItem(tokenKey) || localStorage.getItem(tokenKey) || ''

export async function request<T>(
  path: string,
  body?: unknown,
  token = currentToken(),
): Promise<T> {
  const response = await fetch(apiUrl('/api/workspace' + path), {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    if (response.status === 401 && token && token === currentToken())
      window.dispatchEvent(new Event('planner-expired'))
    throw Error(
      typeof data?.detail === 'string'
        ? data.detail
        : 'Could not complete this request. Check the details and try again.',
    )
  }
  return data
}

let drafts = new Map<string, Layout>()
let accessible = new Set<string>()
let session = ''
const timers = new Map<string, number>()
const queue = new Map<string, Promise<void>>()
export function resetWorkspace() {
  for (const timer of timers.values()) window.clearTimeout(timer)
  timers.clear()
  queue.clear()
  drafts = new Map()
  accessible = new Set()
  session = ''
}
export function bindWorkspace(data: Workspace, token: string) {
  resetWorkspace()
  session = token
  drafts = new Map(Object.entries(data.drafts))
  accessible = new Set(['guided-sample', ...data.properties.map((p) => p.id)])
}
export function privateLayout(id: string) {
  return drafts.get(id)
}
export function remember(id: string, layout: Layout, save = true) {
  if (!session || currentToken() !== session) return
  drafts.set(id, layout)
  if (!save || !accessible.has(id)) return
  window.clearTimeout(timers.get(id))
  timers.set(
    id,
    window.setTimeout(() => flush(id), 350),
  )
}
export function linkImport(id: string, source?: string) {
  accessible.add(id)
  const value = source && drafts.get(source)
  if (value) remember(id, value)
}
export function flush(id: string) {
  if (!timers.has(id)) return queue.get(id)
  window.clearTimeout(timers.get(id))
  timers.delete(id)
  const layout = drafts.get(id),
    token = session
  const pending = (queue.get(id) || Promise.resolve())
    .then(async () => {
      if (token === session)
        await request('/properties/' + id + '/draft', layout, token)
    })
    .catch(() => {
      if (token === session)
        window.dispatchEvent(new Event('planner-save-error'))
    })
  queue.set(id, pending)
  return pending
}
export function flushAll() {
  return Promise.all(
    [...new Set([...timers.keys(), ...queue.keys()])].map(flush),
  )
}
