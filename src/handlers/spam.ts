import {
	Events,
	PermissionsBitField,
	type Client,
	type GuildMember,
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

const MODERATOR_FLAGS = [
	PermissionsBitField.Flags.Administrator,
	PermissionsBitField.Flags.ManageMessages,
	PermissionsBitField.Flags.ModerateMembers,
];

function channelPermissions(
	message: Message,
	member: GuildMember,
): Readonly<PermissionsBitField> | undefined {
	const channel = message.channel as {
		permissionsFor?: (target: GuildMember) => Readonly<PermissionsBitField> | null;
	};
	if (typeof channel.permissionsFor !== "function") return undefined;
	try {
		return channel.permissionsFor(member) ?? undefined;
	} catch {
		return undefined;
	}
}

function isExemptMember(message: Message, member: GuildMember | null): boolean {
	if (!member) return false;
	if (MODERATOR_FLAGS.some((flag) => Boolean(member.permissions?.has(flag)))) {
		return true;
	}
	const scoped = channelPermissions(message, member);
	if (!scoped) return true;
	return MODERATOR_FLAGS.some((flag) => Boolean(scoped.has(flag)));
}

export function isModerator(message: Message): boolean {
	return isExemptMember(message, message.member);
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
		isModerator: isExemptMember(message, member),
	});

	if (decision.action === "none") return;

	const guildMe = message.guild.members.me;
	const canDelete = Boolean(
		guildMe &&
		message.channel.isTextBased() &&
		guildMe.permissionsIn(message.channel.id).has(PermissionsBitField.Flags.ManageMessages),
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

	if (decision.action !== "timeout") return;

	const currentMember = message.guild.members.cache.get(member.id) ?? member;
	if (isExemptMember(message, currentMember)) return;
	if (!currentMember.moderatable) return;
	try {
		await currentMember.timeout(timeoutMs, "Anti-spam severe signal");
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
