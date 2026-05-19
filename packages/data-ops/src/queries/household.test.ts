import { beforeEach, describe, expect, it, vi } from "vitest";

const innerJoinSpy = vi.fn();
const whereSpy = vi.fn();
let selectRows: unknown[] = [];

vi.mock("@/database/setup", () => ({
	getDb: () => ({
		select: () => ({
			from: () => ({
				innerJoin: innerJoinSpy.mockImplementation(() => ({
					where: whereSpy.mockImplementation(() => selectRows),
				})),
			}),
		}),
	}),
}));

describe("household scoped queries", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		selectRows = [];
	});

	it("returns the current user's household through membership, not the first global household", async () => {
		const { getHouseholdForUser } = await import("./household");
		const household = { id: 42, name: "Member household", timezone: "Europe/Warsaw" };
		selectRows = [household];

		const result = await getHouseholdForUser("user-1");

		expect(result).toBe(household);
		expect(innerJoinSpy).toHaveBeenCalledOnce();
		expect(whereSpy).toHaveBeenCalledOnce();
	});
});
