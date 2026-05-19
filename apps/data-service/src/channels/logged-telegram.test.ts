import { describe, expect, it, vi } from "vitest";
import { insertDeliveryLog } from "@repo/data-ops/queries/delivery";
import { createLoggedTelegramChannel } from "./logged-telegram";

vi.mock("@repo/data-ops/queries/delivery", () => ({
	insertDeliveryLog: vi.fn().mockResolvedValue({ id: 1 }),
	insertDeliveryFailure: vi.fn().mockResolvedValue({ id: 1 }),
}));

describe("createLoggedTelegramChannel", () => {
	it("creates a Telegram channel that writes successful delivery logs", async () => {
		const fetchFn = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ result: { message_id: 123 } }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			}),
		);
		const channel = createLoggedTelegramChannel("fake-token", fetchFn);

		await channel.send({
			sourceId: 1,
			channelId: 1,
			recipient: "-100123",
			subject: "Pickup tomorrow",
			body: "Waste collection reminder",
		});

		expect(insertDeliveryLog).toHaveBeenCalledWith({
			sourceId: 1,
			channel: "telegram",
			status: "success",
			retryCount: 0,
		});
	});
});
