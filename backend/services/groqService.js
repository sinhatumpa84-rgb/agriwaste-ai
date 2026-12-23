import Groq from 'groq-sdk'

const configuredModel = process.env.GROQ_MODEL?.trim()
const placeholderKeys = new Set(['your_groq_api_key', 'your_groq_api_key_here', 'replace_me', 'changeme'])
let client
let selectedModel

export class AIServiceError extends Error {
  constructor(code, message, status = 503) {
    super(message)
    this.name = 'AIServiceError'
    this.code = code
    this.status = status
  }
}

export function isGroqConfigured() {
  const apiKey = process.env.GROQ_API_KEY?.trim()
  return Boolean(apiKey && !placeholderKeys.has(apiKey.toLowerCase()))
}

function getClient() {
  const apiKey = process.env.GROQ_API_KEY?.trim()
  if (!isGroqConfigured()) {
    throw new AIServiceError('GROQ_NOT_CONFIGURED', 'AI service is not configured. Set GROQ_API_KEY in the backend runtime environment, then restart or redeploy the service.', 503)
  }
  if (!client) client = new Groq({ apiKey, timeout: 30_000, maxRetries: 1 })
  return client
}

function mapGroqError(error) {
  if (error instanceof AIServiceError) return error
  const status = Number(error?.status)
  const code = String(error?.code ?? error?.error?.code ?? '').toLowerCase()
  const message = String(error?.message ?? '').toLowerCase()

  if (status === 401 || status === 403 || code.includes('invalid_api_key') || code.includes('authentication')) {
    return new AIServiceError('GROQ_AUTHENTICATION_FAILED', 'Groq authentication failed. Check the server API key configuration.', 503)
  }
  if (status === 402 || ['insufficient_quota', 'billing_hard_limit_reached', 'billing_not_active'].includes(code)) {
    return new AIServiceError('GROQ_QUOTA_BILLING', 'The Groq account has insufficient quota or a billing restriction.', 402)
  }
  if (status === 429) return new AIServiceError('GROQ_RATE_LIMITED', 'The AI service is temporarily busy. Please try again shortly.', 429)
  if (status === 404 || code.includes('model_not_found') || code.includes('model_decommissioned') || message.includes('model') && message.includes('not found')) {
    return new AIServiceError('GROQ_MODEL_UNAVAILABLE', 'The configured Groq model is unavailable. Set GROQ_MODEL to an active chat model.', 503)
  }
  if (status >= 400 && status < 500) return new AIServiceError('GROQ_REQUEST_REJECTED', 'Groq could not process this request. Check the input and model configuration.', 502)
  return new AIServiceError('GROQ_CONNECTION_ERROR', 'Unable to reach Groq. Check network connectivity and try again.', 502)
}

async function resolveModel(groq) {
  if (configuredModel) return configuredModel
  if (selectedModel) return selectedModel

  try {
    const models = await groq.models.list()
    const usable = models.data.filter(({ id }) => !/(whisper|audio|speech|transcrib|\btts\b|embed|moderation|guard|rerank)/i.test(id))
    const chatModels = usable.filter(({ id }) => /(instruct|chat|versatile|general)/i.test(id))
    const candidates = (chatModels.length ? chatModels : usable).sort((left, right) => right.created - left.created)
    if (!candidates[0]) throw new AIServiceError('GROQ_MODEL_UNAVAILABLE', 'No active text chat model was returned by Groq. Set GROQ_MODEL to an available chat model.', 503)
    selectedModel = candidates[0].id
    return selectedModel
  } catch (error) {
    throw mapGroqError(error)
  }
}

async function createCompletion(messages, options = {}) {
  try {
    const groq = getClient()
    const model = await resolveModel(groq)
    const result = await groq.chat.completions.create({
      model,
      messages,
      max_completion_tokens: options.maxCompletionTokens ?? 900,
      ...(options.json ? { response_format: { type: 'json_object' } } : {}),
    })
    const content = result.choices[0]?.message?.content?.trim()
    if (!content) throw new AIServiceError('GROQ_EMPTY_RESPONSE', 'Groq returned an empty response. Try again.', 502)
    return { content, model: result.model || model }
  } catch (error) {
    throw mapGroqError(error)
  }
}

