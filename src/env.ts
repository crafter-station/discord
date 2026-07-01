import { z } from "zod";

// ─── Validated environment ────────────────────────────────────────────────
// Bun auto-loads `.env`. Parse once at startup so a missing/blank var fails
// loud and early instead of surfacing as an "undefined token" deep in a call.

const schema = z.object({
	DISCORD_BOT_TOKEN: z.string().min(1, "DISCORD_BOT_TOKEN is required"),
	DISCORD_APPLICATION_ID: z.string().min(1, "DISCORD_APPLICATION_ID is required"),
	DISCORD_GUILD_ID: z.string().min(1, "DISCORD_GUILD_ID is required"),
	// Optional: role auto-assigned to new members on join (🚀 Crafternauta).
	WELCOME_ROLE_ID: z.string().optional(),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
	console.error("[env] Invalid environment:");
	for (const issue of parsed.error.issues) {
		console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
	}
	process.exit(1);
}

export const env = parsed.data;
