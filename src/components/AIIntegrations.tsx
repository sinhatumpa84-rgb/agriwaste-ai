import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Bot, ChevronDown, Leaf, LoaderCircle, MessageCircle, Send, ShieldCheck, Sparkles, X } from 'lucide-react'
import { requestAI, testAIConnection, toErrorMessage, type ChatMessage } from '../services/ai'

type AssistantEndpoint = 'compost-assistant' | 'biogas-assistant'
type AIObject = Record<string, unknown>
type WasteKind = 'Rice straw' | 'Wheat straw' | 'Cow dung' | 'Vegetable waste' | 'Fruit peels' | 'Agricultural plastic' | 'Other'

function ResponseView({ response }: { response: AIObject }) {
  const headingKey = ['category', 'treatmentMethod', 'estimateSummary', 'guidance'].find((key) => typeof response[key] === 'string')
  return <div className="ai-response" aria-live="polite">
    {headingKey && <h3>{String(response[headingKey])}</h3>}
    {Object.entries(response).filter(([key]) => key !== headingKey && key !== 'disclaimer').map(([key, value]) => {
      const title = key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())
      if (Array.isArray(value)) return <section className="ai-response-section" key={key}><strong>{title}</strong><ul>{value.map((item, index) => <li key={`${key}-${index}`}>{String(item)}</li>)}</ul></section>
      if (typeof value === 'string' && value) return <section className="ai-response-section" key={key}><strong>{title}</strong><p>{value}</p></section>
      return null
    })}
    {typeof response.disclaimer === 'string' && <p className="ai-disclaimer"><ShieldCheck size={14} />{response.disclaimer}</p>}
  </div>
}

function AIRequestPanel({ endpoint, title, promptLabel, context, placeholder }: { endpoint: AssistantEndpoint; title: string; promptLabel: string; context: Record<string, unknown>; placeholder: string }) {
  const [question, setQuestion] = useState('')
  const [response, setResponse] = useState<AIObject | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (question.trim().length < 4) { setError('Enter a little more detail before requesting guidance.'); return }
    setBusy(true); setError(''); setResponse(null)
    try {
      const data = await requestAI<AIObject>(endpoint, { ...context, question: question.trim() })
      setResponse(data)
    } catch (requestError) { setError(toErrorMessage(requestError)) }
    finally { setBusy(false) }
  }
  return <section className="panel ai-panel">
    <div className="ai-panel-heading"><span className="ai-mark"><Sparkles size={16} /></span><div><h3>{title}</h3><p>Uses your configured backend and Groq model. No simulated answers.</p></div></div>
    <form className="ai-form" onSubmit={submit}><label htmlFor={`${endpoint}-question`}>{promptLabel}<textarea id={`${endpoint}-question`} rows={3} maxLength={1600} required minLength={4} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={placeholder} /></label><button className="button button-primary" type="submit" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={15} /> Asking AI…</> : <><Sparkles size={15} /> Ask assistant</>}</button></form>
    {error && <div className="ai-error" role="alert"><strong>AI request unavailable</strong><p>{error}</p></div>}
    {response && <ResponseView response={response} />}
    <p className="ai-disclaimer"><ShieldCheck size={14} /> Informational guidance only. Actual process conditions depend on your system and materials.</p>
  </section>
}

