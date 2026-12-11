// Embeddings always use Gemini, whichever provider writes the answers.
// Claude has no embedding model, and a document's chunks and the questions
// asked about it must be embedded by the same model to be comparable.
import { embed, embedMany } from 'ai';
import { google } from '@ai-sdk/google';

const model = google.embeddingModel('gemini-embedding-001');
// Must match vector(768) in schema.sql
const providerOptions = { google: { outputDimensionality: 768 } };

export async function embedChunks(chunks) {
	const { embeddings } = await embedMany({ model, values: chunks, providerOptions });
	return embeddings;
}

export async function embedQuestion(question) {
	const { embedding } = await embed({ model, value: question, providerOptions });
	return embedding;
}
