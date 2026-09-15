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

	test("detects everyone mentions only from Discord mention metadata", () => {
		const policy = new SpamPolicy();

		expect(policy.evaluate(input({ everyoneMention: true })).action).toBe("timeout");
		expect(policy.evaluate(input({ content: "  @HeRe  " })).action).not.toBe("timeout");
	});

	test("detects mass user and role mentions at explicit thresholds", () => {
		const policy = new SpamPolicy({ maxUserMentions: 3, maxRoleMentions: 2 });

		expect(policy.evaluate(input({ userMentionCount: 3 })).signals).toContain("mass-mentions");
		expect(policy.evaluate(input({ roleMentionCount: 2 })).signals).toContain("mass-mentions");
	});

	test("detects a repeated identical message on the third occurrence", () => {
		const policy = new SpamPolicy({ repeatThreshold: 3 });
		const message = input({ content: "same message" });

		expect(policy.evaluate(message, 0).signals).not.toContain("repeated-content");
		expect(policy.evaluate({ ...message, messageId: "message-2" }, 1).signals).not.toContain("repeated-content");
		expect(policy.evaluate({ ...message, messageId: "message-3" }, 2).signals).toContain("repeated-content");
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
		const message = input({ content: "   \n	" });

		policy.evaluate(message, 0);
		policy.evaluate({ ...message, messageId: "message-2" }, 1);
		const decision = policy.evaluate({ ...message, messageId: "message-3" }, 2);

		expect(decision.signals).not.toContain("repeated-content");
		expect(decision.signals).toContain("burst");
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
		const policy = new SpamPolicy({ repeatThreshold: 2, burstCount: 2, windowMs: 100 });
		const message = input({ content: "old" });

		policy.evaluate(message, 0);
		const decision = policy.evaluate({ ...message, messageId: "message-2" }, 101);
		expect(decision.signals).not.toContain("repeated-content");
		expect(decision.signals).not.toContain("burst");
	});

	test("bounds state and expires inactive authors", () => {
		const policy = new SpamPolicy({ maxAuthors: 2, windowMs: 100 });

		policy.evaluate(input({ authorId: "a" }), 0);
		policy.evaluate(input({ authorId: "b", messageId: "b-1" }), 0);
		policy.evaluate(input({ authorId: "c", messageId: "c-1" }), 0);
		expect(policy.stateSize).toBeLessThanOrEqual(2);

		policy.evaluate(input({ authorId: "d", messageId: "d-1" }), 101);
		expect(policy.stateSize).toBeLessThanOrEqual(2);
	});

	test("bounds unique tracked content per author", () => {
		const policy = new SpamPolicy({ maxTrackedContents: 3 });

		for (let index = 0; index < 20; index += 1) {
			policy.evaluate(input({ content: `unique-${index}`, messageId: `message-${index}` }), index);
		}

		expect(policy.trackedContentCount("user-1", "guild-1")).toBe(3);
	});

	test("uses the conservative default burst threshold", () => {
		const policy = new SpamPolicy();
		const base = input();

		for (let index = 0; index < 6; index += 1) {
			policy.evaluate({ ...base, messageId: `message-${index}` }, index);
		}
		expect(policy.evaluate({ ...base, messageId: "message-6" }, 6).signals).not.toContain("burst");
		expect(policy.evaluate({ ...base, messageId: "message-7" }, 7).signals).toContain("burst");
	});
});
