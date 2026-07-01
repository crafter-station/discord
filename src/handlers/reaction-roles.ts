import {
	type MessageReaction,
	type PartialMessageReaction,
	type PartialUser,
	type User,
} from "discord.js";
import { reactionRoleConfig } from "../config";

// ─── messageReactionAdd / messageReactionRemove ───────────────────────────
// Self-assign roles from the pinned get-roles message. Reactions on old
// (uncached) messages arrive partial, so we fetch before reading them.

type Reaction = MessageReaction | PartialMessageReaction;
type ReactingUser = User | PartialUser;
type Action = "add" | "remove";

export async function onReactionRole(
	reaction: Reaction,
	user: ReactingUser,
	action: Action,
): Promise<void> {
	if (user.bot) return;

	try {
		if (reaction.partial) await reaction.fetch();
		if (reaction.message.id !== reactionRoleConfig.message_id) return;

		const key = reaction.emoji.name ?? "";
		const roleId = reactionRoleConfig.roles[key];
		if (!roleId) return;

		const guild = reaction.message.guild;
		if (!guild) return;

		const member = await guild.members.fetch(user.id);
		if (action === "add") {
			await member.roles.add(roleId);
			console.log(`[roles] +${key} → ${member.user.tag}`);
		} else {
			await member.roles.remove(roleId);
			console.log(`[roles] -${key} → ${member.user.tag}`);
		}
	} catch (cause) {
		console.error(`[roles] ${action} failed:`, cause);
	}
}
