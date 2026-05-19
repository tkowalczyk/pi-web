import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { verifyTurnstileToken } from "@/core/turnstile";
import { submitLeadHandler, SubmitLeadInput } from "@/core/leads/submit-lead";
import { protectedFunctionMiddleware } from "@/core/middleware/auth";
import { withInternalWorkerAuth } from "@/core/internal-worker-auth";
import { getHouseholdForUser } from "@repo/data-ops/queries/household";
import { requireAdmin } from "@repo/data-ops/auth/facade";
import {
	listLeadsForAdmin,
	updateLeadStatusForAdmin,
	updateLeadNotesForAdmin,
	deleteLeadForAdmin,
} from "@repo/data-ops/queries/leads";
import { LeadStatus, LeadResponse } from "@repo/data-ops/zod-schema/lead";

export const submitLead = createServerFn()
	.inputValidator((data) => SubmitLeadInput.parse(data))
	.handler(async (ctx) => {
		const secret = env.TURNSTILE_SECRET_KEY;
		const dataService = env.DATA_SERVICE;

		return submitLeadHandler(ctx.data, {
			verifyToken: (token) => verifyTurnstileToken(token, secret),
			notify: dataService
				? async (input) => {
						const res = await dataService.fetch(
							new Request(
								"https://internal/worker/leads/notify",
								withInternalWorkerAuth({
									method: "POST",
									headers: { "Content-Type": "application/json" },
									body: JSON.stringify({
										email: input.email,
										createdAt: input.createdAt.toISOString(),
									}),
								}),
							),
						);
						if (!res.ok) {
							throw new Error(`lead notify failed: HTTP ${res.status}`);
						}
					}
				: undefined,
		});
	});

const baseFunction = createServerFn().middleware([protectedFunctionMiddleware]);

async function requireLeadCrmAdmin(userId: unknown) {
	if (typeof userId !== "string" || userId.length === 0) {
		throw new Error("Unauthorized");
	}

	const household = await getHouseholdForUser(userId);
	if (!household) throw new Error("No household found");

	await requireAdmin(userId, household.id);
}

export const getLeads = baseFunction.handler(async (ctx) => {
	await requireLeadCrmAdmin(ctx.context.userId);

	const rows = await listLeadsForAdmin();
	return LeadResponse.array().parse(rows);
});

const UpdateStatusInput = z.object({
	id: z.number(),
	status: LeadStatus,
});

export const updateMyLeadStatus = baseFunction
	.inputValidator((data) => UpdateStatusInput.parse(data))
	.handler(async (ctx) => {
		await requireLeadCrmAdmin(ctx.context.userId);

		const updated = await updateLeadStatusForAdmin(ctx.data.id, ctx.data.status);
		if (!updated) throw new Error("Lead not found");
		return updated;
	});

const UpdateNotesInput = z.object({
	id: z.number(),
	notes: z.string().nullable(),
});

export const updateMyLeadNotes = baseFunction
	.inputValidator((data) => UpdateNotesInput.parse(data))
	.handler(async (ctx) => {
		await requireLeadCrmAdmin(ctx.context.userId);

		const updated = await updateLeadNotesForAdmin(ctx.data.id, ctx.data.notes);
		if (!updated) throw new Error("Lead not found");
		return updated;
	});

export const deleteMyLead = baseFunction
	.inputValidator((data) => z.object({ id: z.number() }).parse(data))
	.handler(async (ctx) => {
		await requireLeadCrmAdmin(ctx.context.userId);

		await deleteLeadForAdmin(ctx.data.id);
		return { success: true };
	});
