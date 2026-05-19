import { getDb } from "@/database/setup";
import { households, householdMembers, householdRoles } from "@/drizzle/schema";
import { eq } from "drizzle-orm";
import type { UpdateHouseholdInput } from "@/zod-schema/household";

export async function getHousehold() {
	const db = getDb();
	const [row] = await db.select().from(households).limit(1);
	return row;
}

export async function getHouseholdForUser(userId: string) {
	const db = getDb();
	const [row] = await db
		.select({
			id: households.id,
			name: households.name,
			timezone: households.timezone,
			createdAt: households.createdAt,
			updatedAt: households.updatedAt,
		})
		.from(households)
		.innerJoin(householdMembers, eq(households.id, householdMembers.householdId))
		.where(eq(householdMembers.userId, userId));
	return row;
}

export async function getHouseholdRoles() {
	const db = getDb();
	return await db.select().from(householdRoles);
}

export async function updateHousehold(householdId: number, input: UpdateHouseholdInput) {
	const db = getDb();
	const [updated] = await db
		.update(households)
		.set(input)
		.where(eq(households.id, householdId))
		.returning();
	return updated;
}
