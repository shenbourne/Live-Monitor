const prefix = 'lmcfg://'
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const formatError = '未识别到有效配置，支持 lmcfg://、JSON 或 KEY=VALUE 格式'

const fieldLabels = Object.freeze({
  baseUrl: '后端地址',
  password: '访问密码',
  token: '登录令牌',
  cfClientId: 'Client ID',
  cfClientSecret: 'Client Secret'
})

const aliases = new Map(Object.entries({
  baseUrl: ['baseurl', 'url', 'server', 'serverurl', 'endpoint', 'apiurl', 'host'],
  password: ['password', 'pass', 'accesspassword', 'appaccesspassword'],
  token: ['token', 'bearertoken', 'sessiontoken'],
  cfClientId: ['cfclientid', 'cfaccessclientid', 'clientid'],
  cfClientSecret: ['cfclientsecret', 'cfaccessclientsecret', 'clientsecret']
}).flatMap(([field, keys]) => keys.map(key => [key, field])))

function normalizeKey(key) {
  return String(key).toLowerCase().replace(/[-_\s]/g, '')
}

function result(entries, format) {
  const values = {}
  for (const [key, value] of entries) {
    const field = aliases.get(normalizeKey(key))
    if (field && typeof value === 'string' && value.trim()) values[field] = value.trim()
  }
  return { values, matchedFields: Object.keys(values), format }
}

function parseObject(text, format) {
  try {
    const object = JSON.parse(text)
    if (object && typeof object === 'object' && !Array.isArray(object)) {
      const parsed = result(Object.entries(object), format)
      if (!parsed.matchedFields.length) throw new Error(formatError)
      return parsed
    }
  } catch {
    // Report a generic error because the parser error may quote credentials.
  }
  throw new Error(formatError)
}

function decodeBase64Url(encoded) {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded) || encoded.length % 4 === 1) throw new Error(formatError)
  let buffer = 0
  let bits = 0
  let escaped = ''
  for (const character of encoded) {
    buffer = (buffer << 6) | alphabet.indexOf(character)
    bits += 6
    if (bits >= 8) {
      bits -= 8
      escaped += '%' + (buffer >> bits).toString(16).padStart(2, '0')
      buffer &= (1 << bits) - 1
    }
  }
  if (buffer) throw new Error(formatError)
  return decodeURIComponent(escaped)
}

function parseConnectionBundle(rawText) {
  const text = typeof rawText === 'string' ? rawText.trim() : ''
  if (text.startsWith(prefix)) {
    try {
      return parseObject(decodeBase64Url(text.slice(prefix.length)), 'lmcfg')
    } catch {
      throw new Error(formatError)
    }
  }
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      return parseObject(text, 'json')
    } catch {
      throw new Error(formatError)
    }
  }

  const lines = text.split(/\r\n?|\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'))
  if (lines.length === 1 && /^https?:\/\/[^/\s?#]+[^\s]*$/i.test(lines[0])) {
    return result([['baseurl', lines[0]]], 'url')
  }
  const entries = []
  for (const line of lines) {
    const separator = line.search(/[=:]/)
    if (separator === -1) continue
    const key = line.slice(0, separator)
    const value = line.slice(separator + 1).trim().replace(/^(["'])([\s\S]*)\1$/, '$2')
    entries.push([key, value])
  }
  const parsed = result(entries, entries.length ? 'text' : null)
  if (!parsed.matchedFields.length) throw new Error(formatError)
  return parsed
}

function formatConnectionBundle(conn) {
  const values = {}
  for (const field of Object.keys(fieldLabels)) {
    const value = conn && conn[field]
    if (typeof value === 'string' && value.trim()) values[field] = value.trim()
  }
  if (!Object.keys(values).length) return ''

  const bytes = encodeURIComponent(JSON.stringify(values)).replace(/%([0-9a-f]{2})/gi,
    (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  let encoded = prefix
  let buffer = 0
  let bits = 0
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte.charCodeAt(0)
    bits += 8
    while (bits >= 6) {
      bits -= 6
      encoded += alphabet[buffer >> bits]
      buffer &= (1 << bits) - 1
    }
  }
  if (bits) encoded += alphabet[buffer << (6 - bits)]
  return encoded
}

module.exports = { parseConnectionBundle, formatConnectionBundle, fieldLabels, formatError }
