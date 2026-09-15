import { expect, test } from "bun:test";

process.env.DISCORD_BOT_TOKEN ??= "test-token";
process.env.DISCORD_APPLICATION_ID ??= "test-application";
process.env.DISCORD_GUILD_ID ??= "test-guild";

const { onMessageCreate } = await import("./spam");

test("fails closed before policy evaluation when guild or member is absent", async () => {
	const message = new Proxy(
		{ guild: null, member: null },
		{
			get(target, property) {
				if (property === "guild" || property === "member") return target[property];
				throw new Error(`unexpected message property access: ${String(property)}`);
			},
		},
	) as never;

	await expect(onMessageCreate(message)).resolves.toBeUndefined();
});