export function WasteAnalysis() {
  const [wasteType, setWasteType] = useState<WasteKind>('Rice straw')
  const [quantity, setQuantity] = useState('120')
  const [cropType, setCropType] = useState('Rice')
  const [location, setLocation] = useState('')
  const [condition, setCondition] = useState('')
  const [notes, setNotes] = useState('')
  const [imageName, setImageName] = useState('')
  const [busy, setBusy] = useState(false)
  const [response, setResponse] = useState<AIObject | null>(null)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(quantity)
    if (!Number.isFinite(amount) || amount < 0) { setError('Enter a valid non-negative quantity.'); return }
    setBusy(true); setError(''); setResponse(null)
    try {
      setResponse(await requestAI<AIObject>('waste-analysis', { wasteType, quantity: amount, cropType, location, condition, notes }))
    } catch (requestError) { setError(toErrorMessage(requestError)) }
    finally { setBusy(false) }
  }
  return <div className="ai-feature-layout">
    <section className="panel ai-feature-form"><div className="ai-feature-title"><span className="ai-mark"><Leaf size={17} /></span><div><h2>AI waste analysis</h2><p>Describe the material for a text-based assessment.</p></div></div>
      <form className="ai-form" onSubmit={submit}>
        <label>Waste type<select value={wasteType} onChange={(event) => setWasteType(event.target.value as WasteKind)}>{['Rice straw', 'Wheat straw', 'Cow dung', 'Vegetable waste', 'Fruit peels', 'Agricultural plastic', 'Other'].map((value) => <option key={value}>{value}</option>)}</select></label>
        <div className="ai-form-grid"><label>Approximate quantity (kg)<input type="number" min="0" max="10000000" required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label><label>Crop type<input maxLength={100} value={cropType} onChange={(event) => setCropType(event.target.value)} placeholder="e.g. rice" /></label></div>
        <label>Location (optional)<input maxLength={160} value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Region or country" /></label>
        <label>Condition and notes<textarea rows={3} maxLength={500} value={notes} onChange={(event) => { setNotes(event.target.value); setCondition(event.target.value.slice(0, 300)) }} placeholder="Moisture, contamination, storage, or other relevant details" /></label>
        <label className="reference-upload">Optional reference image (preview only)<input type="file" accept="image/*" onChange={(event) => setImageName(event.target.files?.[0]?.name ?? '')} /><small>{imageName ? `${imageName} — not uploaded or visually analyzed` : 'Images stay on this device and are not sent to the model.'}</small></label>
        <button className="button button-primary" type="submit" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={15} /> Analyzing…</> : <><Sparkles size={15} /> Analyze material</>}</button>
      </form>
      {error && <div className="ai-error" role="alert"><strong>Analysis unavailable</strong><p>{error}</p></div>}
    </section>
    <section className="panel ai-result-panel"><div className="ai-feature-title"><span className="ai-mark"><Bot size={17} /></span><div><h2>Analysis result</h2><p>AI-generated from the text details you entered.</p></div></div>{response ? <ResponseView response={response} /> : <div className="ai-empty"><Sparkles size={24} /><strong>Ready when you are</strong><p>Submit material details to request a real backend response.</p></div>}<p className="ai-disclaimer"><ShieldCheck size={14} /> The image preview is not sent to or analyzed by AI.</p></section>
  </div>
}

export function SmartRecommendations() {
  const [wasteType, setWasteType] = useState<WasteKind>('Rice straw')
  const [quantity, setQuantity] = useState('120')
  const [cropType, setCropType] = useState('Rice')
  const [location, setLocation] = useState('')
  const [moisturePercent, setMoisturePercent] = useState('18')
  const [condition, setCondition] = useState('')
  const [facilities, setFacilities] = useState('Composting and biochar')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [response, setResponse] = useState<AIObject | null>(null)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError(''); setResponse(null)
    try { setResponse(await requestAI<AIObject>('recommendations', { wasteType, quantity: Number(quantity), cropType, location, moisturePercent: Number(moisturePercent), condition, facilities: facilities.split(',').map((item) => item.trim()).filter(Boolean) })) }
    catch (requestError) { setError(toErrorMessage(requestError)) }
    finally { setBusy(false) }
  }
  return <div className="ai-feature-layout"><section className="panel ai-feature-form"><div className="ai-feature-title"><span className="ai-mark"><Sparkles size={17} /></span><div><h2>AI recommendations</h2><p>Recommendations are generated on the backend, not locally simulated.</p></div></div><form className="ai-form" onSubmit={submit}><div className="ai-form-grid"><label>Waste type<select value={wasteType} onChange={(event) => setWasteType(event.target.value as WasteKind)}>{['Rice straw', 'Wheat straw', 'Cow dung', 'Vegetable waste', 'Fruit peels', 'Agricultural plastic', 'Other'].map((value) => <option key={value}>{value}</option>)}</select></label><label>Quantity (kg)<input type="number" min="0" max="10000000" required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label><label>Crop type<input maxLength={100} value={cropType} onChange={(event) => setCropType(event.target.value)} placeholder="e.g. rice" /></label><label>Moisture (%)<input type="number" min="0" max="100" value={moisturePercent} onChange={(event) => setMoisturePercent(event.target.value)} /></label></div><label>Location<input maxLength={160} value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Region or country" /></label><label>Material condition<textarea rows={2} maxLength={300} value={condition} onChange={(event) => setCondition(event.target.value)} placeholder="Describe quality or contamination" /></label><label>Available facilities<input maxLength={500} value={facilities} onChange={(event) => setFacilities(event.target.value)} /></label><button className="button button-primary" type="submit" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={15} /> Generating…</> : <><Sparkles size={15} /> Generate recommendations</>}</button></form>{error && <div className="ai-error" role="alert"><strong>Recommendation unavailable</strong><p>{error}</p></div>}</section><section className="panel ai-result-panel"><div className="ai-feature-title"><span className="ai-mark"><Leaf size={17} /></span><div><h2>Recommended pathway</h2><p>Steps, resources, benefits, and safety notes.</p></div></div>{response ? <ResponseView response={response} /> : <div className="ai-empty"><Leaf size={24} /><strong>No recommendation yet</strong><p>Submit the material details to get an AI-generated response.</p></div>}<p className="ai-disclaimer"><ShieldCheck size={14} /> This is informational; verify process safety and local suitability.</p></section></div>
}

