const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

function notify(name) {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(name))
}

export async function api(path, {body, ...options} = {}) {
  const headers = new Headers(options.headers)
  let payload = body
  if (body !== undefined && !(body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
    payload = JSON.stringify(body)
  }

  const response = await fetch(`${apiUrl}${path}`, {
    cache: 'no-store',
    ...options,
    headers,
    body: payload,
    credentials: 'include'
  })

  const text = await response.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    }
    catch {
      throw new ApiError('The server returned an unreadable response', response.status, null)
    }
  }

  if (!response.ok) {
    if (response.status === 401 && path.split('?')[0] !== '/api/auth/login') {
      notify('tabletap:unauthorized')
    }
    throw new ApiError(data?.error || 'Request failed', response.status, data)
  }

  if (path === '/api/auth/login' && options.method?.toUpperCase() === 'POST') {
    notify('tabletap:login')
  }
  return data
}

export async function logout() {
  await api('/api/auth/logout', {method: 'POST'})
  notify('tabletap:logout')
}
