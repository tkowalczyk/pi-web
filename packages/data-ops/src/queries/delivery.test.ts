import { beforeEach, describe, expect, it, vi } from "vitest";

const whereSpy = vi.fn();
let selectRows: unknown[] = [];

vi.mock("@/database/setup", () => ({
	getDb: () => ({
		select: () => ({
			from: () => ({
				innerJoin: () => ({
					where: whereSpy.mockImplementation(() => ({
						orderBy: () => ({
							limit: () => selectRows,
						}),
					})),
				}),
			}),
		}),
	}),
}));

describe("delivery log scoped queries", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		selectRows = [];
	});

	it("filters delivery logs through the current user's household scope", async () => {
		const { getDeliveryLogFilteredForHousehold } = await import("./delivery");
		const ownLog = { id: 1, sourceId: 21, sourceName: "Own source" };
		selectRows = [ownLog];

		const result = await getDeliveryLogFilteredForHousehold(10, {});

		expect(result).toEqual([ownLog]);
		expect(whereSpy).toHaveBeenCalledOnce();
		expect(getSqlQueryChunkCount(whereSpy.mock.calls[0]?.[0])).toBeGreaterThan(0);
	});

	it("combines household scope with an explicit source filter", async () => {
		const { getDeliveryLogFilteredForHousehold } = await import("./delivery");

		await getDeliveryLogFilteredForHousehold(10, { sourceId: 21 });

		expect(whereSpy).toHaveBeenCalledOnce();
		expect(getSqlQueryChunkCount(whereSpy.mock.calls[0]?.[0])).toBeGreaterThan(1);
	});
});

function getSqlQueryChunkCount(value: unknown) {
	return Array.isArray((value as { queryChunks?: unknown[] } | undefined)?.queryChunks)
		? (value as { queryChunks: unknown[] }).queryChunks.length
		: 0;
}
