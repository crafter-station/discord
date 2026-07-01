import {
	EmbedBuilder,
	type MessageReaction,
	type PartialMessageReaction,
	type TextChannel,
} from "discord.js";
import { BRAND, CHANNELS, STARBOARD } from "../constants";

// ─── Starboard ────────────────────────────────────────────────────────────
// When a message crosses the ⭐ threshold, repost it to ✨・destacados.
// Dedup is in-memory: a redeploy could re-post an already-featured message if
// it gains another ⭐ afterwards. Fine for now; swap for a store to persist.

const featured = new Set<string>();

export async function onStarboard(
	reaction: MessageReaction | PartialMessageReaction,
): Promise<void> {
	try {
		if (reaction.emoji.name !== STARBOARD.emoji) return;
		if (reaction.partial) await reaction.fetch();

		const message = reaction.message;
		// Never feature the starboard's own posts, and skip if already featured.
		if (message.channelId === CHANNELS.starboard) return;
		if (featured.has(message.id)) return;
		if ((reaction.count ?? 0) < STARBOARD.threshold) return;

		if (message.partial) await message.fetch();
		featured.add(message.id);

		const board = (await message.client.channels.fetch(
			CHANNELS.starboard,
		)) as TextChannel | null;
		if (!board?.isTextBased()) return;

		const author = message.author;
		const embed = new EmbedBuilder()
			.setColor(BRAND)
			.setDescription(message.content || "*(sin texto)*")
			.setFooter({ text: `#${(message.channel as TextChannel).name}` })
			.setTimestamp(message.createdAt);
		if (author) {
			embed.setAuthor({
				name: author.username,
				iconURL: author.displayAvatarURL(),
			});
		}
		const image = message.attachments.find((a) =>
			a.contentType?.startsWith("image/"),
		);
		if (image) embed.setImage(image.url);

		await board.send({
			content: `${STARBOARD.emoji} **${reaction.count}** · [ir al mensaje](${message.url})`,
			embeds: [embed],
		});
		console.log(`[starboard] featured ${message.id} (${reaction.count} ⭐)`);
	} catch (cause) {
		console.error("[starboard] failed:", cause);
	}
}
