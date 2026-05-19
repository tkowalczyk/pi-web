import { DbDeliveryLogger } from "./db-delivery-logger";
import { TelegramChannel } from "./telegram";

export function createLoggedTelegramChannel(
	botToken: string,
	fetchFn: typeof fetch,
): TelegramChannel {
	return new TelegramChannel({
		botToken,
		fetchFn,
		logger: new DbDeliveryLogger(),
	});
}
