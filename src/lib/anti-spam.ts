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
	repeatWindowMs?: number;
	burstCount?: number;
	burstWindowMs?: number;
	windowMs?: number;
	maxAuthors?: number;
	maxTrackedContents?: number;
};

type AuthorState = {
	lastSeen: number;
	timestamps: number[];
	contents: Map<string, number[]>;
};

const DEFAULTS = {
	maxUserMentions: 5,
	maxRoleMentions: 3,
	repeatThreshold: 3,
	repeatWindowMs: 60_000,
	burstCount: 8,
	burstWindowMs: 10_000,
	windowMs: 60_000,
	maxAuthors: 10_000,
	maxTrackedContents: 64,
} as const;

const NO_SIGNALS: SpamDecision = { signals: [], action: "none" };

function normalizeContent(content: string): string {
	return content.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function pruneOlderThan(hits: number[], cutoff: number): void {
	let expired = 0;
	while (expired < hits.length && (hits[expired] as number) <= cutoff) {
		expired += 1;
	}
	if (expired > 0) {
		hits.splice(0, expired);
	}
}

export class SpamPolicy {
	private readonly options: Required<SpamPolicyOptions>;
	private readonly authors = new Map<string, AuthorState>();

	public constructor(options: SpamPolicyOptions = {}) {
		const repeatWindowMs = Math.max(
			1,
			options.repeatWindowMs ?? DEFAULTS.repeatWindowMs,
		);
		const burstWindowMs = Math.max(
			1,
			options.burstWindowMs ?? DEFAULTS.burstWindowMs,
		);
		this.options = {
			...DEFAULTS,
			...options,
			repeatWindowMs,
			burstWindowMs,
			burstCount: Math.max(1, options.burstCount ?? DEFAULTS.burstCount),
			windowMs: Math.max(
				60_000,
				options.windowMs ?? DEFAULTS.windowMs,
				repeatWindowMs,
				burstWindowMs,
			),
			maxAuthors: Math.max(1, options.maxAuthors ?? DEFAULTS.maxAuthors),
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

	public burstTimestampCount(authorId: string, guildId: string): number {
		return this.authors.get(`${guildId}:${authorId}`)?.timestamps.length ?? 0;
	}

	public evaluate(input: SpamPolicyInput, now = Date.now()): SpamDecision {
		if (input.isBot || input.isWebhook || input.isModerator) {
			return NO_SIGNALS;
		}

		this.expireAuthors(now);

		const key = `${input.guildId}:${input.authorId}`;
		const state = this.authors.get(key) ?? {
			lastSeen: now,
			timestamps: [],
			contents: new Map<string, number[]>(),
		};
		this.authors.delete(key);
		state.lastSeen = now;
		this.authors.set(key, state);

		const timestamps = state.timestamps;
		pruneOlderThan(timestamps, now - this.options.burstWindowMs);
		timestamps.push(now);
		if (timestamps.length > this.options.burstCount) {
			timestamps.splice(0, timestamps.length - this.options.burstCount);
		}

		const normalized = normalizeContent(input.content);
		let repeatCount = 0;
		if (normalized) {
			const hits = state.contents.get(normalized) ?? [];
			pruneOlderThan(hits, now - this.options.repeatWindowMs);
			state.contents.delete(normalized);
			while (state.contents.size >= this.options.maxTrackedContents) {
				const oldest = state.contents.keys().next().value;
				if (oldest === undefined) break;
				state.contents.delete(oldest);
			}
			hits.push(now);
			if (hits.length > this.options.repeatThreshold) {
				hits.splice(0, hits.length - this.options.repeatThreshold);
			}
			state.contents.set(normalized, hits);
			repeatCount = hits.length;
		}

		this.boundAuthors();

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
		if (repeatCount >= this.options.repeatThreshold) {
			signals.push("repeated-content");
		}
		if (timestamps.length >= this.options.burstCount) {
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

	private expireAuthors(now: number): void {
		for (const [key, state] of this.authors) {
			if (now - state.lastSeen < this.options.windowMs) return;
			this.authors.delete(key);
		}
	}

	private boundAuthors(): void {
		while (this.authors.size > this.options.maxAuthors) {
			const oldest = this.authors.keys().next().value;
			if (oldest === undefined) return;
			this.authors.delete(oldest);
		}
	}
}
