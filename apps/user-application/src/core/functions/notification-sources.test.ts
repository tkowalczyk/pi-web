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

vi.mock("@/core/internal-worker-auth", () => ({
	withInternalWorkerAuth: (init: RequestInit) => init,
}));

const getHousehold = vi.fn();
const getHouseholdForUser = vi.fn();
vi.mock("@repo/data-ops/queries/household", () => ({
	getHousehold,
	getHouseholdForUser,
}));

const requireAdmin = vi.fn();
vi.mock("@repo/data-ops/auth/facade", () => ({
	requireAdmin,
}));

const getNotificationSources = vi.fn();
const getNotificationSourceById = vi.fn();
const getNotificationSourceForHousehold = vi.fn();
const updateNotificationSource = vi.fn();
const updateNotificationSourceForHousehold = vi.fn();
const deleteNotificationSource = vi.fn();
const deleteNotificationSourceForHousehold = vi.fn();
const createNotificationSource = vi.fn();
vi.mock("@repo/data-ops/queries/notification-sources", () => ({
	getNotificationSources,
	getNotificationSourceById,
	getNotificationSourceForHousehold,
	updateNotificationSource,
	updateNotificationSourceForHousehold,
	deleteNotificationSource,
	deleteNotificationSourceForHousehold,
	createNotificationSource,
}));

vi.mock("@repo/data-ops/queries/delivery", () => ({
	getLatestDeliveryBySourceIds: vi.fn().mockResolvedValue(new Map()),
}));

const household = { id: 10, name: "Dom", timezone: "Europe/Warsaw" };
const source = {
	id: 21,
	householdId: 10,
	name: "Wywóz",
	type: "waste_collection",
	config: { address: "Kwiatowa", schedule: [{ type: "szkło", dates: ["2030-01-01"] }] },
	alertBeforeHours: 6,
	topicId: null,
	enabled: true,
	createdAt: new Date(),
	updatedAt: new Date(),
};

