import { describe, expect, test } from "bun:test";
import { SpamPolicy, type SpamPolicyInput } from "./anti-spam";

const input = (overrides: Partial<SpamPolicyInput> = {}): SpamPolicyInput => ({
	messageId: "message-1",
	guildId: "guild-1",
	authorId: "user-1",
	content: "hello",
	everyoneMention: false,
	userMentionCount: 0,
	roleMentionCount: 0,
	isBot: false,
	isWebhook: false,
	isModerator: false,
	...overrides,
});

describe("SpamPolicy", () => {
	test("ignores bots and webhooks", () => {
		const policy = new SpamPolicy();

		expect(policy.evaluate(input({ isBot: true }))).toEqual({ signals: [], action: "none" });
		expect(policy.evaluate(input({ isWebhook: true }))).toEqual({ signals: [], action: "none" });
	});

	test("ignores moderators without recording state", () => {
		const policy = new SpamPolicy();

		expect(policy.evaluate(input({ isModerator: true, everyoneMention: true })).action).toBe(
			"none",
		);
		expect(policy.stateSize).toBe(0);
	});

	test("detects everyone mentions only from Discord mention metadata", () => {
		const policy = new SpamPolicy();

		expect(policy.evaluate(input({ everyoneMention: true })).action).toBe("timeout");
		expect(policy.evaluate(input({ content: "  @HeRe  " })).action).not.toBe("timeout");
	});

	test("detects mass user and role mentions at explicit thresholds", () => {
		const policy = new SpamPolicy({ maxUserMentions: 3, maxRoleMentions: 2 });

		expect(policy.evaluate(input({ userMentionCount: 3 })).action).toBe("timeout");
		expect(policy.evaluate(input({ roleMentionCount: 2 })).action).toBe("timeout");
		expect(
			policy.evaluate(
				input({ authorId: "user-quiet", userMentionCount: 2, roleMentionCount: 1 }),
			).action,
		).toBe("none");
	});

	test("deletes but never times out on repeated content alone", () => {
		const policy = new SpamPolicy({ repeatThreshold: 3 });
		const message = input({ content: "same message" });

		expect(policy.evaluate(message, 0).action).not.toBe("delete");
		expect(policy.evaluate({ ...message, messageId: "message-2" }, 1).action).not.toBe("delete");
		expect(policy.evaluate({ ...message, messageId: "message-3" }, 2)).toEqual({
			signals: ["repeated-content"],
			action: "delete",
		});
	});

	test("isolates repeated content for the same author across guilds", () => {
		const policy = new SpamPolicy({ repeatThreshold: 2 });
		const message = input({ content: "same message" });

		policy.evaluate(message, 0);
		const otherGuildDecision = policy.evaluate(
			{ ...message, guildId: "guild-2", messageId: "other-guild-1" },
			1,
		);

		expect(otherGuildDecision.signals).not.toContain("repeated-content");
	});

	test("does not count whitespace-only content as repeated content", () => {
		const policy = new SpamPolicy({ repeatThreshold: 2, burstCount: 3 });
		const message = input({ content: "   \n\t" });

		policy.evaluate(message, 0);
		policy.evaluate({ ...message, messageId: "message-2" }, 1);
		const decision = policy.evaluate({ ...message, messageId: "message-3" }, 2);

		expect(decision.signals).not.toContain("repeated-content");
		expect(decision.signals).toContain("burst");
	});

	test("returns no signal for blank input", () => {
		const policy = new SpamPolicy();

		for (const content of ["", "   ", "\n\t "]) {
			expect(policy.evaluate(input({ content }))).toEqual({ signals: [], action: "none" });
		}
		expect(policy.trackedContentCount("user-1", "guild-1")).toBe(0);
	});

	test("does not treat literal everyone examples as actionable mentions", () => {
		const policy = new SpamPolicy();

		expect(policy.evaluate(input({ content: "@everyone!" })).signals).not.toContain("everyone");
		expect(policy.evaluate(input({ content: "@here," })).signals).not.toContain("everyone");
	});

	test("detects configurable rapid-fire bursts", () => {
		const policy = new SpamPolicy({ burstCount: 3, burstWindowMs: 1_000 });
		const base = input();

		policy.evaluate(base, 0);
		policy.evaluate({ ...base, messageId: "message-2" }, 100);
		expect(policy.evaluate({ ...base, messageId: "message-3" }, 200).signals).toContain("burst");
	});

	test("expires old observations before evaluating", () => {
		const policy = new SpamPolicy({
			repeatThreshold: 2,
			burstCount: 2,
			repeatWindowMs: 1_000,
			burstWindowMs: 1_000,
		});
		const message = input({ content: "old" });

		policy.evaluate(message, 0);
		const decision = policy.evaluate({ ...message, messageId: "message-2" }, 60_001);
		expect(decision.signals).not.toContain("repeated-content");
		expect(decision.signals).not.toContain("burst");
	});

	test("keeps history past 60s when configured windows are longer", () => {
		const policy = new SpamPolicy({
			burstCount: 3,
			burstWindowMs: 600_000,
			repeatThreshold: 2,
			repeatWindowMs: 600_000,
		});
		const message = input({ content: "same reply" });

		expect(policy.evaluate(message, 0).signals).toEqual([]);
		const afterAMinute = policy.evaluate({ ...message, messageId: "m-2" }, 60_001);
		expect(afterAMinute.signals).toContain("repeated-content");
		expect(afterAMinute.signals).not.toContain("burst");
		expect(
			policy.evaluate({ ...message, messageId: "m-3" }, 120_000).signals,
		).toContain("burst");
	});

	test("ages recurring identical replies out of their own rolling window", () => {
		const policy = new SpamPolicy({ repeatThreshold: 3, repeatWindowMs: 1_000 });
		const message = input({ content: "gracias!" });

		expect(policy.evaluate(message, 0).signals).not.toContain("repeated-content");
		expect(policy.evaluate({ ...message, messageId: "m-2" }, 100).signals).not.toContain(
			"repeated-content",
		);
		expect(policy.evaluate({ ...message, messageId: "m-3" }, 2_000).signals).not.toContain(
			"repeated-content",
		);
		expect(policy.evaluate({ ...message, messageId: "m-4" }, 2_100).signals).not.toContain(
			"repeated-content",
		);
		expect(policy.evaluate({ ...message, messageId: "m-5" }, 2_200).signals).toContain(
			"repeated-content",
		);
	});

	test("bounds state and expires inactive authors", () => {
		const policy = new SpamPolicy({ maxAuthors: 2 });

		policy.evaluate(input({ authorId: "a" }), 0);
		policy.evaluate(input({ authorId: "b", messageId: "b-1" }), 0);
		policy.evaluate(input({ authorId: "c", messageId: "c-1" }), 0);
		expect(policy.stateSize).toBeLessThanOrEqual(2);

		policy.evaluate(input({ authorId: "d", messageId: "d-1" }), 60_000);
		expect(policy.stateSize).toBe(1);
	});

	test("bounds unique tracked content per author", () => {
		const policy = new SpamPolicy({ maxTrackedContents: 3 });

		for (let index = 0; index < 20; index += 1) {
			policy.evaluate(input({ content: `unique-${index}`, messageId: `message-${index}` }), index);
		}

		expect(policy.trackedContentCount("user-1", "guild-1")).toBe(3);
	});

	test("keeps every buffer bounded under sustained traffic", () => {
		const policy = new SpamPolicy({
			maxAuthors: 50,
			maxTrackedContents: 8,
			burstCount: 5,
			burstWindowMs: 1_000,
			repeatWindowMs: 1_000,
			windowMs: 5_000,
		});

		for (let index = 0; index < 5_000; index += 1) {
			policy.evaluate(
				input({
					authorId: `user-${index % 500}`,
					content: `message-${index % 97}`,
					messageId: `m-${index}`,
				}),
				index * 10,
			);
		}

		expect(policy.stateSize).toBeLessThanOrEqual(50);
		for (let index = 0; index < 500; index += 1) {
			const authorId = `user-${index}`;
			expect(policy.burstTimestampCount(authorId, "guild-1")).toBeLessThanOrEqual(5);
			expect(policy.trackedContentCount(authorId, "guild-1")).toBeLessThanOrEqual(8);
		}
	});

	test("uses the conservative default burst threshold", () => {
		const policy = new SpamPolicy();
		const base = { ...input(), content: "burst-check" };

		for (let index = 0; index < 6; index += 1) {
			policy.evaluate({ ...base, messageId: `message-${index}` }, index);
		}
		expect(policy.evaluate({ ...base, messageId: "message-6" }, 6).signals).not.toContain("burst");
		expect(policy.evaluate({ ...base, messageId: "message-7" }, 7).signals).toContain("burst");
	});
});
