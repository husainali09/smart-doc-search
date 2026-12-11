// Picks the answer provider from AI_PROVIDER in .env (default: claude) and
// lists the models that provider offers, so users can choose one.
import * as claude from './claude.js';
import * as google from './google.js';

const providers = { claude, google };

// The model list changes rarely, so it is fetched at most every 10 minutes
const MODEL_LIST_TTL_MS = 10 * 60 * 1000;

export function createProvider() {
	const choice = (process.env.AI_PROVIDER || 'claude').trim().toLowerCase();

	if (!Object.hasOwn(providers, choice)) {
		throw new Error(
			`AI_PROVIDER must be one of: ${Object.keys(providers).join(', ')} (got "${choice}")`
		);
	}

	const provider = providers[choice];
	// The Google key is always required because embeddings use Gemini
	for (const key of new Set([provider.apiKeyName, google.apiKeyName])) {
		if (!process.env[key]) throw new Error(`${key} is missing from server/.env`);
	}

	// AI_MODEL in .env overrides the provider's built-in default
	const defaultModel = process.env.AI_MODEL?.trim() || provider.defaultModel;
	let cache = null;

	async function listModels() {
		if (cache && cache.expiresAt > Date.now()) return cache.models;
		const models = await provider.listModels();
		cache = { models, expiresAt: Date.now() + MODEL_LIST_TTL_MS };
		return models;
	}

	async function resolveModel(modelId) {
		const id = modelId || defaultModel;
		let models;
		try {
			models = await listModels();
		} catch (error) {
			// If the list cannot be fetched, the default model still works
			if (id === defaultModel) return { id, name: id };
			throw error;
		}
		const model = models.find((m) => m.id === id);
		if (!model) {
			const error = new Error(`"${id}" is not a ${provider.name} model this server offers`);
			error.httpStatus = 400;
			throw error;
		}
		return model;
	}

	return {
		name: provider.name,
		defaultModel,
		listModels,
		// Turns a model id from the client (or none, for the default) into a model
		// this provider offers; throws a 400 error for anything else
		resolveModel,
		generateAnswer({ context, question, model }) {
			return provider.generateAnswer({ context, question, model });
		},
	};
}
