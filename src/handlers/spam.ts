import {
	Events,
	PermissionsBitField,
	type Client,
	type Message,
} from "discord.js";
import { SpamPolicy } from "../lib/anti-spam";
import { env } from "../env";

const policy = new SpamPolicy({
	burstCount: env.ANTI_SPAM_BURST_COUNT,
	burstWindowMs: env.ANTI_SPAM_BURST_WINDOW_MS,
	repeatThreshold: env.ANTI_SPAM_REPEAT_THRESHOLD,
	maxUserMentions: env.ANTI_SPAM_MAX_USER_MENTIONS,
	maxRoleMentions: env.ANTI_SPAM_MAX_ROLE_MENTIONS,
});
const timeoutMs = 60_000;

function isModerator(message: Message): boolean {
	const member = message.member;
	return Boolean(
		member &&
		[
			PermissionsBitField.Flags.Administrator,
			PermissionsBitField.Flags.ManageMessages,
			PermissionsBitField.Flags.ModerateMembers,
		].some((permission) => member.permissions.has(permission)),
	);
}

export async function onMessageCreate(message: Message): Promise<void> {
	if (!message.guild || !message.member) return;
	const member = message.member;
	const decision = policy.evaluate({
		messageId: message.id,
		guildId: message.guild.id,
		authorId: message.author.id,
		content: message.content,
		everyoneMention: message.mentions.everyone,
		userMentionCount: message.mentions.users.size,
		roleMentionCount: message.mentions.roles.size,
		isBot: message.author.bot,
		isWebhook: Boolean(message.webhookId),
		isModerator: isModerator(message),
	});

	if (decision.action === "none") return;

	const guildMe = message.guild.members.me;
	const guildChannel = message.guild.channels.cache.get(message.channel.id);
	const canDelete = Boolean(
		guildMe &&
		guildChannel?.isTextBased() &&
		guildMe.permissionsIn(guildChannel).has(PermissionsBitField.Flags.ManageMessages),
	);
	if (canDelete) {
		try {
			await message.delete();
		} catch (error) {
			console.error("[anti-spam] delete failed", {
				messageId: message.id,
				userId: message.author.id,
				signals: decision.signals,
				error: error instanceof Error ? error.name : "unknown",
			});
		}
	}

	if (decision.action !== "timeout" || isModerator(message)) return;
	if (!member.moderatable) return;
	try {
		await member.timeout(timeoutMs, "Anti-spam severe signal");
	} catch (error) {
		console.error("[anti-spam] timeout failed", {
			messageId: message.id,
			userId: message.author.id,
			signals: decision.signals,
			error: error instanceof Error ? error.name : "unknown",
		});
	}
}

export function registerSpamHandler(client: Client): void {
	client.on(Events.MessageCreate, (message) => {
		void onMessageCreate(message).catch((error: unknown) => {
			console.error("[anti-spam] handler failed", {
				messageId: message.id,
				userId: message.author.id,
				error: error instanceof Error ? error.name : "unknown",
			});
		});
	});
}
