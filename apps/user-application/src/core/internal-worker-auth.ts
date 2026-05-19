import { env } from "cloudflare:workers";

export const INTERNAL_WORKER_AUTH_HEADER = "X-Internal-Worker-Auth";

interface InternalWorkerAuthEnv {
	INTERNAL_WORKER_AUTH_SECRET?: string;
}

export function withInternalWorkerAuth(init: RequestInit = {}): RequestInit {
	const secret = (env as typeof env & InternalWorkerAuthEnv).INTERNAL_WORKER_AUTH_SECRET;
	if (!secret) {
		throw new Error("INTERNAL_WORKER_AUTH_SECRET is not configured");
	}

	const headers = new Headers(init.headers);
	headers.set(INTERNAL_WORKER_AUTH_HEADER, secret);

	return { ...init, headers };
}
