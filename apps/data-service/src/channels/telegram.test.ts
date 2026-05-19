import { describe, it, expect, vi, beforeEach } from "vitest";
import { TelegramChannel } from "./telegram";
import type { NotificationPayload } from "@repo/data-ops/channels/port";

const payload: NotificationPayload = {
	recipient: "-1001234567890",
	subject: "Test",
	body: "<b>Hello</b>",
	sourceId: 1,
	channelId: 1,
	metadata: { message_thread_id: 42 },
};

function mockFetch(response: object, status = 200): typeof fetch {
	return vi.fn().mockResolvedValue(
		new Response(JSON.stringify(response), {
			status,
			headers: { "Content-Type": "application/json" },
		}),
	);
}

function noopLogger() {
	return {
		logDelivery: vi.fn(),
		logFailure: vi.fn(),
	};
}

function firstFetchCall(fetchFn: ReturnType<typeof vi.fn>): [string | URL | Request, RequestInit] {
	const call = fetchFn.mock.calls[0];
	if (!call) {
		throw new Error("Expected fetch to be called");
	}
	const [url, options] = call;
	if (!options) {
		throw new Error("Expected fetch options");
	}
	return [url, options];
}

function stringBody(options: RequestInit): string {
	if (typeof options.body !== "string") {
		throw new Error("Expected string request body");
	}
	return options.body;
}

function createChannel(
	overrides: { fetchFn?: typeof fetch; logger?: ReturnType<typeof noopLogger> } = {},
) {
	return new TelegramChannel({
		botToken: "fake-bot-token",
		fetchFn: overrides.fetchFn ?? mockFetch({ ok: true, result: { message_id: 999 } }),
		logger: overrides.logger ?? noopLogger(),
	});
}

describe("TelegramChannel", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	it("implements NotificationChannel with name 'telegram'", () => {
		const channel = createChannel();
		expect(channel.name).toBe("telegram");
	});

	it("sends message via Telegram Bot API and returns success", async () => {
		const fetchFn = mockFetch({ ok: true, result: { message_id: 999 } });
		const channel = createChannel({ fetchFn });

		const result = await channel.send(payload);

		expect(result.success).toBe(true);
		expect(result.messageId).toBe("999");
		expect(result.timestamp).toBeInstanceOf(Date);

		expect(fetchFn).toHaveBeenCalledOnce();
		const [url, options] = firstFetchCall(fetchFn as ReturnType<typeof vi.fn>);
		expect(url).toBe("https://api.telegram.org/botfake-bot-token/sendMessage");
		const body = JSON.parse(stringBody(options));
		expect(body.chat_id).toBe("-1001234567890");
		expect(body.text).toBe("<b>Hello</b>");
		expect(body.parse_mode).toBe("HTML");
		expect(body.message_thread_id).toBe(42);
	});

	it("retries on HTTP 429 and succeeds on next attempt", async () => {
		const fetchFn = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response(JSON.stringify({ ok: false }), { status: 429 }))
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ ok: true, result: { message_id: 123 } }), { status: 200 }),
			);
		const logger = noopLogger();
		const channel = createChannel({ fetchFn, logger });

		const promise = channel.send(payload);
		await vi.advanceTimersByTimeAsync(1000);
		const result = await promise;

		expect(result.success).toBe(true);
		expect(result.messageId).toBe("123");
		expect(fetchFn).toHaveBeenCalledTimes(2);
		expect(logger.logDelivery).toHaveBeenCalledWith(
			expect.objectContaining({ status: "success", retryCount: 1 }),
		);
	});

	it("retries on HTTP 5xx and succeeds on next attempt", async () => {
		const fetchFn = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response("Server Error", { status: 500 }))
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ ok: true, result: { message_id: 456 } }), { status: 200 }),
			);
		const channel = createChannel({ fetchFn });

		const promise = channel.send(payload);
		await vi.advanceTimersByTimeAsync(1000);
		const result = await promise;

		expect(result.success).toBe(true);
		expect(fetchFn).toHaveBeenCalledTimes(2);
	});

	it("returns failure and logs dead letter after 3 retries exhausted", async () => {
		const fetchFn = vi
			.fn<typeof fetch>()
			.mockResolvedValue(new Response(JSON.stringify({ ok: false }), { status: 429 }));
		const logger = noopLogger();
		const channel = createChannel({ fetchFn, logger });

		const promise = channel.send(payload);
		await vi.advanceTimersByTimeAsync(1000); // retry 1
		await vi.advanceTimersByTimeAsync(4000); // retry 2
		await vi.advanceTimersByTimeAsync(16000); // retry 3
		const result = await promise;

		expect(result.success).toBe(false);
		expect(result.error).toContain("429");
		expect(fetchFn).toHaveBeenCalledTimes(4); // 1 initial + 3 retries
		expect(logger.logDelivery).toHaveBeenCalledWith(
			expect.objectContaining({ status: "failure", retryCount: 3 }),
		);
		expect(logger.logFailure).toHaveBeenCalledWith(
			expect.objectContaining({
				sourceId: 1,
				channel: "telegram",
				retryCount: 3,
				payload,
			}),
		);
	});

	it("logs successful delivery to delivery log", async () => {
		const logger = noopLogger();
		const channel = createChannel({ logger });

		await channel.send(payload);

		expect(logger.logDelivery).toHaveBeenCalledOnce();
		expect(logger.logDelivery).toHaveBeenCalledWith({
			sourceId: 1,
			channel: "telegram",
			status: "success",
			retryCount: 0,
		});
		expect(logger.logFailure).not.toHaveBeenCalled();
	});

	it("waits for successful delivery logging before resolving", async () => {
		let resolveLog: (() => void) | undefined;
		let resolved = false;
		const logger = {
			logDelivery: vi.fn(
				() =>
					new Promise<void>((resolve) => {
						resolveLog = resolve;
					}),
			),
			logFailure: vi.fn(),
		};
		const channel = createChannel({ logger });

		const promise = channel.send(payload).then((result) => {
			resolved = true;
			return result;
		});
		await vi.waitFor(() => expect(logger.logDelivery).toHaveBeenCalledOnce());

		expect(resolved).toBe(false);

		resolveLog?.();
		const result = await promise;

		expect(result.success).toBe(true);
		expect(resolved).toBe(true);
	});
});

describe("TelegramChannel.createForumTopic", () => {
	it("calls Telegram Bot API createForumTopic and returns message_thread_id", async () => {
		const fetchFn = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ ok: true, result: { message_thread_id: 777 } }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			}),
		);
		const channel = new TelegramChannel({ botToken: "fake-bot-token", fetchFn });

		const threadId = await channel.createForumTopic("-1001234567890", "Wywóz śmieci", "🗑");

		expect(threadId).toBe(777);
		expect(fetchFn).toHaveBeenCalledOnce();
		const [url, options] = firstFetchCall(fetchFn);
		expect(url).toBe("https://api.telegram.org/botfake-bot-token/createForumTopic");
		const body = JSON.parse(stringBody(options));
		expect(body.chat_id).toBe("-1001234567890");
		expect(body.name).toBe("Wywóz śmieci");
		expect(body.icon_custom_emoji_id).toBe("🗑");
	});

	it("throws when Telegram API returns error", async () => {
		const fetchFn = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ ok: false, description: "Bad Request: not enough rights" }), {
				status: 400,
				headers: { "Content-Type": "application/json" },
			}),
		);
		const channel = new TelegramChannel({ botToken: "fake-bot-token", fetchFn });

		await expect(channel.createForumTopic("-100123", "Test", "🗑")).rejects.toThrow(
			"createForumTopic failed",
		);
	});
});
