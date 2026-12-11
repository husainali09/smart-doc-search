import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { PDFParse } from 'pdf-parse';
import pg from 'pg';
import { createProvider } from './ai/index.js';
import { embedChunks, embedQuestion } from './ai/embeddings.js';
import { registerAdminRoutes } from './admin.js';

const provider = createProvider();

const app = express();
app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());
const upload = multer({ storage: multer.memoryStorage() });
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

// This app's tables live in their own schema, because the Supabase project is
// shared with other apps. Names are schema-qualified rather than relying on
// search_path, which Supabase's connection pooler does not keep.
const DOCUMENTS_TABLE = 'smart_search.documents';
const CHUNKS_TABLE = 'smart_search.document_chunks';

registerAdminRoutes(app, pool, { documentsTable: DOCUMENTS_TABLE, chunksTable: CHUNKS_TABLE });

// Helper: Split text into ~1000-char chunks with 150-char overlap
function chunkText(text, chunkSize = 1000, overlap = 150) {
	const cleanText = text.replace(/\s+/g, ' ').trim();
	const chunks = [];
	let start = 0;

	while (start < cleanText.length) {
		const end = start + chunkSize;
		chunks.push(cleanText.slice(start, end));
		start += chunkSize - overlap;
	}
	return chunks;
}

app.post('/upload', upload.single('file'), async (req, res) => {
	try {
		if (!req.file) return res.status(400).json({ error: 'No PDF uploaded' });

		// 1. Extract text page-by-page
		const parser = new PDFParse({ data: new Uint8Array(req.file.buffer) });
		let pages = [];
		try {
			const parsed = await parser.getText();
			pages = parsed.pages.map((page) => ({
				pageNumber: page.num,
				text: page.text,
			}));
		} finally {
			await parser.destroy();
		}

		// 2. Chop each page into smaller chunks while keeping the page number
		const allChunks = [];
		for (const page of pages) {
			const pageChunks = chunkText(page.text);
			for (const content of pageChunks) {
				if (content.length > 30) { // skip empty/tiny headers
					allChunks.push({ pageNumber: page.pageNumber, content });
				}
			}
		}

		// 3. Convert all chunks into numbers (embeddings) using Gemini (Free Tier)
		const embeddings = await embedChunks(allChunks.map((c) => c.content));

		// 4. Save document & chunks + vectors into Postgres
		const client = await pool.connect();
		try {
			await client.query('BEGIN');
			const docRes = await client.query(
				`INSERT INTO ${DOCUMENTS_TABLE} (filename) VALUES ($1) RETURNING id`,
				[req.file.originalname]
			);
			const documentId = docRes.rows[0].id;

			for (let i = 0; i < allChunks.length; i++) {
				// pgvector expects arrays formatted like '[0.12, -0.45, ...]'
				const vectorString = `[${embeddings[i].join(',')}]`;
				await client.query(
					`INSERT INTO ${CHUNKS_TABLE} (document_id, page_number, content, embedding)
           VALUES ($1, $2, $3, $4)`,
					[documentId, allChunks[i].pageNumber, allChunks[i].content, vectorString]
				);
			}
			await client.query('COMMIT');
			res.json({
				message: 'PDF processed and indexed!',
				documentId,
				totalChunks: allChunks.length,
			});
		} catch (err) {
			await client.query('ROLLBACK');
			throw err;
		} finally {
			client.release();
		}
	} catch (error) {
		console.error(error);
		res.status(500).json({ error: error.message });
	}
});


// Models the configured provider (AI_PROVIDER) offers for writing answers
app.get('/models', async (req, res) => {
	try {
		const models = await provider.listModels();
		const ids = models.map((m) => m.id);
		res.json({
			provider: provider.name,
			defaultModel: ids.includes(provider.defaultModel) ? provider.defaultModel : (ids[0] ?? null),
			models: models.map(({ id, name }) => ({ id, name })),
		});
	} catch (error) {
		console.error(error);
		res.status(502).json({ error: `Could not load the ${provider.name} model list: ${error.message}` });
	}
});


app.post('/ask', async (req, res) => {
	try {
		const { question, documentId, model } = req.body;

		if (!question || !documentId) {
			return res.status(400).json({
				error: 'Question and documentId are required'
			});
		}
		if (model !== undefined && typeof model !== 'string') {
			return res.status(400).json({ error: 'model must be a string' });
		}

		// Check the chosen model before doing any embedding or database work
		const chosenModel = await provider.resolveModel(model);

		// 1. Convert user's question into an embedding
		const embedding = await embedQuestion(question);

		// 2. Search PostgreSQL for the most relevant chunks
		const vectorString = `[${embedding.join(',')}]`;

		const result = await pool.query(
			`SELECT content, page_number
             FROM ${CHUNKS_TABLE}
             WHERE document_id = $2
             ORDER BY embedding <=> $1::vector
             LIMIT 5`,
			[vectorString, documentId]
		);

		const relevantChunks = result.rows;

		if (relevantChunks.length === 0) {
			return res.json({
				answer: 'No relevant information found in this document.',
				sources: []
			});
		}

		// 3. Prepare PDF context for the LLM
		const context = relevantChunks.map((chunk) =>
			`Page ${chunk.page_number}: ${chunk.content}`
		).join('\n\n');

		// 4. Ask the configured provider to answer with the chosen model (or the default)
		const answer = await provider.generateAnswer({ context, question, model: chosenModel });

		// 5. Return answer to frontend
		res.json({
			answer,
			model: { id: chosenModel.id, name: chosenModel.name },
			sources: relevantChunks.map(chunk => ({
				pageNumber: chunk.page_number,
				content: chunk.content
			}))
		});

	} catch (error) {
		console.error(error);
		res.status(error.httpStatus ?? 500).json({ error: error.message });
	}
});


// Hosting platforms set PORT; locally it defaults to 3000
const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, async (error) => {
	// Express 5 reports listen errors here, e.g. EADDRINUSE when the port is taken
	if (error) {
		console.error(`Could not start on port ${PORT}: ${error.message}`);
		process.exit(1);
	}
	console.log(`Server running on http://localhost:${PORT}`);
	console.log(`Provider: ${provider.name} (default model: ${provider.defaultModel})`);
	try {
		const models = await provider.listModels();
		console.log(`Models available: ${models.length}`);
		if (!models.some((m) => m.id === provider.defaultModel)) {
			console.warn(`Warning: default model "${provider.defaultModel}" is not in the ${provider.name} model list`);
		}
	} catch (error) {
		console.warn(`Could not load the ${provider.name} model list: ${error.message}`);
	}
});
