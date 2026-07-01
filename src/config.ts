import reactionRoles from "../reaction-roles.json" with { type: "json" };

// ─── Reaction-role config ─────────────────────────────────────────────────
// Generated when the get-roles message was posted. Shape:
//   { guild_id, channel_id, message_id, roles: { "<emoji>": "<roleId>" } }

export type ReactionRoleConfig = {
	guild_id: string;
	channel_id: string;
	message_id: string;
	roles: Record<string, string>;
};

export const reactionRoleConfig = reactionRoles as ReactionRoleConfig;
