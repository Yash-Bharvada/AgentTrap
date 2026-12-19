const sensitiveKey = /(authorization|access.?token|refresh.?token|secret|password|credential|api.?key|cookie|session|ssn|social.?security|card.?number|email|phone)/i
const bearerPattern = /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi
const keyPattern = /\b(?:sk|pk|rk|ghp|gho|github_pat)_[A-Za-z0-9_-]{12,}\b/gi
const emailPattern = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const phonePattern = /\b(?:\+\d{1,2}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}\b/g
const sensitiveTextPattern = /\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|token|secret|password|authorization|cookie)(\s*[:=]\s*)[^\s,;&]+/gi

export function safeTextPreview(value: string, maxLength = 1200) {
  return value.slice(0, maxLength)
    .replace(bearerPattern, 'Bearer [redacted]')
    .replace(keyPattern, '[redacted key]')
    .replace(emailPattern, '[redacted email]')
    .replace(phonePattern, '[redacted phone]')
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[redacted identifier]')
    .replace(sensitiveTextPattern, '$1[redacted]')
    .replace(/(https?:\/\/)[^/@\s:]+(?::[^/@\s]*)?@/gi, '$1[redacted]@')
}

function sanitize(value: unknown, depth: number, key = ''): unknown {
  if (sensitiveKey.test(key)) return '[redacted]'
  if (depth > 5) return '[depth limited]'
  if (typeof value === 'string') return safeTextPreview(value, 900)
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitize(item, depth + 1))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).slice(0, 40).map(([childKey, child]) => [childKey, sanitize(child, depth + 1, childKey)]))
  }
  return value
}

export function safeJsonPreview(value: unknown) {
  let output: string
  try {
    output = JSON.stringify(sanitize(value, 0), null, 2) ?? 'No structured evidence returned.'
  } catch {
    return 'Evidence could not be formatted.'
  }
  return output.length > 4000 ? `${output.slice(0, 4000)}\n… evidence preview truncated` : output
}
