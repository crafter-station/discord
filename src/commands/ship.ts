import {
	type ChatInputCommandInteraction,
	EmbedBuilder,
	MessageFlags,
	SlashCommandBuilder,
	type TextChannel,
} from "discord.js";
import { BRAND, CHANNELS } from "../constants";
import type { Command } from "./index";

// ─── /ship ────────────────────────────────────────────────────────────────
// Announce a launch. Posts a celebratory embed to 🏆・vitrina and seeds a 🚀.

export const shipCommand: Command = {
	data: new SlashCommandBuilder()
		.setName("ship")
		.setDescription("Anuncia un lanzamiento en 🏆・vitrina 🚀")
		.addStringOption((o) =>
			o.setName("proyecto").setDescription("Nombre del proyecto").setRequired(true),
		)
		.addStringOption((o) =>
			o.setName("url").setDescription("Link (repo, demo, sitio)").setRequired(true),
		)
		.addStringOption((o) =>
			o
				.setName("descripcion")
				.setDescription("¿Qué construiste?")
				.setRequired(false),
		),

	async execute(interaction: ChatInputCommandInteraction) {
		const project = interaction.options.getString("proyecto", true);
		const rawUrl = interaction.options.getString("url", true);
		const description = interaction.options.getString("descripcion") ?? "";

		const url = safeUrl(rawUrl);
		if (!url) {
			await interaction.reply({
				content: "⚠️ El link debe ser una URL válida (http/https).",
				flags: MessageFlags.Ephemeral,
			});
			return;
		}

		const embed = new EmbedBuilder()
			.setColor(BRAND)
			.setTitle(`🚀 ${project}`)
			.setURL(url)
			.setDescription(description || null)
			.addFields({ name: "Link", value: url })
			.setFooter({ text: `Lanzado por ${interaction.user.username}` })
			.setThumbnail(interaction.user.displayAvatarURL())
			.setTimestamp();

		const channel = (await interaction.client.channels.fetch(
			CHANNELS.vitrina,
		)) as TextChannel | null;

		if (!channel?.isTextBased()) {
			await interaction.reply({
				content: "⚠️ No pude encontrar 🏆・vitrina.",
				flags: MessageFlags.Ephemeral,
			});
			return;
		}

		const msg = await channel.send({
			content: `🎉 ${interaction.user} acaba de lanzar algo:`,
			embeds: [embed],
		});
		await msg.react("🚀").catch(() => {});

		await interaction.reply({
			content: `¡Enviado a ${channel}! 🚀`,
			flags: MessageFlags.Ephemeral,
		});
	},
};

// Only allow http(s) links so the embed URL can't be abused.
function safeUrl(raw: string): string {
	try {
		const u = new URL(raw);
		return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : "";
	} catch {
		return "";
	}
}