export function ProcessAssistant({ endpoint, title, placeholder, context }: { endpoint: AssistantEndpoint; title: string; placeholder: string; context: Record<string, unknown> }) {
  return <AIRequestPanel endpoint={endpoint} title={title} promptLabel="What would you like help with?" placeholder={placeholder} context={context} />
}

export function EnvironmentalImpact() {
  const [wasteType, setWasteType] = useState('Rice straw')
  const [quantityKg, setQuantityKg] = useState('1000')
  const [treatmentMethod, setTreatmentMethod] = useState('')
  const [location, setLocation] = useState('')
  const [response, setResponse] = useState<AIObject | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setResponse(null)
    try { setResponse(await requestAI<AIObject>('environmental-impact', { wasteType, quantityKg: Number(quantityKg), treatmentMethod, location })) }
    catch (requestError) { setError(toErrorMessage(requestError)) }
    finally { setBusy(false) }
  }
  return <section className="panel ai-impact-panel"><div className="ai-feature-title"><span className="ai-mark"><Leaf size={17} /></span><div><h2>Environmental impact assistant</h2><p>Potential outcomes only—estimates are not verified measurements.</p></div></div><form className="ai-impact-form" onSubmit={submit}><label>Material<select value={wasteType} onChange={(event) => setWasteType(event.target.value)}>{['Rice straw', 'Wheat straw', 'Cow dung', 'Vegetable waste', 'Fruit peels', 'Agricultural plastic'].map((value) => <option key={value}>{value}</option>)}</select></label><label>Quantity (kg)<input type="number" min="0" max="10000000" required value={quantityKg} onChange={(event) => setQuantityKg(event.target.value)} /></label><label>Treatment method<input maxLength={160} value={treatmentMethod} onChange={(event) => setTreatmentMethod(event.target.value)} placeholder="Optional" /></label><label>Location<input maxLength={160} value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Optional" /></label><button className="button button-primary" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={15} /> Estimating…</> : <><Sparkles size={15} /> Explain potential impact</>}</button></form>{error && <div className="ai-error" role="alert"><strong>Impact assistant unavailable</strong><p>{error}</p></div>}{response && <ResponseView response={response} />}<p className="ai-disclaimer"><ShieldCheck size={14} /> Potential impact only. Reliable estimates require local baselines and validated factors.</p></section>
}

