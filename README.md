# Smart Document Search

Upload a PDF, ask questions about it in plain English, and get answers drawn from that document.

It is a Retrieval-Augmented Generation (RAG) app: a React frontend, an Express API, PostgreSQL with pgvector for similarity search, Google Gemini for embeddings, and either Claude (the default) or Gemini for answers.

## Features

- Upload a PDF by drag and drop or file picker
- Page-by-page text extraction, so every passage keeps its page number
- Overlapping text chunks, so a sentence cut at a chunk boundary still appears whole in a neighbouring chunk
- Semantic search limited to the uploaded document
- Answers generated only from the retrieved passages
- Choice of answer model: the app lists the models the configured provider offers, and remembers the choice in the browser

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite 8, Oxlint, plain CSS |
| Backend | Node.js (ES modules), Express 5, Multer, CORS, dotenv |
| PDF parsing | `pdf-parse` 2 |
| AI SDKs | Anthropic SDK (`@anthropic-ai/sdk`) for Claude; Vercel AI SDK (`ai`, `@ai-sdk/google`) for Gemini |
| Embedding model | `gemini-embedding-001`, 768 dimensions |
| Answer model | Chosen by the user from the provider's live model list; defaults `claude-opus-5-5` or `gemini-3.5-flash-lite` |
| Database | PostgreSQL with pgvector (Supabase works), accessed through `pg` |

## Project structure

```text
smart-doc-search/
├── client/                      Frontend
│   ├── public/                  Static files, including sample.pdf
│   ├── src/
│   │   ├── components/
│   │   │   ├── UploadPanel.jsx  PDF picker, drag and drop, file type check
│   │   │   └── ChatPanel.jsx    Model picker, question form and messages
│   │   ├── api.js               Calls to /upload, /ask and /models
│   │   ├── App.jsx              App state: document, messages, model, errors
│   │   ├── App.css, index.css   Styles
│   │   └── main.jsx             React entry point
│   ├── index.html
│   ├── vite.config.js           Dev proxy to the backend
│   └── package.json
├── server/                      Backend
│   ├── ai/
│   │   ├── index.js             Picks the provider from AI_PROVIDER; caches its model list
│   │   ├── claude.js            Lists Claude models; answers with Claude
│   │   ├── google.js            Lists Gemini models; answers with Gemini
│   │   └── embeddings.js        Embeddings (always Gemini)
│   ├── server.js                Express app: upload, indexing, search, answers
│   ├── schema.sql               Database tables and vector index
│   ├── .env                     Secrets (you create this; never commit it)
│   └── package.json
├── .gitignore
└── README.md
```

## How it works

**Indexing a PDF (`POST /upload`)**

1. Multer holds the uploaded file in memory.
2. `pdf-parse` extracts the text of each page.
3. Each page is split into chunks of 1,000 characters with a 150-character overlap. Chunks of 30 characters or fewer are skipped.
4. Gemini converts each chunk into a 768-dimension vector.
5. The document and its chunks are saved in one database transaction, which is rolled back if any insert fails.

**Answering a question (`POST /ask`)**

1. The question is embedded with the same model.
2. pgvector finds the 5 closest chunks in that document by cosine distance (`<=>`).
3. Those chunks go to the chosen model of the configured provider (Claude or Gemini) with an instruction to answer only from them, or to say the answer could not be found.
4. The answer, the model that wrote it, and the 5 chunks are returned as `answer`, `model` and `sources`. The frontend shows the answer and the model's name.

## Choosing the AI provider

Set `AI_PROVIDER` in `server/.env`, then restart the backend, which prints the active provider, its default model and how many models it offers at startup.

| `AI_PROVIDER` | Default answer model | Code |
| --- | --- | --- |
| `claude` (default if unset) | `claude-opus-5-5` | [server/ai/claude.js](server/ai/claude.js) |
| `google` | `gemini-3.5-flash-lite` | [server/ai/google.js](server/ai/google.js) |

The setting changes only who writes the answers. Embeddings always use Gemini, because Claude has no embedding model and questions must be embedded by the same model as the stored chunks. You can switch providers without uploading documents again, but the Google key is always required.

### Choosing the model

The provider is fixed by `.env`; the model is chosen in the app. The backend asks the provider's API which models it offers (`GET /models`), and the Ask panel shows them in a **Model** dropdown. The choice is saved in the browser per provider, and each answer is labelled with the model that wrote it.

- **Google:** the Gemini API lists every model, including speech, image, music, embedding and live-audio ones. Only Gemini and Gemma models that write text are shown.
- **Claude:** every model on the Anthropic Models API is shown. Settings an older model does not accept (effort, refusal fallbacks) are left out for it.
- The list is cached for 10 minutes; restart the backend to refresh it sooner.
- Set `AI_MODEL` in `server/.env` to change the default model. If it is not in the list, the first listed model is preselected instead and a warning is printed at startup.
- A listed model is not always usable with your key. Some are retired for new users and some have no free-tier quota. Those return a short error asking you to choose another model.
- If the model list cannot be loaded, the app still works with the default model.

The Claude API is billed separately from a Claude subscription (Pro or Max), so the account behind the API key needs its own credit.

## Getting started

### Prerequisites

