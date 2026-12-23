import app from '../backend/app.js'

function restoreApiPath(request) {
  const requestUrl = new URL(request.url ?? '/', 'https://vercel.local')
  const apiPath = requestUrl.searchParams.get('__apiPath')
  if (!apiPath?.startsWith('/api/')) return false

  requestUrl.searchParams.delete('__apiPath')
  request.url = `${apiPath}${requestUrl.search}`
  return true
}

export default function handler(request, response) {
  if (!restoreApiPath(request)) {
    return response.status(400).json({
      success: false,
      error: { code: 'INVALID_API_ROUTE', message: 'A valid API route is required.' },
    })
  }

  return app(request, response)
}
