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

const getHousehold = vi.fn();
const getHouseholdForUser = vi.fn();
const getHouseholdRoles = vi.fn();
vi.mock("@repo/data-ops/queries/household", () => ({
	getHousehold,
	getHouseholdForUser,
	getHouseholdRoles,
}));

const getHouseholdMembersWithUsers = vi.fn();
const requireAdmin = vi.fn();
vi.mock("@repo/data-ops/auth/facade", () => ({
	getHouseholdMembersWithUsers,
	requireAdmin,
}));

const addHouseholdMember = vi.fn();
const removeHouseholdMember = vi.fn();
const removeHouseholdMemberForHousehold = vi.fn();
vi.mock("@repo/data-ops/queries/household-members", () => ({
	addHouseholdMember,
	removeHouseholdMember,
	removeHouseholdMemberForHousehold,
}));

const getUserByEmail = vi.fn();
vi.mock("@repo/data-ops/queries/user", () => ({
	getUserByEmail,
}));

const ownHousehold = { id: 10, name: "Dom", timezone: "Europe/Warsaw" };
const ownMembers = [
	{ memberId: 1, userId: "admin-1", householdId: 10, roleId: 1, role: "admin" },
	{ memberId: 2, userId: "member-1", householdId: 10, roleId: 2, role: "member" },
];

describe("household member server functions", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		getHouseholdForUser.mockResolvedValue(ownHousehold);
		getHouseholdMembersWithUsers.mockResolvedValue(ownMembers);
		requireAdmin.mockResolvedValue({ role: "admin" });
	});

	it("blocks an authenticated non-member before listing household members", async () => {
		/*
		 * Assumptions: the authenticated user id comes from protected middleware;
		 * no-household means no membership and should be treated as authorization
		 * failure for this route; role catalog and add-member behavior are out of scope.
		 */
		const { getMyHouseholdMembers } = await import("./household-members");
		getHouseholdForUser.mockResolvedValueOnce(undefined);

		await expect(
			(getMyHouseholdMembers as any)({
				context: { userId: "outsider-1" },
			}),
		).rejects.toThrow("No household found");

		expect(getHouseholdForUser).toHaveBeenCalledWith("outsider-1");
		expect(getHouseholdMembersWithUsers).not.toHaveBeenCalled();
		expect(getHousehold).not.toHaveBeenCalled();
	});

	it("lists members only for the current user's household", async () => {
		const { getMyHouseholdMembers } = await import("./household-members");

		const result = await (getMyHouseholdMembers as any)({
			context: { userId: "member-1" },
		});

		expect(result).toBe(ownMembers);
		expect(getHouseholdForUser).toHaveBeenCalledWith("member-1");
		expect(getHouseholdMembersWithUsers).toHaveBeenCalledWith(ownHousehold.id);
		expect(getHousehold).not.toHaveBeenCalled();
	});

	it("lets admins remove a member from their own household with a scoped delete", async () => {
		const { removeMyHouseholdMember } = await import("./household-members");

		await expect(
			(removeMyHouseholdMember as any)({
				context: { userId: "admin-1" },
				data: { memberId: 2 },
			}),
		).resolves.toEqual({ success: true });

		expect(requireAdmin).toHaveBeenCalledWith("admin-1", ownHousehold.id);
		expect(removeHouseholdMemberForHousehold).toHaveBeenCalledWith(2, ownHousehold.id);
		expect(removeHouseholdMember).not.toHaveBeenCalled();
	});

	it("scopes cross-household removal attempts to the admin's own household", async () => {
		const { removeMyHouseholdMember } = await import("./household-members");

		await expect(
			(removeMyHouseholdMember as any)({
				context: { userId: "admin-1" },
				data: { memberId: 999 },
			}),
		).resolves.toEqual({ success: true });

		expect(removeHouseholdMemberForHousehold).toHaveBeenCalledWith(999, ownHousehold.id);
		expect(removeHouseholdMember).not.toHaveBeenCalled();
	});
});
