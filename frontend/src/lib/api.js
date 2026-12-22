import { auth } from './auth'

const BASE = import.meta.env.VITE_API_BASE_URL || '/api'

// Every request carries the access token; the backend checks it and that the
// data belongs to the signed-in user.
async function request(method, path, body) {
  const headers = {}
  const token = await auth.getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  const isForm = body instanceof FormData
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'

  let res
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
  } catch {
    throw new Error('Cannot reach the server. Check that the backend is running.')
  }

  if (res.status === 401 && token) auth.expire()
  const json = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) {
    // The status and the answer travel with the error, for callers that act on them (the board's 409).
    throw Object.assign(new Error(json?.error || `Request failed (${res.status})`), { status: res.status, data: json })
  }
  return json
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body = {}) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  patch: (path, body) => request('PATCH', path, body),
  delete: (path) => request('DELETE', path),
  upload: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request('POST', '/media/upload', form)
  },
}
