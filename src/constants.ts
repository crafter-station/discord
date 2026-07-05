// ─── Static server constants ──────────────────────────────────────────────
// Channel/role IDs for Crafter Station. Kept in one place so handlers read
// intent, not magic numbers.

export const BRAND = 0xf5c518;

export const CHANNELS = {
	welcome: "1205672636642758690",
	rules: "1521692529081450658",
	intro: "1521692535985279136",
	getRoles: "1521692532671647907",
	announcements: "1367228147124277330",
	general: "1367229418816405534",
	vitrina: "1521692541538275430",
	githubFeed: "1521743706573508740",
	starboard: "1521743708482043916",
	herramientasIa: "1523181356786389034",
} as const;

// ─── Starboard ────────────────────────────────────────────────────────────
export const STARBOARD = {
	emoji: "⭐",
	threshold: 3,
} as const;
