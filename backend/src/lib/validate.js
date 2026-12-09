export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// Optional text field: undefined stays undefined (= "not changing it").
export function text(value, { field = 'value', max = 200, required = false, trim = true } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new HttpError(400, `${field} is required.`)
    return undefined
  }
  if (typeof value !== 'string') throw new HttpError(400, `${field} must be text.`)
  const result = trim ? value.trim() : value
  if (required && !result) throw new HttpError(400, `${field} is required.`)
  if (result.length > max) throw new HttpError(400, `${field} is too long (max ${max} characters).`)
  return result
}

export function oneOf(value, options, field) {
  if (value === undefined) return undefined
  if (!options.includes(value)) throw new HttpError(400, `${field} must be one of: ${options.join(', ')}.`)
  return value
}

export function idList(value, field = 'ids') {
  if (!Array.isArray(value) || value.length > 5000 || !value.every((id) => typeof id === 'string')) {
    throw new HttpError(400, `${field} must be a list of ids.`)
  }
  return value
}

// Drops keys whose value is undefined, so a PATCH only touches what was sent.
export function defined(object) {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined))
}
