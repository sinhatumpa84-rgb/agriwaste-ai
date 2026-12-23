import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'

dotenv.config({ path: fileURLToPath(new URL('./.env', import.meta.url)) })
const { default: app } = await import('./app.js')

const port = Number(process.env.PORT) || 5000
const server = app.listen(port, () => {
  console.log(`AgriWaste AI API listening on port ${port}`)
})

function shutdown(signal) {
  console.log(`${signal} received; closing API server.`)
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(1), 10_000).unref()
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
