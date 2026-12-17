import { Client, GatewayIntentBits, Partials } from "discord.js";
import { env } from "./env";
import { registerEventHandlers } from "./handlers";

// ─── Entry ────────────────────────────────────────────────────────────────
// Crafternauta — the Crafter Station community bot. Holds a persistent Gateway
// connection so it can react to member joins and reaction-role clicks.

const client = new Client({
	intents: [
		GatewayIntentBits.Guilds,
		GatewayIntentBits.GuildMembers, // privileged — enable "Server Members" in the portal
		GatewayIntentBits.GuildMessages,
		GatewayIntentBits.GuildMessageReactions,
		GatewayIntentBits.MessageContent, // privileged — enable "Message Content" in the portal
	],
	// Reactions/joins on uncached objects arrive partial; declare so we can fetch.
	partials: [
		Partials.Message,
		Partials.Channel,
		Partials.Reaction,
		Partials.GuildMember,
		Partials.User,
	],
});

registerEventHandlers(client);

// Keep noisy but non-fatal Gateway hiccups from killing the process silently.
client.on("error", (err) => console.error("[client] error:", err));
process.on("unhandledRejection", (reason) =>
	console.error("[process] unhandledRejection:", reason),
);

void client.login(env.DISCORD_BOT_TOKEN);
