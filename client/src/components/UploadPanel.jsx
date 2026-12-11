import { useState } from 'react'

function isPdf(file) {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

export default function UploadPanel({ document, busy, onUpload }) {
  const [dragOver, setDragOver] = useState(false)
  const [localError, setLocalError] = useState('')
  const uploading = busy === 'upload'

  function chooseFile(file) {
    if (!file) {
      setLocalError('Choose a PDF to upload.')
      return
    }
    if (!isPdf(file)) {
      setLocalError('Please upload a PDF file.')
      return
    }
    setLocalError('')
    onUpload(file)
  }

  function onDrop(event) {
    event.preventDefault()
    setDragOver(false)
    if (uploading) return
    chooseFile(event.dataTransfer.files?.[0])
  }

  return (
    <section className="panel upload-panel">
      <header className="panel-header">
        <h2>Document</h2>
        {document ? (
          <p className="meta">
            {document.filename}
            <span>{document.totalChunks} chunks indexed</span>
          </p>
        ) : (
          <p className="meta">No PDF indexed yet</p>
        )}
      </header>

      <div
        className={`dropzone${dragOver ? ' drag-over' : ''}${uploading ? ' disabled' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          if (!uploading) setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
      >
        <input
          id="pdf-file"
          type="file"
          accept="application/pdf,.pdf"
          disabled={uploading}
          onChange={(event) => {
            chooseFile(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        <label htmlFor="pdf-file">
          {uploading ? 'Indexing PDF…' : 'Drop a PDF here, or click to choose one'}
        </label>
        <p>A new upload replaces the current document and clears the chat.</p>
      </div>

      {localError ? (
        <p className="error" role="alert">
          {localError}
        </p>
      ) : null}
    </section>
  )
}
