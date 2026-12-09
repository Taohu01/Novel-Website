# Novel Studio

A writing app for novels: chapters with a rich-text editor and autosave, characters,
a relationship map, notes, writing stats and a Trash.

| Layer | Choice |
| --- | --- |
| Frontend | React 19 + Vite, Tailwind CSS v4, React Router, TipTap editor, React Flow (JavaScript) |
| Backend | Node.js + Express 5 (JavaScript), REST under `/api` |
| Database | **Local JSON file** on this computer: `backend/.data/db.json` |
| Accounts | **None for now**: no sign-in, one owner. Local email + password with `REQUIRE_LOGIN=true`, or Supabase Auth once configured |
| Images | `backend/.data/uploads/` — or Cloudinary once configured |

## Run

Double-click `start.bat`, or:

```
cd backend  && npm run dev     # terminal 1 -> http://localhost:4000
cd frontend && npm run dev     # terminal 2 -> http://localhost:5173
```

Open http://localhost:5173 and start writing. There is no sign-in yet. Everything you write stays on this computer.

## Sign-in (off for now)

By default there are no accounts: everything belongs to one built-in owner ("Writer").
Because anyone who could reach the API would see everything, the backend then only accepts
connections from this computer (`127.0.0.1`). Other devices on your network cannot open it.

To turn accounts on, add `REQUIRE_LOGIN=true` to `backend/.env` and restart the backend.
The sign-up and sign-in pages then work, and the server listens on the network again.
Work written without sign-in stays with the built-in owner; it is not moved into a new account.

## Where the data lives

```
backend/.data/db.json          all accounts, novels, chapters, characters, notes, history
backend/.data/db.backup.json   copy of db.json taken each time the server starts
backend/.data/uploads/         uploaded pictures (covers, character portraits)
```

- To back up: stop the backend and copy the whole `backend/.data` folder.
- To keep the data somewhere else, set `DATA_DIR` in `backend/.env`.
- Writes are atomic: the file is written to a temp file and renamed, so a crash cannot leave half a file.
- If `db.json` is ever damaged, the server refuses to start instead of overwriting it. Restore it from `db.backup.json`.
- Passwords are stored as salted scrypt hashes. Sign-in tokens are stored only as SHA-256 hashes and last 30 days.

## Features

- **Novels**: title, genre, description, cover image.
- **Chapters**:
  - Order, status (planned / drafting / revising / done), search and filter.
  - Editor: autosave, word count that understands Thai, focus mode (Esc), Ctrl+S.
- **Version history**: a snapshot every 10 minutes while writing, plus manual "Save version". Preview or restore any of the last 50; restoring keeps a "Before restore" copy.
- **Characters**: picture, role, one-line summary, and profile fields you can add, rename and reorder.
- **Relationships**: a map of characters. Drag nodes around. Connect two characters by dragging between their dots or with the form. Click a line to rename it or remove it.
- **Notes**: global notes or per-novel notes, pin, search.
- **Home**: words today, day streak, last 30 days, continue writing.
- **Trash**: deleted novels, chapters, characters and notes can be restored for 30 days, then they are removed for good.

## Layout

```
backend/src/
  server.js              middleware, route mounting, error handler
  lib/db.js              the local JSON database
  lib/access.js          "is this mine?" checks (404 for anything that is not)
  lib/purge.js           permanent deletion + 30-day Trash cleanup
  lib/words.js           word counting (Intl.Segmenter, works for Thai)
  lib/writing.js         daily word log and streak
  middleware/auth.js     local sessions or Supabase tokens
  routes/                auth, novels, chapters, characters, relations, notes, trash, stats, media
backend/test/api.test.js end-to-end API tests (npm test)
frontend/src/
  lib/                   api client, auth, autosave hook, formatting
  components/            layout, editor, shared UI
  pages/                 one file per screen
```

## REST API

With sign-in off, no token is needed. With sign-in on, all routes except `/api/health` and sign-in/sign-up need
`Authorization: Bearer <token>`, and you only ever see your own data (anything else returns 404).

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | liveness, plus which auth (`none`, `local`, `supabase`) and storage are active |
| POST | `/api/auth/register` · `/login` · `/logout` | local accounts `{ email, password, name? }` -> `{ token, user }` |
| GET / PATCH | `/api/auth/me` | current user / change `{ name }` |
| GET / POST | `/api/novels` | list (most recently worked on first) / create |
| GET / PATCH / DELETE | `/api/novels/:id` | read / edit / move to Trash |
| GET / POST | `/api/novels/:id/chapters` | list / add |
| POST | `/api/novels/:id/chapters/reorder` | `{ ids: [...] }` |
| GET / PATCH / DELETE | `/api/chapters/:id` | read / edit `{ title, status, content }` / move to Trash |
| GET / POST | `/api/chapters/:id/versions` | history / save a version |
| GET | `/api/chapters/:id/versions/:versionId` | one version with its text |
| POST | `/api/chapters/:id/versions/:versionId/restore` | restore it |
| GET / POST | `/api/novels/:id/characters` | list / add |
| GET / PATCH / DELETE | `/api/characters/:id` | read / edit / move to Trash |
| GET / POST | `/api/novels/:id/relations` | list / connect `{ fromId, toId, label }` |
| PATCH / DELETE | `/api/relations/:id` | rename / remove |
| GET / POST | `/api/notes` | list (`?novelId=` to filter) / add |
| GET / PATCH / DELETE | `/api/notes/:id` | read / edit / move to Trash |
| GET | `/api/trash` | what is in the Trash |
| POST | `/api/trash/:type/:id/restore` | restore (`type` = novel, chapter, character, note) |
| DELETE | `/api/trash/:type/:id` · `/api/trash` | delete one / empty the Trash |
| GET | `/api/stats` | words today, streak, last 30 days, totals, recent chapters |
| POST | `/api/media/upload` | multipart `file` (image, max 5 MB) -> `{ url }` |

## Tests

```
cd backend && npm test
```

The tests start their own servers (ports 4198 and 4199) with temporary data folders, so they never touch your real data.
They cover both modes: no sign-in, and accounts switched on.

## Switching to online services later

Each one switches on by itself when its keys are in the `.env` files (copy the `.env.example` files):

- **Supabase Auth**: sign-in is switched on and moves to Supabase, which adds Google sign-in. Local accounts are then turned off. The writing itself still lives in `db.json`.
- **Cloudinary**: new uploads go to Cloudinary. Pictures that were already uploaded keep working from `.data/uploads`.

Moving the novels themselves into a hosted database (Supabase Postgres) is a later step. Every read and write goes
through `backend/src/lib/db.js`, so that is the one file to replace.
