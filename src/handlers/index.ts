import { type Client, Events } from "discord.js";
import { onInteraction } from "./interactions";
import { onReactionRole } from "./reaction-roles";
import { onReady } from "./ready";
import { onStarboard } from "./starboard";
import { onGuildMemberAdd } from "./welcome";
import { registerSpamHandler } from "./spam";

// ─── Event wiring ─────────────────────────────────────────────────────────
// Single place that binds Gateway events to their handlers.

export function registerEventHandlers(client: Client): void {
	registerSpamHandler(client);
	client.once(Events.ClientReady, (c) => onReady(c));

	client.on(Events.GuildMemberAdd, (member) => onGuildMemberAdd(member));

	client.on(Events.MessageReactionAdd, (reaction, user) => {
		onReactionRole(reaction, user, "add");
		onStarboard(reaction);
	});
	client.on(Events.MessageReactionRemove, (reaction, user) =>
		onReactionRole(reaction, user, "remove"),
	);

	client.on(Events.InteractionCreate, (interaction) =>
		onInteraction(interaction),
	);
}
