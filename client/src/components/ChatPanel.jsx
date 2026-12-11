import { useState } from 'react'

const PROVIDER_LABELS = { claude: 'Claude', google: 'Google Gemini' }

function ModelPicker({ catalog, modelId, disabled, onChange }) {
  if (catalog.status === 'loading') {
    return <p className="model-note">Loading models…</p>
  }
  if (catalog.status === 'error') {
    return (
      <p className="model-note" title={catalog.message}>
        Model list unavailable; the server&apos;s default model will answer.
      </p>
    )
  }

  const provider = PROVIDER_LABELS[catalog.provider] ?? catalog.provider
  return (
    <div className="model-picker">
      <label htmlFor="model">
        Model <span>{provider} · {catalog.models.length} available</span>
      </label>
      <select
        id="model"
        value={modelId}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {catalog.models.map((model) => (
          <option key={model.id} value={model.id}>
            {model.name} ({model.id})
          </option>
        ))}
      </select>
    </div>
  )
}

export default function ChatPanel({
  document,
  messages,
  busy,
  onAsk,
  catalog,
  modelId,
  onModelChange,
}) {
  const [question, setQuestion] = useState('')
  const asking = busy === 'ask'
  const canAsk = Boolean(document) && !busy && question.trim().length > 0

  function submit(event) {
    event.preventDefault()
    const text = question.trim()
    if (!document || !text || busy) return
    setQuestion('')
    onAsk(text)
  }

  return (
    <section className="panel chat-panel">
      <header className="panel-header">
        <h2>Ask</h2>
        <p className="meta">
          {document
            ? `Questions stay on ${document.filename}`
            : 'Index a PDF before asking'}
        </p>
        <ModelPicker
          catalog={catalog}
          modelId={modelId}
          disabled={busy === 'ask'}
          onChange={onModelChange}
        />
      </header>

      <div className="thread" aria-live="polite">
        {messages.length === 0 ? (
          <p className="empty">
            {document
              ? `Ask anything about ${document.filename}.`
              : 'Upload a PDF, then ask a question about it.'}
          </p>
        ) : (
          messages.map((message) => (
            <article key={message.id} className={`message ${message.role}`}>
              <p className="role">
                {message.role === 'user' ? 'You' : 'Answer'}
                {message.modelName ? <span> · {message.modelName}</span> : null}
              </p>
              <p className="text">{message.text}</p>
            </article>
          ))
        )}
        {asking ? <p className="pending">Looking through the document…</p> : null}
      </div>

      <form className="ask-form" onSubmit={submit}>
        <label className="sr-only" htmlFor="question">
          Question
        </label>
        <input
          id="question"
          value={question}
          placeholder={document ? 'Ask a question about this PDF' : 'Upload a PDF first'}
          disabled={!document || Boolean(busy)}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <button type="submit" disabled={!canAsk}>
          {asking ? 'Asking…' : 'Ask'}
        </button>
      </form>
    </section>
  )
}