export function AIChatWidget() {
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [connection, setConnection] = useState<{ state: string; label: string; detail: string }>({ state: 'idle', label: 'Connection not tested', detail: '' })
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try { const saved = localStorage.getItem('agri-ai-chat'); return saved ? JSON.parse(saved) as ChatMessage[] : [] } catch { return [] }
  })
  const widgetRef = useRef<HTMLDivElement>(null)
  const messagesRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const widget = widgetRef.current
    if (!widget) return
    const viewport = window.visualViewport
    const updateVisibleViewport = () => {
      const height = viewport?.height ?? window.innerHeight
      const offsetTop = viewport?.offsetTop ?? 0
      const keyboardInset = Math.max(0, window.innerHeight - height - offsetTop)
      widget.style.setProperty('--chat-visible-height', `${height}px`)
      widget.style.setProperty('--chat-keyboard-inset', `${keyboardInset}px`)
    }
    updateVisibleViewport()
    viewport?.addEventListener('resize', updateVisibleViewport)
    viewport?.addEventListener('scroll', updateVisibleViewport)
    window.addEventListener('resize', updateVisibleViewport)
    return () => {
      viewport?.removeEventListener('resize', updateVisibleViewport)
      viewport?.removeEventListener('scroll', updateVisibleViewport)
      window.removeEventListener('resize', updateVisibleViewport)
    }
  }, [])
  useEffect(() => {
    localStorage.setItem('agri-ai-chat', JSON.stringify(messages.slice(-16)))
    const conversation = messagesRef.current
    if (conversation) conversation.scrollTop = conversation.scrollHeight
  }, [messages, busy, error])
  async function checkConnection() {
    setConnection({ state: 'checking', label: 'Checking connection...', detail: '' })
    try {
      const result = await testAIConnection()
      if (result.success) {
        setConnection({ state: 'connected', label: 'Groq Connected', detail: `Verified model: ${result.model}` })
        return
      }
      const labels: Record<string, string> = {
        api_key_missing: 'API Key Missing',
        authentication_failed: 'Authentication Failed',
        quota_billing_issue: 'API Quota/Billing Issue',
        rate_limited: 'Rate Limit Exceeded',
        unsupported_model: 'Model Unavailable',
        connection_error: 'Connection Error',
      }
      setConnection({ state: 'error', label: labels[result.status] ?? 'Connection Error', detail: result.message })
    } catch (requestError) {
      setConnection({ state: 'error', label: 'Connection Error', detail: toErrorMessage(requestError) })
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const content = message.trim()
    if (!content || content.length > 2500 || busy) return
    const next = [...messages, { role: 'user' as const, content }].slice(-16)
    setMessages(next); setMessage(''); setError(''); setBusy(true)
    try {
      const result = await requestAI<{ reply: string }>('chat', { messages: next })
      setMessages((current) => [...current, { role: 'assistant' as const, content: result.reply }].slice(-16))
    } catch (requestError) { setError(toErrorMessage(requestError)) }
    finally { setBusy(false) }
  }
  return <div ref={widgetRef} className="ai-chat-widget"><button className="ai-chat-launch" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}>{open ? <X size={19} /> : <MessageCircle size={19} />}<span>{open ? 'Close assistant' : 'Ask AgriWaste AI'}</span><ChevronDown size={14} className={open ? 'chat-chevron-open' : ''} /></button>
    {open && <section className="ai-chat-panel" aria-label="AgriWaste AI assistant"><header><span className="ai-chat-avatar"><Bot size={18} /></span><div><strong>AgriWaste AI Assistant</strong><small>Informational guidance</small></div><button onClick={() => { setMessages([]); localStorage.removeItem('agri-ai-chat'); setError('') }} aria-label="Clear chat history" title="Clear chat history"><X size={15} /></button></header><div className={`ai-connection-row ${connection.state}`}><div className="ai-connection-copy" role="status" aria-live="polite"><span className="ai-connection-label">{connection.label}</span>{connection.detail && <small>{connection.detail}</small>}</div><button className="button button-outline ai-connection-test" type="button" onClick={checkConnection} disabled={connection.state === 'checking'}>{connection.state === 'checking' && <LoaderCircle className="spin" size={13} />}Test AI Connection</button></div><div ref={messagesRef} className="ai-chat-messages">{messages.length === 0 && <div className="chat-empty"><Sparkles size={20} /><strong>What can I help you explore?</strong><p>Ask about composting, crop residues, biogas, biofertilizer, or agricultural plastics.</p></div>}{messages.map((item, index) => <div className={`chat-message ${item.role}`} key={`${index}-${item.role}`}><span>{item.role === 'assistant' ? <Bot size={13} /> : 'You'}</span><p>{item.content}</p></div>)}{busy && <div className="chat-thinking"><LoaderCircle className="spin" size={15} />Waiting for the AI response…</div>}{error && <div className="ai-error chat-error" role="alert"><strong>Assistant unavailable</strong><p>{error}</p></div>}</div><form className="ai-chat-form" onSubmit={submit}><textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={2} maxLength={2500} placeholder="Ask an agricultural waste question…" aria-label="Message to AI assistant" /><button type="submit" disabled={busy || !message.trim()} aria-label="Send message"><Send size={16} /></button></form><small className="chat-footnote"><ShieldCheck size={12} /> AI answers can be incomplete. Verify safety and local guidance.</small></section>}
  </div>
}
