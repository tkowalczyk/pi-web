import type { DeliveryLogger } from "./telegram";
import { insertDeliveryLog, insertDeliveryFailure } from "@repo/data-ops/queries/delivery";

export class DbDeliveryLogger implements DeliveryLogger {
	async logDelivery(entry: {
		sourceId: number;
		channel: string;
		status: string;
		error?: string;
		retryCount: number;
	}): Promise<void> {
		await insertDeliveryLog(entry).catch(() => {
			// Delivery logging must not break the send path.
		});
	}

	async logFailure(entry: {
		sourceId: number;
		channel: string;
		error: string;
		retryCount: number;
		payload: Record<string, unknown>;
	}): Promise<void> {
		await insertDeliveryFailure(entry).catch(() => {
			// Failure logging must not break the send path.
		});
	}
}
