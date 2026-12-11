// Answers questions with Google Gemini.
import { APICallError, RetryError, generateText } from 'ai';
import { google } from '@ai-sdk/google';

export const name = 'google';
export const defaultModel = 'gemini-3.5-flash-lite';
export const apiKeyName = 'GOOGLE_GENERATIVE_AI_API_KEY';

const MODELS_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

// The Gemini API lists every model, including ones that cannot write a text
// answer (speech, image, music, embedding, live audio, agents). Keep only
// Gemini and Gemma models that generate text.
const NOT_TEXT_ANSWER =
	/tts|image|embedding|live|audio|transcribe|robotics|computer-use|customtools|nano-banana|omni|decision/;

function isTextAnswerModel(model) {
	const id = model.name.replace(/^models\//, '');
	return (
		model.supportedGenerationMethods?.includes('generateContent') &&
		/^(gemini|gemma)-/.test(id) &&
		!NOT_TEXT_ANSWER.test(id)
	);
}

export async function listModels() {
	const found = [];
	let pageToken = '';
	do {
		const url = `${MODELS_URL}?pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
		const response = await fetch(url, {
			headers: { 'x-goog-api-key': process.env[apiKeyName] },
		});
		if (!response.ok) {
			throw new Error(`Gemini API returned ${response.status} when listing models`);
		}
		const body = await response.json();
		found.push(...(body.models ?? []));
		pageToken = body.nextPageToken ?? '';
	} while (pageToken);

	return found.filter(isTextAnswerModel).map((model) => ({
		id: model.name.replace(/^models\//, ''),
		name: model.displayName || model.name,
	}));
}

export async function generateAnswer({ context, question, model }) {
	try {
		const { text } = await generateText({
			model: google(model.id),
			prompt: `
                Answer the question using ONLY the following PDF content.

                If the answer is not available in the content,
                say that you could not find the answer.

                PDF CONTENT:
                ${context}

                USER QUESTION:
                ${question}
            `,
		});
		return text;
	} catch (caught) {
		// After its automatic retries, the AI SDK wraps the last API error
		const error = RetryError.isInstance(caught) ? caught.lastError : caught;
		// Listed models are not all usable with every key: some are retired for
		// new users (404) and some have no free-tier quota (429).
		if (APICallError.isInstance(error) && [404, 429].includes(error.statusCode)) {
			const reason =
				error.statusCode === 404
					? 'is not available to this API key'
					: 'has no quota left on this API key, or is rate-limited';
			const friendly = new Error(
				`${model.name} ${reason}. Choose another model or try again later.`,
				{ cause: error }
			);
			friendly.httpStatus = error.statusCode === 429 ? 429 : 400;
			throw friendly;
		}
		throw caught;
	}
}
