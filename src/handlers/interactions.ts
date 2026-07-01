import { type Interaction, MessageFlags } from "discord.js";
import { commands } from "../commands";

// ─── interactionCreate ────────────────────────────────────────────────────
// Dispatch slash commands by name. Buttons/modals/menus can hang off the same
// switch as the bot grows.

export async function onInteraction(interaction: Interaction): Promise<void> {
	if (!interaction.isChatInputCommand()) return;

	const command = commands.get(interaction.commandName);
	if (!command) return;

	try {
		await command.execute(interaction);
	} catch (cause) {
		console.error(`[interaction:${interaction.commandName}]`, cause);
		const content = "⚠️ Algo salió mal. Inténtalo de nuevo.";
		if (interaction.replied || interaction.deferred) {
			await interaction
				.followUp({ content, flags: MessageFlags.Ephemeral })
				.catch(() => {});
		} else {
			await interaction
				.reply({ content, flags: MessageFlags.Ephemeral })
				.catch(() => {});
		}
	}
}
