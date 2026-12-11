// Admin-only actions. The password is read from ADMIN_PASSWORD in server/.env
// and never sent to the browser; without it, the admin routes are turned off.
import { createHash, timingSafeEqual } from 'node:crypto';

// Wrong passwords allowed per client before it has to wait
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const failedAttempts = new Map(); // ip -> { count, resetAt }

function passwordMatches(given) {
	// Hash both sides so the comparison takes the same time whatever the length
	const digest = (value) => createHash('sha256').update(String(value)).digest();
	return timingSafeEqual(digest(given), digest(process.env.ADMIN_PASSWORD));
}

function lockedOut(ip) {
	const entry = failedAttempts.get(ip);
	if (!entry) return false;
	if (entry.resetAt < Date.now()) {
		failedAttempts.delete(ip);
		return false;
	}
	return entry.count >= MAX_FAILED_ATTEMPTS;
}

function recordFailure(ip) {
	const entry = failedAttempts.get(ip);
	if (entry && entry.resetAt >= Date.now()) {
		entry.count += 1;
	} else {
		failedAttempts.set(ip, { count: 1, resetAt: Date.now() + LOCKOUT_MS });
	}
}

export function registerAdminRoutes(app, pool, { documentsTable, chunksTable }) {
	// Deletes every document and passage, to free space in the database
	app.post('/admin/clear', async (req, res) => {
		if (!process.env.ADMIN_PASSWORD) {
			return res.status(503).json({ error: 'Admin actions are turned off: ADMIN_PASSWORD is not set on the server' });
		}
		const ip = req.ip;
		if (lockedOut(ip)) {
			return res.status(429).json({ error: 'Too many wrong passwords. Try again in 15 minutes.' });
		}
		const password = req.body?.password;
		if (typeof password !== 'string' || !passwordMatches(password)) {
			recordFailure(ip);
			return res.status(401).json({ error: 'Wrong admin password' });
		}
		failedAttempts.delete(ip);

		const client = await pool.connect();
		try {
			await client.query('BEGIN');
			const counts = await client.query(
				`SELECT (SELECT count(*) FROM ${documentsTable})::int AS documents,
				        (SELECT count(*) FROM ${chunksTable})::int AS chunks`
			);
			// TRUNCATE frees the disk space at once (DELETE would leave it until a vacuum)
			// and RESTART IDENTITY starts the ids from 1 again
			await client.query(`TRUNCATE ${chunksTable}, ${documentsTable} RESTART IDENTITY`);
			await client.query('COMMIT');
			const { documents, chunks } = counts.rows[0];
			console.log(`Admin cleared ${documents} documents and ${chunks} chunks`);
			res.json({ deletedDocuments: documents, deletedChunks: chunks });
		} catch (error) {
			await client.query('ROLLBACK');
			console.error(error);
			res.status(500).json({ error: error.message });
		} finally {
			client.release();
		}
	});
}
