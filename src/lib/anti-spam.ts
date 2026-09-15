export type SpamSignal =
	| "everyone"
	| "mass-mentions"
	| "repeated-content"
	| "burst";

export type SpamAction = "none" | "delete" | "timeout";

export type SpamPolicyInput = {
	messageId: string;
	guildId: string;
	authorId: string;
	content: string;
	everyoneMention: boolean;
	userMentionCount: number;
	roleMentionCount: number;
	isBot: boolean;
	isWebhook: boolean;
	isModerator: boolean;
};

export type SpamDecision = {
	signals: SpamSignal[];
	action: SpamAction;
};

export type SpamPolicyOptions = {
	maxUserMentions?: number;
	maxRoleMentions?: number;
	repeatThreshold?: number;
	burstCount?: number;
	burstWindowMs?: number;
	windowMs?: number;
	maxAuthors?: number;
	maxTrackedContents?: number;
};

type AuthorState = {
	lastSeen: number;
	timestamps: number[];
	contents: Map<string, number>;
};

const DEFAULTS = {
	maxUserMentions: 5,
	maxRoleMentions: 3,
	repeatThreshold: 3,
	burstCount: 8,
	burstWindowMs: 10_000,
	windowMs: 60_000,
	maxAuthors: 10_000,
	maxTrackedContents: 64,
} as const;

function normalizeContent(content: string): string {
	return content.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export class SpamPolicy {
	private readonly options: Required<SpamPolicyOptions>;
	private readonly authors = new Map<string, AuthorState>();

	private stateKey(input: Pick<SpamPolicyInput, "guildId" | "authorId">): string {
		return `${input.guildId}:${input.authorId}`;
	}

	public constructor(options: SpamPolicyOptions = {}) {
		this.options = {
			...DEFAULTS,
			...options,
			maxTrackedContents: Math.max(
				1,
				options.maxTrackedContents ?? DEFAULTS.maxTrackedContents,
			),
		};
	}

	public get stateSize(): number {
		return this.authors.size;
	}

	public trackedContentCount(authorId: string, guildId: string): number {
		return this.authors.get(`${guildId}:${authorId}`)?.contents.size ?? 0;
	}

	public evaluate(input: SpamPolicyInput, now = Date.now()): SpamDecision {
		if (input.isBot || input.isWebhook || input.isModerator) {
			return { signals: [], action: "none" };
		}

		this.expire(now);
		const key = this.stateKey(input);
		const state = this.authors.get(key) ?? {
			lastSeen: now,
			timestamps: [],
			contents: new Map<string, number>(),
		};
		state.lastSeen = now;
		state.timestamps = state.timestamps.filter(
			(timestamp) => now - timestamp < this.options.burstWindowMs,
		);
		state.timestamps.push(now);
		const normalized = normalizeContent(input.content);
		const previousCount = normalized ? (state.contents.get(normalized) ?? 0) : 0;
		if (normalized) {
			if (!state.contents.has(normalized)) {
				while (state.contents.size >= this.options.maxTrackedContents) {
					const oldestContent = state.contents.keys().next().value;
					if (oldestContent === undefined) break;
					state.contents.delete(oldestContent);
				}
			}
			state.contents.set(normalized, previousCount + 1);
		}
		this.authors.set(key, state);
		this.boundState();

		const signals: SpamSignal[] = [];
		if (input.everyoneMention) {
			signals.push("everyone");
		}
		if (
			input.userMentionCount >= this.options.maxUserMentions ||
			input.roleMentionCount >= this.options.maxRoleMentions
		) {
			signals.push("mass-mentions");
		}
		if (previousCount + 1 >= this.options.repeatThreshold) {
			signals.push("repeated-content");
		}
		if (state.timestamps.length >= this.options.burstCount) {
			signals.push("burst");
		}

		return {
			signals,
			action:
				signals.includes("everyone") || signals.includes("mass-mentions")
					? "timeout"
					: signals.length > 0
						? "delete"
						: "none",
		};
	}

	private expire(now: number): void {
		for (const [key, state] of this.authors) {
			if (now - state.lastSeen >= this.options.windowMs) {
				this.authors.delete(key);
			}
		}
	}

	private boundState(): void {
		while (this.authors.size > this.options.maxAuthors) {
			const oldest = this.authors.keys().next().value;
			if (oldest === undefined) return;
			this.authors.delete(oldest);
		}
	}
}
