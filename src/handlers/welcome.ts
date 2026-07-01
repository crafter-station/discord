import { type GuildMember, type TextChannel } from "discord.js";
import { CHANNELS } from "../constants";
import { env } from "../env";
import { welcomeEmbed } from "../lib/embeds";

// ─── guildMemberAdd ───────────────────────────────────────────────────────
// Greet each new member in the welcome channel. Requires the "Server Members"
// privileged intent (enabled in the Developer Portal → Bot).

export async function onGuildMemberAdd(member: GuildMember): Promise<void> {
	try {
		const channel = await member.guild.channels
			.fetch(CHANNELS.welcome)
			.catch(() => null);

		if (!channel?.isTextBased()) {
			console.warn(`[welcome] channel ${CHANNELS.welcome} not text-based`);
			return;
		}

		await (channel as TextChannel).send({
			content: `${member}`,
			embeds: [welcomeEmbed(member)],
		});
		console.log(`[welcome] greeted ${member.user.tag}`);
	} catch (cause) {
		console.error("[welcome] greeting failed:", cause);
	}

	// Auto-assign the base member role (🚀 Crafternauta). Separate try so a
	// role failure never blocks the greeting and vice versa. Requires the bot's
	// role to sit ABOVE this role in the hierarchy.
	if (env.WELCOME_ROLE_ID) {
		try {
			await member.roles.add(env.WELCOME_ROLE_ID);
			console.log(`[welcome] assigned role to ${member.user.tag}`);
		} catch (cause) {
			console.error("[welcome] role assign failed:", cause);
		}
	}
}