describe("notification source server functions", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		getHouseholdForUser.mockResolvedValue(household);
		getNotificationSources.mockResolvedValue([source]);
		getNotificationSourceForHousehold.mockResolvedValue(source);
		updateNotificationSourceForHousehold.mockResolvedValue({ ...source, name: "Updated" });
		requireAdmin.mockResolvedValue({ role: "admin" });
	});

	it("lists sources for the current user's household instead of the first global household", async () => {
		const { getMyNotificationSources } = await import("./notification-sources");

		const result = await (getMyNotificationSources as any)({
			context: { userId: "user-1" },
		});

		expect(result).toHaveLength(1);
		expect(getHouseholdForUser).toHaveBeenCalledWith("user-1");
		expect(getHousehold).not.toHaveBeenCalled();
		expect(getNotificationSources).toHaveBeenCalledWith(10);
	});

	it("does not read a raw source id outside the current user's household", async () => {
		const { getNotificationSource } = await import("./notification-sources");
		getNotificationSourceForHousehold.mockResolvedValueOnce(undefined);

		await expect(
			(getNotificationSource as any)({
				context: { userId: "user-1" },
				data: { id: 999 },
			}),
		).resolves.toBeUndefined();

		expect(getNotificationSourceForHousehold).toHaveBeenCalledWith(999, 10);
		expect(getNotificationSourceById).not.toHaveBeenCalled();
	});

	it("blocks member updates before DB mutation or data-service reschedule", async () => {
		const { updateMyNotificationSource } = await import("./notification-sources");
		const fetch = vi.fn();
		requireAdmin.mockRejectedValueOnce(new Error("Admin access required"));

		await expect(
			(updateMyNotificationSource as any)({
				context: { userId: "member-1", dataService: { fetch } },
				data: { id: 21, data: { name: "Nope" } },
			}),
		).rejects.toThrow("Admin access required");

		expect(updateNotificationSourceForHousehold).not.toHaveBeenCalled();
		expect(updateNotificationSource).not.toHaveBeenCalled();
		expect(fetch).not.toHaveBeenCalled();
	});

	it("blocks member creates before DB insertion or data-service creation", async () => {
		const { createMyNotificationSource } = await import("./notification-sources");
		const fetch = vi.fn();
		requireAdmin.mockRejectedValueOnce(new Error("Admin access required"));

		await expect(
			(createMyNotificationSource as any)({
				context: { userId: "member-1", dataService: { fetch } },
				data: {
					name: "Member source",
					type: "waste_collection",
					config: {
						address: "Kwiatowa",
						schedule: [{ type: "szkło", dates: ["2030-01-01"] }],
					},
				},
			}),
		).rejects.toThrow("Admin access required");

		expect(createNotificationSource).not.toHaveBeenCalled();
		expect(fetch).not.toHaveBeenCalled();
	});

	it("blocks member delete and trigger before calling data-service", async () => {
		const { deleteMyNotificationSource, triggerNotificationSource } = await import(
			"./notification-sources"
		);
		const fetch = vi.fn();
		requireAdmin.mockRejectedValue(new Error("Admin access required"));

		await expect(
			(deleteMyNotificationSource as any)({
				context: { userId: "member-1", dataService: { fetch } },
				data: { id: 21 },
			}),
		).rejects.toThrow("Admin access required");
		await expect(
			(triggerNotificationSource as any)({
				context: { userId: "member-1", dataService: { fetch } },
				data: { id: 21 },
			}),
		).rejects.toThrow("Admin access required");

		expect(deleteNotificationSourceForHousehold).not.toHaveBeenCalled();
		expect(deleteNotificationSource).not.toHaveBeenCalled();
		expect(fetch).not.toHaveBeenCalled();
	});

	it("lets admins update their own source and reschedule the same scoped id", async () => {
		const { updateMyNotificationSource } = await import("./notification-sources");
		const fetch = vi.fn().mockResolvedValue(new Response("{}"));

		const result = await (updateMyNotificationSource as any)({
			context: { userId: "admin-1", dataService: { fetch } },
			data: { id: 21, data: { name: "Updated" } },
		});

		expect(result.name).toBe("Updated");
		expect(requireAdmin).toHaveBeenCalledWith("admin-1", 10);
		expect(updateNotificationSourceForHousehold).toHaveBeenCalledWith(21, 10, {
			name: "Updated",
		});
		expect(fetch).toHaveBeenCalledWith(expect.objectContaining({ method: "POST" }));
	});

	it("lets admins create sources for their own household through data-service", async () => {
		const { createMyNotificationSource } = await import("./notification-sources");
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(new Response(JSON.stringify(source)))
			.mockResolvedValueOnce(new Response("{}"));

		const result = await (createMyNotificationSource as any)({
			context: { userId: "admin-1", dataService: { fetch } },
			data: {
				name: "Wywóz",
				type: "waste_collection",
				config: {
					address: "Kwiatowa",
					schedule: [{ type: "szkło", dates: ["2030-01-01"] }],
				},
			},
		});

		const createRequest = fetch.mock.calls[0]?.[0] as Request;
		const createBody = (await createRequest.json()) as { householdId: number };

		expect(result.id).toBe(21);
		expect(requireAdmin).toHaveBeenCalledWith("admin-1", 10);
		expect(createBody.householdId).toBe(10);
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it("lets admins delete and trigger only after the source is scoped to their household", async () => {
		const { deleteMyNotificationSource, triggerNotificationSource } = await import(
			"./notification-sources"
		);
		const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true })));

		await expect(
			(deleteMyNotificationSource as any)({
				context: { userId: "admin-1", dataService: { fetch } },
				data: { id: 21 },
			}),
		).resolves.toEqual({ success: true });
		await expect(
			(triggerNotificationSource as any)({
				context: { userId: "admin-1", dataService: { fetch } },
				data: { id: 21 },
			}),
		).resolves.toEqual({ success: true });

		expect(getNotificationSourceForHousehold).toHaveBeenCalledWith(21, 10);
		expect(fetch).toHaveBeenCalledTimes(2);
	});
});
