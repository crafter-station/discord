# Crafternauta 🛠️

The Crafter Station community bot. A small, always-on **Gateway** bot (discord.js + Bun) that:

- 👋 Welcomes new members in `👋・bienvenida`
- 🎭 Assigns self-service **reaction roles** from the pinned `🎭・roles` message
- 🏓 Serves slash commands (`/ping`)

Spanish-first (LATAM).

## Stack

Bun · TypeScript · discord.js v14 · tsdown · Docker · Railway

## Structure

```
src/
  index.ts              # entry — Gateway client + intents
  env.ts                # zod-validated environment
  constants.ts          # channel IDs, brand color
  config.ts             # loads reaction-roles.json
  commands/             # slash commands (one file each) + registry
  handlers/             # Gateway event handlers (one file each)
  lib/embeds.ts         # pure, reusable embed builders
  scripts/
    register-commands.ts  # publish slash commands (run manually)
reaction-roles.json     # emoji → role map for the get-roles message
```

## Local development

```bash
bun install
bun run register   # publish slash commands to the guild (one-time / on change)
bun run dev        # start with hot reload
```

Requires a `.env` (see `.env.example`).

## ⚠️ Required Discord settings

1. **Gateway intents** — Developer Portal → your app → **Bot** → enable these
   intents, then keep the matching intents in `src/index.ts`:
   - **Server Members Intent** (privileged; welcome-on-join).
   - **Message Content Intent** (privileged; anti-spam content and parsed mentions).
   - `Guilds`, `Guild Messages`, and `Guild Message Reactions` are non-privileged
     intents required by the bot's Gateway events.
2. **Minimum bot permissions** — grant **View Channel**, **Send Messages**,
   **Manage Messages** (anti-spam deletion), **Moderate Members** (short severe-
   signal timeout), and **Manage Roles** (reaction roles). The bot's role must
   sit above the self-assign roles in the hierarchy.

### Anti-spam behavior and limitations

The anti-spam handler ignores bots, webhooks, and members with administrator,
manage-messages, or moderate-members privileges, whether those come from the
guild or only from the message's channel or thread. It deletes messages matching
`@everyone`/`@here`, mass mention thresholds, repeated identical content, or a
configurable rapid-fire burst. Only parsed everyone/mass mentions attempt a
short timeout when the member is moderatable; deletion does not depend on
timeout success. It never
bans users or posts a public reply per violation.

The limiter is process-local, bounded, and expires inactive state. Restarting
the bot resets it, and multiple bot instances do not share rate-limit state.
Legitimate announcements or active conversations can trigger conservative
thresholds; tune the policy before relying on it for high-volume channels. Set
these positive integer environment variables to tune it operationally:
`ANTI_SPAM_BURST_COUNT` (8), `ANTI_SPAM_BURST_WINDOW_MS` (10000),
`ANTI_SPAM_REPEAT_THRESHOLD` (3),
`ANTI_SPAM_MAX_USER_MENTIONS` (5), and `ANTI_SPAM_MAX_ROLE_MENTIONS` (3).

## Deploy (Railway)

Deployed as an always-on service (not serverless — a bot must hold its Gateway
connection 24/7). Set the env vars from `.env.example` in the Railway service,
then deploy. The `Dockerfile` builds and runs `dist/index.mjs`.
