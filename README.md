# Suwon Lingo

Study English from passages you choose. Add a text, tap any word for its meaning, origin,
synonyms and antonyms, then rebuild each sentence from shuffled pieces until it stays.

## How studying works

1. **Add a passage.** The text is split into sentences on the server and stored with them in
   one transaction. The form previews the split before you save. Pasted text is rewritten with
   one sentence per line, so the split can be read and corrected in the text itself; every line
   is then shown as its own paragraph. The checkbox under the text turns this off, and the
   choice is remembered in the browser.

   **Edit passage** in the passage's menu opens the same form with the stored title and text.
   Saving splits the text again. A sentence whose text did not change keeps its progress, a new
   or changed one starts unrebuilt, and saved words stay in the vocabulary.
2. **Read and tap.** Every word is tappable. Its card shows pronunciation, definitions, Korean
   equivalents where the dictionary has them, the word's origin, synonyms and antonyms. Inflected
   forms resolve to their base word ("running" opens "run"). Opening a card saves
   nothing: press **Save word** to keep the word in your vocabulary with the sentence it came
   from. Saved words stay marked in the text, and pressing **Saved** removes them again.
   The card also connects the word to others, to learn several from one:
   - **Used with** lists the words it commonly sits next to ("gather information",
     "impregnable fortress").
   - **Word family** shows the root it comes from with other everyday words from that root
     ("gather", "together" and "good" share one), words built from it, and relatives.

   **Match pairs** on the vocabulary page turns the partners into an exercise: saved words on
   one side, one partner each on the other.
3. **Rebuild each sentence.** Practice goes through the passage one sentence at a time. Each
   sentence is rebuilt from shuffled pieces, with the previous sentence as the cue.
   - **Previous** and **Next** (or the arrow keys) move between sentences freely.
   - **Redo this sentence** clears the board and shuffles the pieces again.
   - **Start over** clears the progress of the whole passage and returns to the first sentence.
   - **Show answer** reveals the sentence without counting it as rebuilt.
   - Pieces can be single words or phrases of up to three words.

   A sentence counts as rebuilt once it has been arranged correctly. The library shows how many
   sentences of each passage are rebuilt, and practice resumes at the first one that is not.
4. **Share a passage.** **Share** on a passage page creates a link to it. Anyone who has the
   link can read the passage without an account, and a signed-in reader can add a copy to their
   own library with **Add to my library**. A copy keeps the sentence split and starts with no
   progress. Only the title and the text are shared, never your saved words or your progress.
   **Stop sharing** turns the link off: it stops working, copies that were already added stay
   where they are, and sharing the passage again creates a different link. Edits to a shared
   passage show on its link; copies that were already added do not change.

Listening uses the browser's built-in speech synthesis, so no audio leaves the device.

## Languages

The interface is available in English and Korean. The first visit follows the browser's
language; the choice made on the sign-in page or in the account menu is kept in a cookie.
Interface text lives in `src/lib/i18n/messages.ts`: `en` defines the keys and every other
language must provide the same ones. Passages and dictionary entries are study material and are
shown as they are.

## Stack

- [TanStack Start](https://tanstack.com/start) (React 19, Vite, file-based routing, server functions)
- [Supabase](https://supabase.com) for Postgres and OAuth sign-in
- [shadcn/ui](https://ui.shadcn.com) on Radix, Tailwind CSS 4
- Word data from [freedictionaryapi.com](https://freedictionaryapi.com) and the
  [Wiktionary](https://en.wiktionary.org) API (content is CC BY-SA), and common word partners
  and word frequencies from [Datamuse](https://www.datamuse.com/api/). All three are free and
  need no key. Only the word being looked up is sent to them.

## Privacy model

- Supabase is only reached from the server. The browser never receives a Supabase key or token;
  the session lives in HTTP-only cookies.
- Every table has row level security with owner-only policies, the `anon` role has no access
  to any table, and every server function checks the session before touching data.
- The one exception is a passage its owner shared. A share link carries a random token, and the
  database function `get_shared_passage` returns the title and text of the passage with that
  token to whoever asks, signed in or not. It is the only thing `anon` may call. A passage has
  no token until its owner creates a link, and loses it when they stop sharing.
- Sign-in is OAuth only, through Discord or Google. The providers are listed in
  `src/lib/auth-providers.ts`.

## Setup

Requirements: pnpm, and Docker for the local Supabase stack. pnpm downloads the Node version
pinned in `package.json` on its own.

```bash
pnpm install
cp .env.example .env
```

### 1. Discord application

1. Create an application at <https://discord.com/developers/applications>.
2. Under **OAuth2**, copy the client ID and client secret.
3. Add a redirect URL: `http://127.0.0.1:54321/auth/v1/callback` for local development, and
   `https://<project-ref>.supabase.co/auth/v1/callback` for a hosted project.

### 2a. Local Supabase

```bash
cp supabase/.env.example supabase/.env   # fill in the Discord client ID and secret
pnpm db:start                            # starts the stack and applies the migrations
pnpm exec supabase status                # prints the API URL and the publishable key
```

Put the URL and the publishable key into `.env`.

### 2b. Hosted Supabase

```bash
pnpm exec supabase login
pnpm exec supabase link --project-ref <project-ref>
pnpm db:push                             # applies supabase/migrations to the project
```

In the dashboard:

- **Authentication > Sign In / Providers**: enable Discord with the client ID and secret, and
  disable the Email provider.
- **Authentication > URL Configuration**: set the site URL to the app's origin and add
  `<origin>/auth/callback` to the redirect URLs.

Put the project URL and the publishable key into `.env`. Never use the secret key here.

### 3. Run

```bash
pnpm dev        # http://localhost:3000
```

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Development server on port 3000 |
| `pnpm build` / `pnpm preview` | Production build and local preview |
| `pnpm check` | Biome lint and format check |
| `pnpm typecheck` | TypeScript |
| `pnpm db:start` / `pnpm db:stop` | Local Supabase stack |
| `pnpm db:new <name>` | Create a new migration file |
| `pnpm db:reset` | Rebuild the local database from the migrations |
| `pnpm db:push` | Apply pending migrations to the linked project |

## Project layout

```
src/
  routes/            pages: login, auth callback, shared passages under share, and the
                     signed-in area under _app
  functions/         server functions (auth, passages, sharing, study, vocabulary)
  server/            server-only code: Supabase client, auth middleware, dictionary lookup
  components/        app shell, passage form and reader, word card, sentence quiz, share dialog,
                     shadcn/ui
  lib/               shared text logic (sentence splitting, tiles), types, interface text (i18n)
supabase/
  migrations/        database schema, row level security and functions
  config.jsonc       local stack and auth provider configuration
```

## Adding or removing a sign-in provider

1. Create OAuth credentials with the provider and add the Supabase callback URL
   (`https://<project-ref>.supabase.co/auth/v1/callback`) to them.
2. Enable the provider in the Supabase dashboard. For the local stack, set
   `auth.external.<provider>.enabled` in `supabase/config.jsonc` and add the credentials to
   `supabase/.env`.
3. Set the provider's `enabled` flag in `src/lib/auth-providers.ts`. A provider that is listed
   but not enabled shows as an inactive button.
