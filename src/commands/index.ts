import type {
	ChatInputCommandInteraction,
	SlashCommandOptionsOnlyBuilder,
	SlashCommandBuilder,
} from "discord.js";
import { pingCommand } from "./ping";
import { shipCommand } from "./ship";

// ─── Command registry ─────────────────────────────────────────────────────
// One entry per slash command. `register-commands.ts` publishes these to the
// guild; the interactions handler dispatches by name.

export type Command = {
	data:
		| SlashCommandBuilder
		| SlashCommandOptionsOnlyBuilder
		| Omit<SlashCommandBuilder, "addSubcommand" | "addSubcommandGroup">;
	execute: (interaction: ChatInputCommandInteraction) => Promise<void>;
};

export const commands = new Map<string, Command>([
	[pingCommand.data.name, pingCommand],
	[shipCommand.data.name, shipCommand],
]);
