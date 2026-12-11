async function readError(response) {
  let message = `Request failed (${response.status})`
  try {
    const body = await response.json()
    if (body?.error) message = body.error
  } catch {
    // Response was not JSON; keep the status message.
  }
  const error = new Error(message)
  error.status = response.status
  throw error
}

export async function uploadPdf(file) {
  const form = new FormData()
  form.append('file', file)
  const response = await fetch('/upload', { method: 'POST', body: form })
  if (!response.ok) await readError(response)
  return response.json()
}

// Admin only: deletes every document and passage on the server
export async function clearAllData(password) {
  const response = await fetch('/admin/clear', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  })
  if (!response.ok) await readError(response)
  return response.json()
}

export async function fetchModels() {
  const response = await fetch('/models')
  if (!response.ok) await readError(response)
  return response.json()
}

export async function askQuestion(documentId, question, model) {
  const response = await fetch('/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentId, question, model: model || undefined }),
  })
  if (!response.ok) await readError(response)
  return response.json()
}
