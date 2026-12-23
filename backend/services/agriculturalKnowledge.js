import { readFile } from 'node:fs/promises'

const projectDocuments = [
  { source: 'README.md', url: new URL('../../README.md', import.meta.url) },
  { source: '.github/copilot-instructions.md', url: new URL('../../.github/copilot-instructions.md', import.meta.url) },
]
const knowledgeUrl = new URL('../knowledge/agricultural-basics.json', import.meta.url)
const stopWords = new Set(['about', 'after', 'again', 'also', 'could', 'from', 'have', 'into', 'just', 'more', 'most', 'other', 'same', 'that', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those', 'through', 'what', 'when', 'where', 'which', 'while', 'with', 'would', 'your'])
let passagesPromise

function termsFrom(text) {
  return new Set((text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((term) => !stopWords.has(term)))
}

async function loadProjectPassages() {
  const projectPassages = await Promise.all(projectDocuments.map(async ({ source, url }) => {
    try {
      const text = await readFile(url, 'utf8')
      return text
        .replace(/```[\s\S]*?```/g, ' ')
        .split(/\n\s*\n/)
        .map((content) => content.replace(/\s+/g, ' ').trim())
        .filter((content) => content.length >= 35)
        .flatMap((content) => chunkText(content).map((chunk) => ({ source, title: source, url: '', content: chunk, terms: termsFrom(chunk) })))
    } catch {
      return []
    }
  }))
  let agriculturalPassages = []
  try {
    const records = JSON.parse(await readFile(knowledgeUrl, 'utf8'))
    if (Array.isArray(records)) {
      agriculturalPassages = records.flatMap((record) => {
        if (typeof record?.content !== 'string' || typeof record?.title !== 'string' || typeof record?.source !== 'string') return []
        return chunkText(record.content).map((content) => ({
          source: record.source,
          title: record.title,
          url: typeof record.url === 'string' ? record.url : '',
          content,
          terms: termsFrom(`${record.title} ${content}`),
        }))
      })
    }
  } catch {
    agriculturalPassages = []
  }
  return [...projectPassages.flat(), ...agriculturalPassages]
}

function chunkText(text, maxLength = 900) {
  const chunks = []
  let remaining = text.trim()
  while (remaining.length > maxLength) {
    let end = remaining.lastIndexOf(' ', maxLength)
    if (end < maxLength * 0.6) end = maxLength
    chunks.push(remaining.slice(0, end).trim())
    remaining = remaining.slice(end).trim()
  }
  if (remaining) chunks.push(remaining)
  return chunks
}

export async function retrieveAgriculturalContext(messages) {
  if (!passagesPromise) passagesPromise = loadProjectPassages()
  const passages = await passagesPromise
  const query = termsFrom(messages.filter((message) => message.role === 'user').slice(-6).map((message) => message.content).join(' '))
  if (query.size === 0 || passages.length === 0) {
    return 'No relevant project-document excerpts were available for this question.'
  }

  const ranked = passages.map((passage) => {
    const matches = [...query].filter((term) => passage.terms.has(term))
    return { ...passage, score: matches.length / Math.sqrt(query.size) }
  }).filter((passage) => passage.score > 0)
    .sort((left, right) => right.score - left.score)
  const rankedUnique = []
  const seen = new Set()
  for (const passage of ranked) {
    const key = `${passage.source}:${passage.title}`
    if (seen.has(key)) continue
    seen.add(key)
    rankedUnique.push(passage)
    if (rankedUnique.length === 3) break
  }

  if (rankedUnique.length === 0) return 'No relevant project or agricultural knowledge excerpts were found for this question.'
  return JSON.stringify(rankedUnique.map(({ source, title, url, content }) => ({ source, title, url: url || null, excerpt: content }))).slice(0, 3600)
}
