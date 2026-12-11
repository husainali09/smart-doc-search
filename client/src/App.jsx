import { useEffect, useRef, useState } from 'react'
import { askQuestion, fetchModels, uploadPdf } from './api'
import { isPdf } from './files'
import ChatPanel from './components/ChatPanel'
import PdfViewer from './components/PdfViewer'
import ProcessingScreen from './components/ProcessingScreen'
import SettingsMenu from './components/SettingsMenu'
import UploadScreen from './components/UploadScreen'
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
  // The indexed PDF: { id, filename, totalChunks, url } where url previews the local file
  const [document, setDocument] = useState(null)
  // The file being processed right now, if any
  const [processing, setProcessing] = useState(null)
  const [messages, setMessages] = useState([])
  const [asking, setAsking] = useState(false)
  const [previewPage, setPreviewPage] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [catalog, setCatalog] = useState({ status: 'loading', provider: '', models: [] })
  const [modelId, setModelId] = useState('')
  const replaceInput = useRef(null)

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

  // Free the preview's object URL when the document is replaced or the page closes
  useEffect(() => {
    if (!document?.url) return undefined
    return () => URL.revokeObjectURL(document.url)
  }, [document?.url])

  function onModelChange(id) {
    setModelId(id)
    if (catalog.provider) storeModel(catalog.provider, id)
  }

  // After the admin clears the database, the open document no longer exists
  function onCleared({ deletedDocuments, deletedChunks }) {
    setDocument(null)
    setMessages([])
    setPreviewPage(null)
    setError('')
    setNotice(
      `Session cleared: deleted ${deletedDocuments} ${deletedDocuments === 1 ? 'document' : 'documents'} and ${deletedChunks} ${deletedChunks === 1 ? 'passage' : 'passages'}.`
    )
  }

  async function onUpload(file) {
    setProcessing(file)
    setError('')
    setNotice('')
    try {
      const result = await uploadPdf(file)
      setDocument({
        id: result.documentId,
        filename: file.name,
        totalChunks: result.totalChunks,
        url: URL.createObjectURL(file),
      })
      setMessages([])
      setPreviewPage(null)
    } catch (err) {
      // On failure the previous document, if any, stays open
      setError(err.message || 'Upload failed')
    } finally {
      setProcessing(null)
    }
  }

  async function onAsk(question) {
    if (!document) return
    setMessages((current) => [...current, { id: nextId(), role: 'user', text: question }])
    setAsking(true)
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
          sources: result.sources,
        },
      ])
    } catch (err) {
      setError(err.message || 'Question failed')
    } finally {
      setAsking(false)
    }
  }

  let content
  if (processing) {
    content = <ProcessingScreen file={processing} />
  } else if (document) {
    content = (
      <div className="workspace">
        <ChatPanel
          document={document}
          messages={messages}
          asking={asking}
          onAsk={onAsk}
          onShowPage={setPreviewPage}
          catalog={catalog}
          modelId={modelId}
          onModelChange={onModelChange}
        />
        <PdfViewer url={document.url} filename={document.filename} page={previewPage} />
      </div>
    )
  } else {
    content = <UploadScreen onFile={onUpload} />
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <p className="eyebrow">Smart document search</p>
          <h1>Ask a PDF</h1>
        </div>
        <div className="topbar-actions">
          {document && !processing ? (
            <div className="doc-bar">
              <p className="doc-name" title={document.filename}>
                {document.filename}
                <span>
                  {document.totalChunks} {document.totalChunks === 1 ? 'passage' : 'passages'}{' '}
                  indexed
                </span>
              </p>
              <input
                ref={replaceInput}
                type="file"
                accept="application/pdf,.pdf"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  if (!isPdf(file)) {
                    setError('Please choose a PDF file.')
                    return
                  }
                  onUpload(file)
                }}
              />
              <button
                type="button"
                className="button"
                disabled={asking}
                title="Replaces the current PDF and clears the chat"
                onClick={() => replaceInput.current?.click()}
              >
                Upload another PDF
              </button>
            </div>
          ) : null}
          <SettingsMenu disabled={Boolean(processing) || asking} onCleared={onCleared} />
        </div>
      </header>

      {notice ? (
        <p className="banner success" role="status">
          {notice}
          <button type="button" aria-label="Dismiss" onClick={() => setNotice('')}>
            ×
          </button>
        </p>
      ) : null}

      {error ? (
        <p className="banner" role="alert">
          {error}
          <button type="button" aria-label="Dismiss" onClick={() => setError('')}>
            ×
          </button>
        </p>
      ) : null}

      <main>{content}</main>
    </div>
  )
}
