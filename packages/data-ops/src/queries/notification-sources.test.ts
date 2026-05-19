import { beforeEach, describe, expect, it, vi } from "vitest";

const whereSpy = vi.fn();
const updateWhereSpy = vi.fn();
const deleteWhereSpy = vi.fn();
let selectRows: unknown[] = [];
let updateRows: unknown[] = [];

vi.mock("@/database/setup", () => ({
	getDb: () => ({
		select: () => ({
			from: () => ({
				where: whereSpy.mockImplementation(() => selectRows),
			}),
		}),
		update: () => ({
			set: () => ({
				where: updateWhereSpy.mockImplementation(() => ({
					returning: () => updateRows,
				})),
			}),
		}),
		delete: () => ({
			where: deleteWhereSpy,
		}),
	}),
}));

describe("notification source scoped queries", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		selectRows = [];
		updateRows = [];
	});

	it("reads a source only through a combined source and household scope", async () => {
		const { getNotificationSourceForHousehold } = await import("./notification-sources");
		const source = { id: 21, householdId: 10, name: "Own source" };
		selectRows = [source];

		const result = await getNotificationSourceForHousehold(21, 10);

		expect(result).toBe(source);
		expect(whereSpy).toHaveBeenCalledOnce();
		expect(getSqlQueryChunkCount(whereSpy.mock.calls[0]?.[0])).toBeGreaterThan(1);
	});

	it("updates and deletes sources through a combined source and household scope", async () => {
		const { updateNotificationSourceForHousehold, deleteNotificationSourceForHousehold } =
			await import("./notification-sources");
		const updated = { id: 21, householdId: 10, name: "Updated" };
		updateRows = [updated];

		await expect(updateNotificationSourceForHousehold(21, 10, { name: "Updated" })).resolves.toBe(
			updated,
		);
		await deleteNotificationSourceForHousehold(21, 10);

		expect(updateWhereSpy).toHaveBeenCalledOnce();
		expect(deleteWhereSpy).toHaveBeenCalledOnce();
		expect(getSqlQueryChunkCount(updateWhereSpy.mock.calls[0]?.[0])).toBeGreaterThan(1);
		expect(getSqlQueryChunkCount(deleteWhereSpy.mock.calls[0]?.[0])).toBeGreaterThan(1);
	});
});

function getSqlQueryChunkCount(value: unknown) {
	return Array.isArray((value as { queryChunks?: unknown[] } | undefined)?.queryChunks)
		? (value as { queryChunks: unknown[] }).queryChunks.length
		: 0;
}
