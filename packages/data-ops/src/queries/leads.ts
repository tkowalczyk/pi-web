import { getDb } from "@/database/setup";
import { leads } from "@/drizzle/schema";
import { desc, eq, lt } from "drizzle-orm";
import type { LeadStatus } from "@/zod-schema/lead";

interface InsertLeadInput {
	email: string;
	consentGivenAt: Date;
}

export async function insertLead(input: InsertLeadInput) {
	const db = getDb();
	const rows = await db.insert(leads).values(input).returning();
	return rows[0] as (typeof rows)[number];
}

export async function listLeadsForAdmin() {
	const db = getDb();
	return await db.select().from(leads).orderBy(desc(leads.createdAt));
}

export async function updateLeadStatusForAdmin(id: number, status: LeadStatus) {
	const db = getDb();
	const [updated] = await db.update(leads).set({ status }).where(eq(leads.id, id)).returning();
	return updated;
}

export async function updateLeadNotesForAdmin(id: number, notes: string | null) {
	const db = getDb();
	const [updated] = await db.update(leads).set({ notes }).where(eq(leads.id, id)).returning();
	return updated;
}

export async function deleteLeadForAdmin(id: number) {
	const db = getDb();
	await db.delete(leads).where(eq(leads.id, id));
}

export async function deleteLeadsOlderThan(cutoff: Date): Promise<number> {
	const db = getDb();
	const deleted = await db.delete(leads).where(lt(leads.createdAt, cutoff)).returning({
		id: leads.id,
	});
	return deleted.length;
}
