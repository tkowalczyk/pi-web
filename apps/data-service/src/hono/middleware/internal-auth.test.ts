import { describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { internalAuth } from "./internal-auth";

function createTestApp() {
	const app = new Hono<{ Bindings: { INTERNAL_WORKER_AUTH_SECRET?: string } }>();
	const handler = vi.fn((c) => c.json({ ok: true }));

	app.use("*", internalAuth());
	app.get("/worker/health", (c) => c.json({ ok: true }));
	app.post("/worker/sources", handler);

	return { app, handler };
}

describe("internal-auth middleware", () => {
	it("allows health checks without internal credentials", async () => {
		const { app } = createTestApp();

		const res = await app.request("/worker/health");

		expect(res.status).toBe(200);
	});

	it("rejects privileged worker routes without internal credentials before side effects", async () => {
		const { app, handler } = createTestApp();

		const res = await app.request(
			"/worker/sources",
			{
				method: "POST",
				headers: { Origin: "https://powiadomienia.info" },
				body: "{}",
			},
			{ INTERNAL_WORKER_AUTH_SECRET: "secret-1" },
		);

		expect(res.status).toBe(401);
		expect(handler).not.toHaveBeenCalled();
	});
});
