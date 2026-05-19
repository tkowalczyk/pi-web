import { beforeEach, describe, expect, it, vi } from "vitest";

type Condition = { column: string; value: unknown } | { conditions: Condition[] };

const rows = [
	{ id: 1, householdId: 10, userId: "admin-1", roleId: 1 },
	{ id: 2, householdId: 20, userId: "member-2", roleId: 2 },
];

function isColumnCondition(condition: Condition): condition is { column: string; value: unknown } {
	return "column" in condition;
}

const whereSpy = vi.fn(async (condition: Condition) => {
	const conditions = "conditions" in condition ? condition.conditions : [condition];
	const columnConditions = conditions.filter(isColumnCondition);
	const memberId = columnConditions.find((c) => c.column === "id")?.value;
	const householdId = columnConditions.find((c) => c.column === "householdId")?.value;
	const index = rows.findIndex((row) => row.id === memberId && row.householdId === householdId);
	if (index === -1) return [];
	return rows.splice(index, 1);
});

vi.mock("drizzle-orm", async (importOriginal) => {
	const actual = await importOriginal<typeof import("drizzle-orm")>();
	return {
		...actual,
		eq: (column: { name: string }, value: unknown) => ({ column: column.name, value }),
		and: (...conditions: Condition[]) => ({ conditions }),
	};
});

vi.mock("@/database/setup", () => ({
	getDb: () => ({
		delete: () => ({
			where: whereSpy,
		}),
	}),
}));

describe("household member queries", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		rows.splice(
			0,
			rows.length,
			{ id: 1, householdId: 10, userId: "admin-1", roleId: 1 },
			{
				id: 2,
				householdId: 20,
				userId: "member-2",
				roleId: 2,
			},
		);
	});

	it("removes a household member only when the member id belongs to the scoped household", async () => {
		/*
		 * Assumptions: deletion is authorized by household id before this query is called;
		 * the query accepts a raw member id plus the authorized household id; no listing,
		 * role changes, or concurrency behavior is tested in this data-ops slice.
		 */
		const { removeHouseholdMemberForHousehold } = await import("./household-members");

		await removeHouseholdMemberForHousehold(2, 10);

		expect(rows).toEqual([
			{ id: 1, householdId: 10, userId: "admin-1", roleId: 1 },
			{ id: 2, householdId: 20, userId: "member-2", roleId: 2 },
		]);
		expect(whereSpy).toHaveBeenCalledOnce();
	});
});