- Node.js 22.12 or newer
- A PostgreSQL database with the pgvector extension available, such as a Supabase project
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)
- An Anthropic API key with credit from the [Claude Console](https://platform.claude.com), unless you use `AI_PROVIDER=google`

### 1. Install dependencies

The backend and frontend are separate projects, each with its own dependencies. From the `smart-doc-search` folder:

```bash
cd server
npm install
```

```bash
cd client
npm install
```

### 2. Create the database tables

Run [server/schema.sql](server/schema.sql) in the Supabase SQL editor, or with `psql`:

```bash
psql "<your-database-url>" -f server/schema.sql
```

### 3. Add environment variables

Create `server/.env`:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
GOOGLE_GENERATIVE_AI_API_KEY=your-gemini-api-key
ANTHROPIC_API_KEY=your-anthropic-api-key
AI_PROVIDER=claude
# Optional: default answer model (otherwise the provider's built-in default)
# AI_MODEL=claude-opus-5-5
```

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Embeddings, and answers when `AI_PROVIDER=google` (always required) |
| `ANTHROPIC_API_KEY` | Answers when `AI_PROVIDER=claude` |
| `AI_PROVIDER` | `claude` (default) or `google` |
| `AI_MODEL` | Optional default answer model, e.g. `gemini-3.5-flash` |
| `PORT` | Optional backend port (default `3000`); hosting platforms usually set it |

### 4. Run the app

Start the backend and frontend in two terminals, from the `smart-doc-search` folder.

Backend, on http://localhost:3000:

```bash
cd server
npm run dev
```

Frontend, on http://localhost:5173:

```bash
cd client
npm run dev
```

Press `Ctrl + C` in each terminal to stop it.

Open http://localhost:5173. To try it, upload `client/public/sample.pdf` and ask "What is the harbor code?"

In development, Vite forwards `/upload`, `/ask` and `/models` to the backend (see `client/vite.config.js`).

## Scripts

| Run from | Command | What it does |
| --- | --- | --- |
| `server/` | `npm run dev` | Starts the backend |
| `client/` | `npm run dev` | Starts the frontend |
| `client/` | `npm run build` | Builds the frontend into `client/dist` |
| `client/` | `npm run preview` | Serves the built frontend locally |
| `client/` | `npm run lint` | Runs Oxlint |

The backend does not restart when you edit it; stop it and start it again. There are no automated tests yet.

## API

### `POST /upload`

Send `multipart/form-data` with the PDF in a field named `file`.

```bash
curl -F "file=@client/public/sample.pdf" http://localhost:3000/upload
```

```json
{
  "message": "PDF processed and indexed!",
  "documentId": "<document id>",
  "totalChunks": 1
}
```

### `GET /models`

Lists the models of the provider set by `AI_PROVIDER`.

```json
{
  "provider": "google",
  "defaultModel": "gemini-3.5-flash-lite",
  "models": [
    { "id": "gemini-3.5-flash", "name": "Gemini 3.5 Flash" },
    { "id": "gemini-3.5-flash-lite", "name": "Gemini 3.5 Flash Lite" }
  ]
}
```

### `POST /ask`

`model` is optional; without it the default model answers.

```json
{
  "documentId": "<document id>",
  "question": "What is the harbor code?",
  "model": "gemini-3.5-flash"
}
```

```json
{
  "answer": "The harbor code is blue-heron-42.",
  "model": { "id": "gemini-3.5-flash", "name": "Gemini 3.5 Flash" },
  "sources": [
    { "pageNumber": 1, "content": "The harbor code is blue-heron-42." }
  ]
}
```

Answer wording varies between requests. If the document has no chunks, or the ID does not exist, `sources` is empty, `model` is left out, and the answer says no relevant information was found.

### Errors

Errors are returned as `{ "error": "message" }`.

| Status | Cause |
| --- | --- |
| `400` | No file was sent, `question` or `documentId` is missing, or `model` is not offered by the provider or not available to the API key |
| `429` | The chosen model has no quota left on the API key, or is rate-limited |
| `500` | PDF parsing, Claude, Gemini, or database failure |
| `502` | `GET /models` could not reach the provider's API |

## Database

| Table | Columns |
| --- | --- |
| `documents` | `id`, `filename`, `storage_path` (not used yet), `created_at` |
| `document_chunks` | `id`, `document_id`, `page_number`, `content`, `embedding vector(768)` |

Deleting a document also deletes its chunks. An HNSW index on `embedding` speeds up cosine similarity search.

`schema.sql` creates `uuid` IDs. A database created from an earlier version may use integer IDs instead. The code works with either, but `create table if not exists` will not convert existing tables.

## Current limitations

- Scanned PDFs are not supported, because there is no OCR.
- The app works with one document at a time. Refreshing the page clears the document and chat, although the indexed data stays in the database.
- Each question is answered independently; earlier messages are not sent to the model.
- The 5 nearest chunks are always used, with no minimum similarity.
- Only the frontend checks the file type, and the backend sets no upload size limit.
- There is no login, so anyone who can reach the API can upload files and query any document ID.
- The allowed frontend origin (`http://localhost:5173`) is hard-coded, and the Vite proxy is for development only. Both need changing before deployment. The backend port can be set with `PORT`.
