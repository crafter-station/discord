import { REST, Routes } from "discord.js";
import { commands } from "../commands";
import { env } from "../env";

// ─── Command registration (run manually) ──────────────────────────────────
// Publishing slash commands is a deploy-time action, not something the running
// bot should do on every boot. Run with: `bun run register`.
// Guild-scoped commands update instantly (global can take up to an hour).

const body = [...commands.values()].map((c) => c.data.toJSON());

const rest = new REST().setToken(env.DISCORD_BOT_TOKEN);

console.log(`[register] Publishing ${body.length} command(s) to guild ${env.DISCORD_GUILD_ID}…`);

await rest.put(
	Routes.applicationGuildCommands(env.DISCORD_APPLICATION_ID, env.DISCORD_GUILD_ID),
	{ body },
);

console.log("[register] Done ✅");
