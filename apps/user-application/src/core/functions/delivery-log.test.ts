import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({
	createServerFn: () => {
		const wrap = {
			handler: (fn: (ctx: any) => unknown) => fn,
			inputValidator: (validator: (data: unknown) => unknown) => ({
				handler: (fn: (ctx: any) => unknown) => (ctx: any) =>
					fn({ ...ctx, data: validator(ctx.data) }),
			}),
		};
		return {
			...wrap,
			middleware: () => wrap,
		};
	},
}));

vi.mock("@/core/middleware/auth", () => ({
	protectedFunctionMiddleware: {},
}));

const getHouseholdForUser = vi.fn();
vi.mock("@repo/data-ops/queries/household", () => ({
	getHouseholdForUser,
}));

const getDeliveryLogFiltered = vi.fn();
const getDeliveryLogFilteredForHousehold = vi.fn();
vi.mock("@repo/data-ops/queries/delivery", () => ({
	getDeliveryLogFiltered,
	getDeliveryLogFilteredForHousehold,
}));

const ownHousehold = { id: 10, name: "Dom", timezone: "Europe/Warsaw" };
const otherHousehold = { id: 20, name: "Other home", timezone: "Europe/Warsaw" };
const ownSource = { id: 21, householdId: ownHousehold.id, name: "Own source" };
const otherSource = { id: 22, householdId: otherHousehold.id, name: "Other source" };
const ownLog = { id: 1, sourceId: ownSource.id, sourceName: ownSource.name };
const otherLog = { id: 2, sourceId: otherSource.id, sourceName: otherSource.name };

describe("delivery log server functions", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		getHouseholdForUser.mockResolvedValue(ownHousehold);
		getDeliveryLogFilteredForHousehold.mockResolvedValue([ownLog]);
	});

	it("lists delivery logs for the current user's household instead of globally", async () => {
		const { getMyDeliveryLog } = await import("./delivery-log");

		const result = await (getMyDeliveryLog as any)({
			context: { userId: "user-1" },
			data: {},
		});

		expect(result).toHaveLength(1);
		expect(getHouseholdForUser).toHaveBeenCalledWith("user-1");
		expect(getDeliveryLogFilteredForHousehold).toHaveBeenCalledWith(10, {
			sourceId: undefined,
			status: undefined,
			limit: undefined,
		});
		expect(getDeliveryLogFiltered).not.toHaveBeenCalled();
	});

	it("does not read another household's source id through the global query path", async () => {
		const { getMyDeliveryLog } = await import("./delivery-log");
		getDeliveryLogFilteredForHousehold.mockResolvedValueOnce([]);

		const result = await (getMyDeliveryLog as any)({
			context: { userId: "user-1" },
			data: { sourceId: otherLog.sourceId },
		});

		expect(result).toEqual([]);
		expect(getDeliveryLogFilteredForHousehold).toHaveBeenCalledWith(ownHousehold.id, {
			sourceId: otherSource.id,
			status: undefined,
			limit: undefined,
		});
		expect(getDeliveryLogFiltered).not.toHaveBeenCalled();
	});
});
