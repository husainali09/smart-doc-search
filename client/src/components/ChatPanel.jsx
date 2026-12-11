import { useEffect, useRef, useState } from 'react'

const PROVIDER_LABELS = { claude: 'Claude', google: 'Google Gemini' }

const SUGGESTIONS = [
  'Summarize this document in a few sentences',
  'What are the key points?',
  'List any dates, names or numbers mentioned',
]

function ModelPicker({ catalog, modelId, disabled, onChange }) {
  if (catalog.status === 'loading') {
    return <p className="model-note">Loading models…</p>
  }
  if (catalog.status === 'error') {
    return (
      <p className="model-note" title={catalog.message}>
        Model list unavailable; the default model will answer.
      </p>
    )
  }

  const provider = PROVIDER_LABELS[catalog.provider] ?? catalog.provider
  return (
    <div className="model-picker">
      <label htmlFor="model">{provider} model</label>
      <select
        id="model"
        value={modelId}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {catalog.models.map((model) => (
          <option key={model.id} value={model.id}>
            {model.name}
          </option>
        ))}
      </select>
    </div>
  )
}

// Page numbers an answer drew on, each once, in order
function sourcePages(sources) {
  return [...new Set((sources ?? []).map((source) => source.pageNumber))].sort((a, b) => a - b)
}

export default function ChatPanel({
  document,
  messages,
  asking,
  onAsk,
  onShowPage,
  catalog,
  modelId,
  onModelChange,
}) {
  const [question, setQuestion] = useState('')
  const threadEnd = useRef(null)
  const canAsk = !asking && question.trim().length > 0

  // Keep the newest message in view
  useEffect(() => {
    threadEnd.current?.scrollIntoView({ block: 'end' })
  }, [messages, asking])

  function send(text) {
    const trimmed = text.trim()
    if (!trimmed || asking) return
    setQuestion('')
    onAsk(trimmed)
  }

  return (
    <section className="chat-pane" aria-label="Chat about the PDF">
      <header className="chat-header">
        <div>
          <h2>Ask about this PDF</h2>
          <p className="meta">Answers come only from {document.filename}</p>
        </div>
        <ModelPicker
          catalog={catalog}
          modelId={modelId}
          disabled={asking}
          onChange={onModelChange}
        />
      </header>

      <div className="thread" aria-live="polite">
        {messages.length === 0 ? (
          <div className="empty-chat">
            <p>Ask anything about the document, or start with one of these:</p>
            <div className="suggestions">
              {SUGGESTIONS.map((text) => (
                <button key={text} type="button" disabled={asking} onClick={() => send(text)}>
                  {text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) => {
            const pages = message.role === 'assistant' ? sourcePages(message.sources) : []
            return (
              <article key={message.id} className={`message ${message.role}`}>
                {message.role === 'assistant' ? (
                  <p className="role">
                    Answer{message.modelName ? <span> · {message.modelName}</span> : null}
                  </p>
                ) : null}
                <p className="text">{message.text}</p>
                {pages.length > 0 ? (
                  <div className="sources">
                    <span>Pages used:</span>
                    {pages.map((page) => (
                      <button
                        key={page}
                        type="button"
                        title={`Show page ${page} in the preview`}
                        onClick={() => onShowPage(page)}
                      >
                        {page}
                      </button>
                    ))}
                  </div>
                ) : null}
              </article>
            )
          })
        )}
        {asking ? (
          <div className="message assistant typing" aria-label="Looking through the document">
            <span />
            <span />
            <span />
          </div>
        ) : null}
        <div ref={threadEnd} />
      </div>

      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault()
          send(question)
        }}
      >
        <label className="sr-only" htmlFor="question">
          Question
        </label>
        <input
          id="question"
          value={question}
          placeholder="Ask a question about this PDF"
          autoComplete="off"
          disabled={asking}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <button type="submit" className="button primary" disabled={!canAsk}>
          {asking ? 'Asking…' : 'Ask'}
        </button>
      </form>
    </section>
  )
}
