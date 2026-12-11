// Answers questions with Google Gemini.
import { APICallError, RetryError, generateText } from 'ai';
import { google } from '@ai-sdk/google';

export const name = 'google';
export const apiKeyName = 'GOOGLE_GENERATIVE_AI_API_KEY';

const MODELS_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

// The models users can choose from, best first. All five are on the Gemini
// API free tier (Dec 2026). The Gemini API lists about 70 models, most of them
// paid-only, retired, or not for text answers, so only these are offered.
// A model is shown only while the API still lists it.
const OFFERED_MODELS = [
	'gemini-4-hydrogen', // newest generation on the free tier
	'gemini-3.8-flash', // most capable Flash model
	'gemini-3.6-flash', // previous Flash
	'gemini-3.5-flash-lite', // fast, high-volume
	'gemini-3.1-flash-lite', // fastest and lightest
];

export const defaultModel = OFFERED_MODELS[0];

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

	const listed = new Map(
		found.map((model) => [model.name.replace(/^models\//, ''), model.displayName])
	);
	return OFFERED_MODELS.filter((id) => listed.has(id)).map((id) => ({
		id,
		name: listed.get(id) || id,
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
		// Turn the common model errors into a short message: retired for this key
		// (404), out of free-tier quota (429), or overloaded at Google (503)
		const reasons = {
			404: { text: 'is not available to this API key', status: 400 },
			429: { text: 'has no quota left on this API key, or is rate-limited', status: 429 },
			503: { text: 'is busy at Google right now', status: 503 },
		};
		const reason = APICallError.isInstance(error) ? reasons[error.statusCode] : undefined;
		if (reason) {
			const friendly = new Error(
				`${model.name} ${reason.text}. Choose another model or try again later.`,
				{ cause: error }
			);
			friendly.httpStatus = reason.status;
			throw friendly;
		}
		throw caught;
	}
}
