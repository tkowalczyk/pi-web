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

vi.mock("cloudflare:workers", () => ({
	env: {},
}));

vi.mock("@/core/middleware/auth", () => ({
	protectedFunctionMiddleware: {},
}));

vi.mock("@/core/internal-worker-auth", () => ({
	withInternalWorkerAuth: (init: RequestInit) => init,
}));

vi.mock("@/core/turnstile", () => ({
	verifyTurnstileToken: vi.fn(),
}));

const getHouseholdForUser = vi.fn();
vi.mock("@repo/data-ops/queries/household", () => ({
	getHouseholdForUser,
}));

const requireAdmin = vi.fn();
vi.mock("@repo/data-ops/auth/facade", () => ({
	requireAdmin,
}));

const insertLead = vi.fn();
const listLeadsForAdmin = vi.fn();
const updateLeadStatusForAdmin = vi.fn();
const updateLeadNotesForAdmin = vi.fn();
const deleteLeadForAdmin = vi.fn();
vi.mock("@repo/data-ops/queries/leads", () => ({
	insertLead,
	listLeadsForAdmin,
	updateLeadStatusForAdmin,
	updateLeadNotesForAdmin,
	deleteLeadForAdmin,
}));

const household = { id: 10, name: "Dom", timezone: "Europe/Warsaw" };
const lead = {
	id: 7,
	email: "lead@example.com",
	status: "new",
	notes: null,
	consentGivenAt: new Date("2026-05-01T00:00:00Z"),
	createdAt: new Date("2026-05-01T00:00:00Z"),
	updatedAt: new Date("2026-05-01T00:00:00Z"),
};

describe("lead CRM server functions", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		getHouseholdForUser.mockResolvedValue(household);
		requireAdmin.mockResolvedValue({ role: "admin" });
		listLeadsForAdmin.mockResolvedValue([lead]);
		updateLeadStatusForAdmin.mockResolvedValue({ ...lead, status: "contacted" });
		updateLeadNotesForAdmin.mockResolvedValue({ ...lead, notes: "Called" });
	});

	it("rejects unauthenticated lead CRM calls before reading or mutating leads", async () => {
		const { getLeads, updateMyLeadStatus, updateMyLeadNotes, deleteMyLead } = await import(
			"./leads"
		);

		await expect((getLeads as any)({ context: {} })).rejects.toThrow("Unauthorized");
		await expect(
			(updateMyLeadStatus as any)({
				context: {},
				data: { id: 7, status: "contacted" },
			}),
		).rejects.toThrow("Unauthorized");
		await expect(
			(updateMyLeadNotes as any)({
				context: {},
				data: { id: 7, notes: "Nope" },
			}),
		).rejects.toThrow("Unauthorized");
		await expect(
			(deleteMyLead as any)({
				context: {},
				data: { id: 7 },
			}),
		).rejects.toThrow("Unauthorized");

		expect(listLeadsForAdmin).not.toHaveBeenCalled();
		expect(updateLeadStatusForAdmin).not.toHaveBeenCalled();
		expect(updateLeadNotesForAdmin).not.toHaveBeenCalled();
		expect(deleteLeadForAdmin).not.toHaveBeenCalled();
	});

	it("blocks authenticated non-admin users from listing or mutating leads", async () => {
		const { getLeads, updateMyLeadStatus, updateMyLeadNotes, deleteMyLead } = await import(
			"./leads"
		);
		requireAdmin.mockRejectedValue(new Error("Admin access required"));

		await expect(
			(getLeads as any)({
				context: { userId: "member-1" },
			}),
		).rejects.toThrow("Admin access required");
		await expect(
			(updateMyLeadStatus as any)({
				context: { userId: "member-1" },
				data: { id: 7, status: "contacted" },
			}),
		).rejects.toThrow("Admin access required");
		await expect(
			(updateMyLeadNotes as any)({
				context: { userId: "member-1" },
				data: { id: 7, notes: "Nope" },
			}),
		).rejects.toThrow("Admin access required");
		await expect(
			(deleteMyLead as any)({
				context: { userId: "member-1" },
				data: { id: 7 },
			}),
		).rejects.toThrow("Admin access required");

		expect(getHouseholdForUser).toHaveBeenCalledWith("member-1");
		expect(requireAdmin).toHaveBeenCalledWith("member-1", 10);
		expect(listLeadsForAdmin).not.toHaveBeenCalled();
		expect(updateLeadStatusForAdmin).not.toHaveBeenCalled();
		expect(updateLeadNotesForAdmin).not.toHaveBeenCalled();
		expect(deleteLeadForAdmin).not.toHaveBeenCalled();
	});

	it("lets authorized admins list, update notes/status, and delete leads", async () => {
		const { getLeads, updateMyLeadStatus, updateMyLeadNotes, deleteMyLead } = await import(
			"./leads"
		);

		await expect(
			(getLeads as any)({
				context: { userId: "admin-1" },
			}),
		).resolves.toHaveLength(1);
		await expect(
			(updateMyLeadStatus as any)({
				context: { userId: "admin-1" },
				data: { id: 7, status: "contacted" },
			}),
		).resolves.toMatchObject({ id: 7, status: "contacted" });
		await expect(
			(updateMyLeadNotes as any)({
				context: { userId: "admin-1" },
				data: { id: 7, notes: "Called" },
			}),
		).resolves.toMatchObject({ id: 7, notes: "Called" });
		await expect(
			(deleteMyLead as any)({
				context: { userId: "admin-1" },
				data: { id: 7 },
			}),
		).resolves.toEqual({ success: true });

		expect(requireAdmin).toHaveBeenCalledWith("admin-1", 10);
		expect(listLeadsForAdmin).toHaveBeenCalledOnce();
		expect(updateLeadStatusForAdmin).toHaveBeenCalledWith(7, "contacted");
		expect(updateLeadNotesForAdmin).toHaveBeenCalledWith(7, "Called");
		expect(deleteLeadForAdmin).toHaveBeenCalledWith(7);
	});
});
