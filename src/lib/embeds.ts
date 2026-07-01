import { type EmbedBuilder, EmbedBuilder as Embed, type GuildMember } from "discord.js";
import { BRAND, CHANNELS } from "../constants";

// ─── Embed builders ───────────────────────────────────────────────────────
// Pure functions so they stay testable and reusable. Spanish-first (LATAM).

export function welcomeEmbed(member: GuildMember): EmbedBuilder {
	return new Embed()
		.setColor(BRAND)
		.setTitle("👋 ¡Bienvenido a Crafter Station!")
		.setDescription(
			[
				`¡Qué bueno tenerte por aquí, ${member}! 🛠️`,
				"",
				"Para empezar:",
				`📜 Lee las <#${CHANNELS.rules}>`,
				`🎭 Consigue tus roles en <#${CHANNELS.getRoles}>`,
				`👋 Preséntate en <#${CHANNELS.intro}>`,
				`💬 Y súmate a la conversación en <#${CHANNELS.general}>`,
				"",
				"Ahora ve y construye algo. 🚀",
			].join("\n"),
		)
		.setThumbnail(member.user.displayAvatarURL())
		.setFooter({ text: "Crafter Station" })
		.setTimestamp();
}
