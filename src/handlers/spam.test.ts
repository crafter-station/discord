import { describe, expect, test } from "bun:test";
import { PermissionsBitField, type Message } from "discord.js";

process.env.DISCORD_BOT_TOKEN ??= "test-token";
process.env.DISCORD_APPLICATION_ID ??= "test-application";
process.env.DISCORD_GUILD_ID ??= "test-guild";

const { onMessageCreate } = await import("./spam");

const { Administrator, ManageMessages, ModerateMembers, SendMessages } = PermissionsBitField.Flags;

type Permissions = Readonly<{ has: (flag: number) => boolean }>;

const permissions = (flags: number[]): Permissions => ({
	has: (flag: number) => flags.includes(flag),
});

type MessageOptions = {
	content?: string;
	guildPermissions?: number[];
	channelPermissions?: number[] | null;
	channelPermissionsThrow?: boolean;
	botPermissions?: number[];
	isThread?: boolean;
	moderatable?: boolean;
	isBot?: boolean;
	everyoneMention?: boolean;
	onDelete?: (grant: (flag: number) => void) => void;
};

let messageSequence = 0;
let memberSequence = 0;

function createMessage(options: MessageOptions = {}) {
	const calls = { deleted: 0, timeouts: 0, timeoutMs: 0 };
	const channelId = options.isThread ? "thread-1" : "channel-1";
	const guildFlags = [...(options.guildPermissions ?? [])];
	const channelFlags = [...(options.channelPermissions ?? [])];
	const grant = (flag: number) => {
		guildFlags.push(flag);
	};
	memberSequence += 1;
	const memberId = `member-${memberSequence}`;
	const member = {
		id: memberId,
		permissions: permissions(guildFlags),
		moderatable: options.moderatable ?? true,
		timeout: async (duration: number) => {
			calls.timeouts += 1;
			calls.timeoutMs = duration;
		},
	};
	const channel = {
		id: channelId,
		isTextBased: () => true,
		permissionsFor: () => {
			if (options.channelPermissionsThrow) throw new Error("uncached channel");
			if (options.channelPermissions === null) return null;
			return permissions(channelFlags);
		},
	};
	const botMember = {
		permissionsIn: () => permissions(options.botPermissions ?? [ManageMessages]),
	};
	messageSequence += 1;
	const message = {
		id: `message-${messageSequence}`,
		guild: {
			id: "guild-1",
			members: { me: botMember, cache: new Map([[memberId, member]]) },
			channels: { cache: new Map([[channelId, channel]]) },
		},
		member,
		channel,
		author: { id: memberId, bot: options.isBot ?? false },
		webhookId: null,
		content: options.content ?? "hola",
		mentions: {
			everyone: options.everyoneMention ?? false,
			users: new Map(),
			roles: new Map(),
		},
		delete: async () => {
			calls.deleted += 1;
			options.onDelete?.(grant);
		},
	};
	return { message: message as unknown as Message, calls, member };
}

