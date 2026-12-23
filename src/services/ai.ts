export type AIError = { code: string; message: string; fields?: { field: string; message: string }[] }
export type AIResult<T> = { success: true; data: T } | { success: false; error: AIError }
export type ChatMessage = { role: 'user' | 'assistant'; content: string }
export type AIConnectionResult =
  | { success: true; status: 'connected'; message: string; model: string }
  | { success: false; status: string; message: string }

const configuredApiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/$/, '') ?? ''
const loopbackApiBase = /^https?:\/\/(?:localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i
const apiBase = import.meta.env.PROD && loopbackApiBase.test(configuredApiBase) ? '' : configuredApiBase
const CHAT_REQUEST_TIMEOUT_MS = 70_000
const CONNECTION_TEST_TIMEOUT_MS = 75_000

export class AIRequestError extends Error {
  code: string
  status: number
  fields?: AIError['fields']

  constructor(message: string, code = 'NETWORK_ERROR', status = 0, fields?: AIError['fields']) {
    super(message)
    this.name = 'AIRequestError'
    this.code = code
    this.status = status
    this.fields = fields
  }
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  const externalSignal = init.signal
  const abortFromCaller = () => controller.abort(externalSignal?.reason)
  if (externalSignal?.aborted) abortFromCaller()
  else externalSignal?.addEventListener('abort', abortFromCaller, { once: true })

  const timeout = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timeoutMs)
  try {
    return await fetch(input, { ...init, signal: controller.signal })
  } catch (error) {
    if (controller.signal.aborted && !externalSignal?.aborted) {
      throw new AIRequestError('The AI request timed out. Please try again.', 'REQUEST_TIMEOUT', 408)
    }
    throw error
  } finally {
    clearTimeout(timeout)
    externalSignal?.removeEventListener('abort', abortFromCaller)
  }
}

export async function requestAI<T>(endpoint: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetchWithTimeout(`${apiBase}/api/ai/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    }, CHAT_REQUEST_TIMEOUT_MS)
  } catch (error) {
    if (error instanceof AIRequestError) throw error
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new AIRequestError('Cannot reach the AgriWaste AI server. Start the backend and try again.')
  }

  let result: AIResult<T>
  try {
    result = await response.json() as AIResult<T>
  } catch {
    throw new AIRequestError('The server returned an invalid response. Try again.', 'INVALID_RESPONSE', response.status)
  }

  if (!response.ok || !result.success) {
    const error = 'error' in result ? result.error : undefined
    throw new AIRequestError(error?.message ?? 'The request could not be completed.', error?.code, response.status, error?.fields)
  }
  return result.data
}

export async function testAIConnection(): Promise<AIConnectionResult> {
  let response: Response
  try {
    response = await fetchWithTimeout(`${apiBase}/api/ai/test`, { method: 'GET' }, CONNECTION_TEST_TIMEOUT_MS)
  } catch (error) {
    if (error instanceof AIRequestError) throw error
    throw new AIRequestError('Cannot reach the AgriWaste AI server. Start the backend and try again.')
  }

  let result: AIConnectionResult
  try {
    result = await response.json() as AIConnectionResult
  } catch {
    throw new AIRequestError('The server returned an invalid connection-test response.', 'INVALID_RESPONSE', response.status)
  }
  if (!result || typeof result !== 'object') {
    throw new AIRequestError('The server returned an invalid connection-test response.', 'INVALID_RESPONSE', response.status)
  }
  const envelope = result as AIConnectionResult & { error?: { code?: string; message?: string } }
  if (envelope.success === false && envelope.error) {
    const statuses: Record<string, string> = {
      RATE_LIMITED: 'rate_limited',
      GROQ_NOT_CONFIGURED: 'api_key_missing',
      GROQ_AUTHENTICATION_FAILED: 'authentication_failed',
      GROQ_QUOTA_BILLING: 'quota_billing_issue',
      GROQ_MODEL_UNAVAILABLE: 'unsupported_model',
    }
    return {
      success: false,
      status: statuses[envelope.error.code ?? ''] ?? 'connection_error',
      message: envelope.error.message ?? 'The AI connection test failed.',
    }
  }
  if (typeof result.success !== 'boolean' || typeof result.status !== 'string' || typeof result.message !== 'string' || (!response.ok && result.success)) {
    throw new AIRequestError('The server returned an invalid connection-test response.', 'INVALID_RESPONSE', response.status)
  }
  return result
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof AIRequestError) return error.message
  if (error instanceof Error && error.name === 'AbortError') return 'Request cancelled.'
  return 'The AI request failed. Please try again.'
}
