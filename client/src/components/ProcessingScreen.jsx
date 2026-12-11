import { useEffect, useState } from 'react'
import { formatSize } from '../files'

// Shown while the server reads, chunks and embeds the PDF. The server reports
// no progress, so this shows what is happening and how long it has taken.
export default function ProcessingScreen({ file }) {
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    const started = Date.now()
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [file])

  return (
    <section className="processing-screen" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <h2>Processing your PDF</h2>
      <p className="processing-file">
        {file.name} <span>{formatSize(file.size)}</span>
      </p>
      <ol className="processing-steps">
        <li>Reading the text of each page</li>
        <li>Splitting it into passages and creating embeddings</li>
        <li>Saving them for search</li>
      </ol>
      <p className="processing-time">
        {seconds}s elapsed. Large PDFs can take a minute.
      </p>
    </section>
  )
}
