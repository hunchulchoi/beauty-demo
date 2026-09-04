export function resolveOpenAiEndpoint(value: string, containerized: boolean): string {
  if (!containerized) return value
  const url = new URL(value)
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    url.hostname = 'agy-api'
    url.port = '8000'
  }
  return url.toString().replace(/\/$/, '')
}