describe("onMessageCreate", () => {
	test("fails closed before policy evaluation when guild or member is absent", async () => {
		let allowedReads = 0;
		const message = new Proxy(
			{ guild: null, member: null },
			{
				get(target, property) {
					if (property === "guild" || property === "member") {
						allowedReads += 1;
						return target[property];
					}
					throw new Error(`unexpected message property access: ${String(property)}`);
				},
			},
		) as never;

		await expect(onMessageCreate(message)).resolves.toBeUndefined();
		expect(allowedReads).toBeGreaterThan(0);
	});

	test("exempts guild-wide moderators", async () => {
		const { message, calls } = createMessage({
			guildPermissions: [ManageMessages],
			everyoneMention: true,
		});

		await onMessageCreate(message);

		expect(calls.deleted).toBe(0);
		expect(calls.timeouts).toBe(0);
	});

	test("exempts moderators whose permissions only apply to the channel", async () => {
		const { message, calls } = createMessage({
			channelPermissions: [ManageMessages],
			everyoneMention: true,
		});

		await onMessageCreate(message);

		expect(calls.deleted).toBe(0);
		expect(calls.timeouts).toBe(0);
	});

	test("exempts channel-scoped moderators inside threads", async () => {
		const { message, calls } = createMessage({
			isThread: true,
			channelPermissions: [ModerateMembers],
			everyoneMention: true,
		});

		await onMessageCreate(message);

		expect(calls.deleted).toBe(0);
		expect(calls.timeouts).toBe(0);
	});

	test("exempts members with unknown thread permissions", async () => {
		for (const options of [
			{ isThread: true, channelPermissions: null },
			{ isThread: true, channelPermissionsThrow: true },
			{ channelPermissions: null },
		] as const) {
			const { message, calls } = createMessage({
				...options,
				everyoneMention: true,
			});

			await onMessageCreate(message);

			expect(calls.deleted).toBe(0);
			expect(calls.timeouts).toBe(0);
		}
	});

	test("exempts administrators and ignores send-only guild members", async () => {
		const admin = createMessage({ guildPermissions: [Administrator], everyoneMention: true });
		await onMessageCreate(admin.message);
		expect(admin.calls.deleted).toBe(0);

		const sender = createMessage({
			guildPermissions: [SendMessages],
			channelPermissions: [SendMessages],
			everyoneMention: true,
		});
		await onMessageCreate(sender.message);
		expect(sender.calls.deleted).toBe(1);
		expect(sender.calls.timeouts).toBe(1);
	});

	test("deletes and times out a severe mention from a regular member", async () => {
		const { message, calls } = createMessage({
			channelPermissions: [SendMessages],
			everyoneMention: true,
		});

		await onMessageCreate(message);

		expect(calls.deleted).toBe(1);
		expect(calls.timeouts).toBe(1);
		expect(calls.timeoutMs).toBe(60_000);
	});

	test("re-checks moderator permissions before applying the timeout", async () => {
		const { message, calls } = createMessage({
			channelPermissions: [SendMessages],
			everyoneMention: true,
			onDelete: (grant) => {
				grant(ManageMessages);
			},
		});

		await onMessageCreate(message);

		expect(calls.deleted).toBe(1);
		expect(calls.timeouts).toBe(0);
	});

	test("deletes without timing out when the bot cannot manage messages", async () => {
		const { message, calls } = createMessage({
			everyoneMention: true,
			botPermissions: [SendMessages],
		});

		await onMessageCreate(message);

		expect(calls.deleted).toBe(0);
		expect(calls.timeouts).toBe(1);
	});

	test("does not time out when the member is not moderatable", async () => {
		const { message, calls } = createMessage({ everyoneMention: true, moderatable: false });

		await onMessageCreate(message);

		expect(calls.deleted).toBe(1);
		expect(calls.timeouts).toBe(0);
	});

	test("ignores blank input", async () => {
		const { message, calls } = createMessage({ content: "   \n\t" });

		await onMessageCreate(message);

		expect(calls.deleted).toBe(0);
		expect(calls.timeouts).toBe(0);
	});

	test("ignores bots", async () => {
		const { message, calls } = createMessage({ isBot: true, everyoneMention: true });

		await onMessageCreate(message);

		expect(calls.deleted).toBe(0);
		expect(calls.timeouts).toBe(0);
	});

	test("deletes repeated content without timing out", async () => {
		const repeated = createMessage({ content: "compra ya" });
		const sibling = { ...repeated.message, id: "repeat-2" } as Message;
		const third = { ...repeated.message, id: "repeat-3" } as Message;

		await onMessageCreate(repeated.message);
		await onMessageCreate(sibling);
		await onMessageCreate(third);

		expect(repeated.calls.deleted).toBe(1);
		expect(repeated.calls.timeouts).toBe(0);
	});
});
