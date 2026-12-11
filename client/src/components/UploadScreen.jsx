import { useState } from 'react'
import { isPdf } from '../files'

// Shown before any PDF is indexed: one large drop zone in the middle of the page.
export default function UploadScreen({ onFile }) {
  const [dragOver, setDragOver] = useState(false)
  const [localError, setLocalError] = useState('')

  function choose(file) {
    if (!file) return
    if (!isPdf(file)) {
      setLocalError('Please choose a PDF file.')
      return
    }
    setLocalError('')
    onFile(file)
  }

  return (
    <section className="upload-screen">
      <div
        className={`dropzone${dragOver ? ' drag-over' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragOver(false)
          choose(event.dataTransfer.files?.[0])
        }}
      >
        <div className="dropzone-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="40" height="40">
            <path
              d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M12 18v-6 M9 15l3-3 3 3"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <h2>Upload a PDF to start</h2>
        <p>Drop it here, or choose a file. You can then read it and ask questions side by side.</p>
        <input
          id="pdf-file"
          type="file"
          accept="application/pdf,.pdf"
          onChange={(event) => {
            choose(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        <label htmlFor="pdf-file" className="button primary">
          Choose PDF
        </label>
        {localError ? (
          <p className="error" role="alert">
            {localError}
          </p>
        ) : null}
      </div>
    </section>
  )
}
