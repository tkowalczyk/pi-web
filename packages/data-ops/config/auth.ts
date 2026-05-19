// packages/data-ops/config/auth.ts
import { createBetterAuth } from "../src/auth/setup";
import { initDatabase } from "../src/database/setup";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

function requiredEnv(name: string): string {
	const value = process.env[name];
	if (!value) throw new Error(`Missing env var ${name}`);
	return value;
}

export const auth = createBetterAuth({
	database: drizzleAdapter(
		initDatabase({
			password: requiredEnv("DATABASE_PASSWORD"),
			host: requiredEnv("DATABASE_HOST"),
			username: requiredEnv("DATABASE_USERNAME"),
		}),
		{
			provider: "pg",
		},
	),
});
