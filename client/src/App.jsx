import { useEffect, useState } from 'react'
import { askQuestion, fetchModels, uploadPdf } from './api'
import ChatPanel from './components/ChatPanel'
import UploadPanel from './components/UploadPanel'
import './App.css'

let messageSeq = 0

function nextId() {
  messageSeq += 1
  return `m${messageSeq}`
}

// The chosen model is remembered per provider, since model ids differ between them
function storageKey(provider) {
  return `smart-doc-search:model:${provider}`
}

function readStoredModel(provider) {
  try {
    return localStorage.getItem(storageKey(provider))
  } catch {
    return null
  }
}

function storeModel(provider, modelId) {
  try {
    localStorage.setItem(storageKey(provider), modelId)
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts for this visit.
  }
}

export default function App() {
  const [document, setDocument] = useState(null)
  const [messages, setMessages] = useState([])
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [catalog, setCatalog] = useState({ status: 'loading', provider: '', models: [] })
  const [modelId, setModelId] = useState('')

  useEffect(() => {
    let ignore = false
    fetchModels()
      .then((result) => {
        if (ignore) return
        const ids = result.models.map((m) => m.id)
        const stored = readStoredModel(result.provider)
        setCatalog({ status: 'ready', provider: result.provider, models: result.models })
        setModelId(stored && ids.includes(stored) ? stored : result.defaultModel || '')
      })
      .catch((err) => {
        if (ignore) return
        // Questions still work: the server then uses its default model
        setCatalog({ status: 'error', provider: '', models: [], message: err.message })
      })
    return () => {
      ignore = true
    }
  }, [])

  function onModelChange(id) {
    setModelId(id)
    if (catalog.provider) storeModel(catalog.provider, id)
  }

  async function onUpload(file) {
    setBusy('upload')
    setError('')
    try {
      const result = await uploadPdf(file)
      setDocument({
        id: result.documentId,
        filename: file.name,
        totalChunks: result.totalChunks,
      })
      setMessages([])
    } catch (err) {
      setError(err.message || 'Upload failed')
    } finally {
      setBusy(null)
    }
  }

  async function onAsk(question) {
    if (!document) {
      setError('Upload a PDF before asking a question.')
      return
    }
    const userId = nextId()
    setMessages((current) => [...current, { id: userId, role: 'user', text: question }])
    setBusy('ask')
    setError('')
    try {
      const result = await askQuestion(document.id, question, modelId)
      setMessages((current) => [
        ...current,
        {
          id: nextId(),
          role: 'assistant',
          text: result.answer,
          modelName: result.model?.name,
        },
      ])
    } catch (err) {
      setError(err.message || 'Question failed')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <p className="eyebrow">Smart document search</p>
          <h1>Ask a PDF</h1>
        </div>
      </header>

      {error ? (
        <p className="banner" role="alert">
          {error}
        </p>
      ) : null}

      <main>
        <UploadPanel document={document} busy={busy} onUpload={onUpload} />
        <ChatPanel
          document={document}
          messages={messages}
          busy={busy}
          onAsk={onAsk}
          catalog={catalog}
          modelId={modelId}
          onModelChange={onModelChange}
        />
      </main>
    </div>
  )
}
