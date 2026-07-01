import { ActivityType, type Client } from "discord.js";

// ─── ready ────────────────────────────────────────────────────────────────
// Fires once the Gateway connection is established and the bot is logged in.

export function onReady(client: Client<true>): void {
	console.log(`[ready] Logged in as ${client.user.tag} (${client.user.id})`);
	console.log(`[ready] Serving ${client.guilds.cache.size} guild(s)`);

	client.user.setPresence({
		activities: [{ name: "Crafter Station 🛠️", type: ActivityType.Watching }],
		status: "online",
	});
}
