export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function ensureCsrfCookie() {
  const response = await fetch(`${API_BASE_URL}/sanctum/csrf-cookie`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })

  if (!response.ok) {
    throw new ApiError('Could not start a secure session. Please try again.', response.status)
  }
}

export async function apiRequest(path, options = {}) {
  const method = options.method || 'GET'
  const headers = {
    Accept: 'application/json',
    ...options.headers,
  }

  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) {
    const xsrfCookie = document.cookie
      .split('; ')
      .find((cookie) => cookie.startsWith('XSRF-TOKEN='))

    if (xsrfCookie) {
      headers['X-XSRF-TOKEN'] = decodeURIComponent(xsrfCookie.slice('XSRF-TOKEN='.length))
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  })

  if (response.status === 204) {
    return null
  }

  const responseBody = await response.text()
  let data

  try {
    data = responseBody ? JSON.parse(responseBody) : {}
  } catch {
    throw new ApiError('The server returned an invalid response. Please try again.', response.status)
  }

  if (!response.ok) {
    const validationMessage = Object.values(data.errors || {}).flat()[0]
    throw new ApiError(validationMessage || data.message || 'The request could not be completed.', response.status)
  }

  return data
}