export async function testGroqConnection() {
  const { model } = await createCompletion([{ role: 'user', content: 'Reply with the single word OK.' }], { maxCompletionTokens: 8 })
  return { provider: 'groq', configured: true, connected: true, model }
}

export async function generateChat(messages, systemPrompt) {
  const { content } = await createCompletion([
    { role: 'system', content: systemPrompt },
    ...messages,
  ], { maxCompletionTokens: 900 })
  return content
}

export async function generateStructured({ systemPrompt, userPrompt, schemaName, schema }) {
  const schemaInstructions = `Return one valid JSON object matching the following schema. Do not include markdown fences. Schema name: ${schemaName}. Schema: ${JSON.stringify(schema)}`
  const { content } = await createCompletion([
    { role: 'system', content: `${systemPrompt}\n\n${schemaInstructions}` },
    { role: 'user', content: userPrompt },
  ], { maxCompletionTokens: 1400, json: true })
  try {
    return JSON.parse(content)
  } catch {
    throw new AIServiceError('GROQ_INVALID_RESPONSE', 'Groq returned a response that could not be read as JSON. Try again.', 502)
  }
}

export const responseSchemas = {
  recommendations: {
    type: 'object', additionalProperties: false,
    properties: {
      category: { type: 'string' }, methods: { type: 'array', items: { type: 'string' } },
      steps: { type: 'array', items: { type: 'string' } }, resources: { type: 'array', items: { type: 'string' } },
      environmentalBenefits: { type: 'array', items: { type: 'string' } }, economicOpportunities: { type: 'array', items: { type: 'string' } },
      safetyConsiderations: { type: 'array', items: { type: 'string' } }, assumptions: { type: 'string' }, disclaimer: { type: 'string' },
    },
    required: ['category', 'methods', 'steps', 'resources', 'environmentalBenefits', 'economicOpportunities', 'safetyConsiderations', 'assumptions', 'disclaimer'],
  },
  wasteAnalysis: {
    type: 'object', additionalProperties: false,
    properties: {
      assessment: { type: 'string' }, category: { type: 'string' }, applications: { type: 'array', items: { type: 'string' } },
      treatmentMethod: { type: 'string' }, managementMethods: { type: 'array', items: { type: 'string' } },
      environmentalImpact: { type: 'string' }, reuseOpportunities: { type: 'array', items: { type: 'string' } },
      practicalNextSteps: { type: 'array', items: { type: 'string' } }, safetyConsiderations: { type: 'array', items: { type: 'string' } }, disclaimer: { type: 'string' },
    },
    required: ['assessment', 'category', 'applications', 'treatmentMethod', 'managementMethods', 'environmentalImpact', 'reuseOpportunities', 'practicalNextSteps', 'safetyConsiderations', 'disclaimer'],
  },
  compost: {
    type: 'object', additionalProperties: false,
    properties: {
      guidance: { type: 'string' }, steps: { type: 'array', items: { type: 'string' } },
      troubleshooting: { type: 'array', items: { type: 'string' } }, systemFactors: { type: 'array', items: { type: 'string' } }, disclaimer: { type: 'string' },
    },
    required: ['guidance', 'steps', 'troubleshooting', 'systemFactors', 'disclaimer'],
  },
  biogas: {
    type: 'object', additionalProperties: false,
    properties: {
      guidance: { type: 'string' }, checks: { type: 'array', items: { type: 'string' } },
      troubleshooting: { type: 'array', items: { type: 'string' } }, systemFactors: { type: 'array', items: { type: 'string' } }, disclaimer: { type: 'string' },
    },
    required: ['guidance', 'checks', 'troubleshooting', 'systemFactors', 'disclaimer'],
  },
  environmentalImpact: {
    type: 'object', additionalProperties: false,
    properties: {
      estimateSummary: { type: 'string' }, potentialOutcomes: { type: 'array', items: { type: 'string' } },
      calculationNotes: { type: 'array', items: { type: 'string' } }, missingData: { type: 'array', items: { type: 'string' } }, disclaimer: { type: 'string' },
    },
    required: ['estimateSummary', 'potentialOutcomes', 'calculationNotes', 'missingData', 'disclaimer'],
  },
}

