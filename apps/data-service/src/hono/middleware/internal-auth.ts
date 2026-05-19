import type { MiddlewareHandler } from "hono";

const INTERNAL_AUTH_HEADER = "X-Internal-Worker-Auth";

interface InternalAuthEnv {
	INTERNAL_WORKER_AUTH_SECRET?: string;
}

function timingSafeEqual(a: string, b: string) {
	const left = new TextEncoder().encode(a);
	const right = new TextEncoder().encode(b);
	const length = Math.max(left.length, right.length);
	let diff = left.length ^ right.length;

	for (let i = 0; i < length; i++) {
		diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
	}

	return diff === 0;
}

export function internalAuth(): MiddlewareHandler<{ Bindings: InternalAuthEnv }> {
	return async (c, next) => {
		if (c.req.path === "/worker/health") {
			await next();
			return;
		}

		const expected = c.env?.INTERNAL_WORKER_AUTH_SECRET;
		if (!expected) {
			return c.json({ error: "Internal auth is not configured", status: 500 }, 500);
		}

		const provided = c.req.header(INTERNAL_AUTH_HEADER);
		if (!provided || !timingSafeEqual(provided, expected)) {
			return c.json({ error: "Unauthorized", status: 401 }, 401);
		}

		await next();
	};
}
