import { type ChatInputCommandInteraction, SlashCommandBuilder } from "discord.js";
import type { Command } from "./index";

// ─── /ping ────────────────────────────────────────────────────────────────

export const pingCommand: Command = {
	data: new SlashCommandBuilder()
		.setName("ping")
		.setDescription("Comprueba si Crafternauta está vivo"),

	async execute(interaction: ChatInputCommandInteraction) {
		const sent = await interaction.reply({
			content: "🏓 Pong!",
			withResponse: true,
		});
		const latency =
			sent.resource?.message?.createdTimestamp != null
				? sent.resource.message.createdTimestamp - interaction.createdTimestamp
				: 0;
		await interaction.editReply(
			`🏓 Pong! \`${latency}ms\` · WebSocket \`${Math.round(
				interaction.client.ws.ping,
			)}ms\``,
		);
	},
};
