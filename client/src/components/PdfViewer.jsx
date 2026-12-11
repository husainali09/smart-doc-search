// Shows the uploaded PDF with the browser's built-in PDF viewer.
// `page` opens the viewer at that page (used by the source links in the chat).
export default function PdfViewer({ url, filename, page }) {
  // view=FitH fits the page to the panel's width
  const src = page ? `${url}#page=${page}&view=FitH` : `${url}#view=FitH`

  return (
    <section className="pdf-pane" aria-label="PDF preview">
      {/* A new key reloads the viewer so it jumps to the requested page */}
      <iframe key={src} src={src} title={`Preview of ${filename}`} />
    </section>
  )
}
