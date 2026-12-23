import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import aiRoutes from './routes/ai.js'
import { isGroqConfigured } from './services/groqService.js'

const app = express()
const allowedOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173'
const distPath = resolve(dirname(fileURLToPath(import.meta.url)), '../dist')

app.disable('x-powered-by')
app.use(helmet())
app.use(cors({ origin: allowedOrigin, methods: ['GET', 'POST'], allowedHeaders: ['Content-Type'] }))
app.use(express.json({ limit: '20kb', strict: true }))

app.get('/api/health', (_request, response) => {
  return response.json({
    success: true,
    status: 'ok',
    service: 'AgriWaste AI API',
    data: { status: 'ok', aiConfigured: isGroqConfigured() },
  })
})

const aiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many AI requests. Please wait a minute and try again.' } },
})
app.use('/api/ai', aiLimiter, aiRoutes)
app.use('/api', aiLimiter, aiRoutes)

if (existsSync(distPath)) {
  app.use(express.static(distPath))
  app.get(/^\/(?!api(?:\/|$)).*/, (request, response, next) => {
    if (!request.accepts('html')) return next()
    return response.sendFile(resolve(distPath, 'index.html'))
  })
}

app.use((_request, response) => response.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'The requested API route was not found.' } }))

app.use((error, _request, response, _next) => {
  if (error?.type === 'entity.too.large') return response.status(413).json({ success: false, error: { code: 'REQUEST_TOO_LARGE', message: 'The request is too large.' } })
  if (error instanceof SyntaxError && 'body' in error) return response.status(400).json({ success: false, error: { code: 'INVALID_JSON', message: 'The request body must be valid JSON.' } })
  if (error?.type === 'entity.parse.failed') return response.status(400).json({ success: false, error: { code: 'INVALID_JSON', message: 'The request body must be valid JSON.' } })
  console.error('Unhandled API error:', error?.name || 'Error')
  return response.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'The server could not complete this request.' } })
})

export default app
