import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@repo/data-ops/queries/notification-sources", () => ({
	createNotificationSource: vi.fn().mockResolvedValue({
		id: 1,
		householdId: 10,
		name: "Wywoz - Kwiatowa",
		type: "waste_collection",
		config: { address: "ul. Kwiatowa 5", schedule: [{ type: "szklo", dates: ["2026-04-15"] }] },
		alertBeforeHours: 18,
		topicId: null,
		enabled: true,
		createdAt: new Date(),
		updatedAt: new Date(),
	}),
	getNotificationSourceById: vi.fn(),
	updateNotificationSource: vi.fn(),
	deleteNotificationSource: vi.fn(),
}));

vi.mock("@repo/data-ops/queries/household", () => ({
	getHousehold: vi.fn(),
}));

vi.mock("@/domain/source-lifecycle", () => ({
	createSourceWithTopic: vi.fn(),
}));

vi.mock("@/domain/lead-notify", () => ({
	handleLeadNotify: vi.fn(),
}));

vi.mock("@/domain/lead-topic", () => ({
	LEAD_TOPIC_KV_KEY: "lead-topic-id",
	getOrCreateLeadTopicId: vi.fn(),
}));

import { app } from "./app";
import {
	createNotificationSource,
	deleteNotificationSource,
	getNotificationSourceById,
	updateNotificationSource,
} from "@repo/data-ops/queries/notification-sources";
import { handleLeadNotify } from "@/domain/lead-notify";

const env = {
	INTERNAL_WORKER_AUTH_SECRET: "internal-secret",
	CLOUDFLARE_ENV: "prod",
	CLOUDFLARE_ENV_PROD_ADDRESS: "https://powiadomienia.info",
	CLOUDFLARE_ENV_STAGE_ADDRESS: "https://stage.powiadomienia.info",
};

const sourceBody = {
	householdId: 10,
	name: "Wywoz - Kwiatowa",
	type: "waste_collection",
	config: { address: "ul. Kwiatowa 5", schedule: [{ type: "szklo", dates: ["2026-04-15"] }] },
	alertBeforeHours: 18,
};

describe("data-service app internal auth", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("keeps health reachable without internal credentials", async () => {
		const res = await app.request("/worker/health", undefined, env);

		expect(res.status).toBe(200);
	});

	it.each([
		["POST", "/worker/sources", JSON.stringify(sourceBody)],
		["PUT", "/worker/sources/1", JSON.stringify({ name: "Updated" })],
		["DELETE", "/worker/sources/1", undefined],
		["POST", "/worker/sources/1/reschedule", undefined],
		["POST", "/worker/sources/1/trigger", undefined],
		[
			"POST",
			"/worker/leads/notify",
			JSON.stringify({ email: "lead@example.com", createdAt: new Date().toISOString() }),
		],
	])("rejects %s %s without internal credentials before side effects", async (method, path, body) => {
		const res = await app.request(
			path,
			{
				method,
				headers: {
					"Content-Type": "application/json",
					Origin: "https://powiadomienia.info",
				},
				body,
			},
			env,
		);

		expect(res.status).toBe(401);
		expect(createNotificationSource).not.toHaveBeenCalled();
		expect(getNotificationSourceById).not.toHaveBeenCalled();
		expect(updateNotificationSource).not.toHaveBeenCalled();
		expect(deleteNotificationSource).not.toHaveBeenCalled();
		expect(handleLeadNotify).not.toHaveBeenCalled();
	});

	it("preserves privileged route behavior with a valid internal credential", async () => {
		const res = await app.request(
			"/worker/sources",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-Internal-Worker-Auth": "internal-secret",
				},
				body: JSON.stringify(sourceBody),
			},
			env,
		);

		expect(res.status).toBe(201);
		expect(createNotificationSource).toHaveBeenCalledOnce();
	});
});
