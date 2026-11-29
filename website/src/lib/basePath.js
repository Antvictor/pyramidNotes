export function resolveBasePath(pathname = window.location.pathname) {
  const normalized = pathname.endsWith('index.html')
    ? pathname.slice(0, -'index.html'.length)
    : pathname
  const match = /\/(en|zh)(?:\/|$)/.exec(normalized)
  if (match) return normalized.slice(0, match.index + 1)
  return normalized.endsWith('/') ? normalized : `${normalized}/`
}

export function joinBasePath(basePath, relativePath) {
  const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`
  const normalizedRelative = relativePath.replace(/^\//, '')
  return new URL(normalizedRelative, `https://example.test${normalizedBase}`).pathname
}

export function localizedPath(basePath, locale, page = 'home') {
  const suffix = page === 'home' ? '' : `${page}/`
  if (locale === 'root') {
    return joinBasePath(basePath, suffix)
  }
  return joinBasePath(basePath, `${locale}/${suffix}`)
}
