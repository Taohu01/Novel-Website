# Kafe-The'rah

A writing app for novels: chapters with a rich-text editor and autosave, characters,
a relationship map, notes and a free-form board, writing stats and a Trash.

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
backend/.data/db.json          all accounts, novels, chapters, characters, notes, the board, history
backend/.data/db.backup.json   copy of db.json taken each time the server starts
backend/.data/uploads/         uploaded pictures (covers, character portraits, pictures on the board)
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
- **Notes**: global notes or per-novel notes, pin, search. On `/notes` they are under "List"; a link to one note (`?note=<id>`) opens it there.
- **Board** (the default view of `/notes`): a free-form board, one per person.
  - On the page it is a small read-only picture of everything on it. Press it to open the board over the whole screen; Esc, the Close button or the browser's Back button close it.
  - Elements: sticky notes, plain text, shapes (rectangle, rounded, ellipse, diamond), frames (what sits inside a frame moves with it), pictures, and connectors with an optional arrow head and label.
  - Add with the tools (press a tool, then the board; press the tool twice to put it in the middle), or double-click the empty board for a sticky note. Pictures: the picture tool, drop files on the board, or paste.
  - Mouse: drag on the empty board to select, the wheel moves the view, Ctrl + wheel zooms, Space + drag or the middle or right button pans. Touch: one finger moves the view, two zoom.
  - Right-click (the Menu key or Shift+F10, or a finger held still) opens a menu for what is under it: copy, copy and paste style (colour and text size), paste at that spot, duplicate, delete, layer (to front, forward, backward, to back), align (one element within the frame it sits in; several to each other, three or more can be spread evenly), comment, lock, link, and alternative text for a picture. A connector's menu has its arrow heads and label; the empty board's has paste, a sticky note there, select all and fit everything. Text fields keep the browser's own menu.
  - A locked element cannot be moved, resized, edited, restyled, restacked or deleted until it is unlocked; it can still be selected, copied (the copy is not locked) and commented on. A link (http or https only) and a comment show as small marks on the element: the link opens in a new tab, the comment opens for reading and editing.
  - Keys: Del, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, Ctrl+C / X / V, Ctrl+D (duplicate), Ctrl+A, arrows (Shift for bigger steps), Enter or just typing to write in the selected element, Esc. Also Ctrl+Alt+C / Ctrl+Alt+V (copy and paste style), Ctrl+] and Ctrl+[ (forward, backward; with Alt all the way), Ctrl+Alt+N (comment), Alt+Shift+L (lock), Ctrl+K (link).
  - Saved as a whole with a revision number. If another tab saved in between, nothing is overwritten: you choose which copy to keep. Work that could not be saved is kept in the browser until it can be.
  - Limits: 500 elements, 500 connectors, 2,000 characters in one element, 1,000 in a comment, 300 in alternative text, 500 in a link. A picture deleted from the board stays in `uploads/`, like a replaced cover.
- **Home**: words today, day streak, last 30 days, continue writing.
- **Diary and money** (on the Notes page, under the notes):
  - Diary calendar: one short line a day, counted per month.
  - Budget: income minus housing and debt, split by percentage into monthly and daily amounts.
  - Net worth: assets by group with their shares, and sources of income. The figures are kept only in the database.
  - วิเคราะห์ (analysis): what the two tables add up to (left over, debt against income, monthly spending, months the cash lasts, cash against investments), and a model running on this computer that explains it in Thai and answers questions about it. See "AI analysis" below.
- **Trash**: deleted novels, chapters, characters and notes can be restored for 30 days, then they are removed for good.

## AI analysis (optional, free, on this computer)

The analysis panel on `/notes` works without any AI: every figure is worked out by plain code in `frontend/src/lib/money.js`.
To have the figures explained in Thai, and to ask questions about them, install [Ollama](https://ollama.com) and download a model once:

```
ollama run qwen3.5:9b-q4_K_M
```

Then press "ตรวจอีกครั้ง" on the panel. Any chat model installed in Ollama can be picked there.

- The browser only talks to this app's backend; the backend talks to Ollama at `OLLAMA_URL` (default `http://127.0.0.1:11434`, set in `backend/.env`).
- The model is given finished figures and asked to explain them. It is told not to do sums, and its reasoning text is never shown.
- The chat under the explanation sends each question with the figures as they are at that moment, plus the last few exchanges (older ones are left out to fit a small model). There the model may work out a new number, but is told to show its working; small models get arithmetic wrong, so check it.
- The conversation is not stored on the server. The browser keeps it for the open tab only (`sessionStorage`); "ล้างแชท" or closing the tab removes it.
- With the default address nothing leaves this computer. If `OLLAMA_URL` points at another machine, or a cloud model is picked, the panel says so instead.
- `OLLAMA_TIMEOUT_SECONDS` (default 120) is how long Ollama may stay silent before the request is given up. Loading a model for the first time is slow.
- The answer can be wrong and is not investment advice.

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
  routes/                auth, novels, chapters, characters, relations, notes, board, diary, money, analysis, trash, stats, media
backend/test/            end-to-end API tests (npm test); fake-ollama.js stands in for Ollama; the board's and the money
                         panel's own logic (frontend/src/lib) is tested from here too
frontend/src/
  lib/                   api client, auth, autosave hook, formatting; board.js is the board's logic and limits
  components/            layout, editor, shared UI
  components/board/      the board: Board.jsx (loading, saving, the small view), BoardEditor.jsx (full screen), ElementNode.jsx,
                         BoardMenu.jsx and menus.js (the right-click menu), BoardPopover.jsx (link, comment, alternative text)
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
| GET / PUT | `/api/money` | the budget and net worth tables, read and saved as one document |
| GET | `/api/board` | the board: `{ rev, elements, connectors }` (`rev` 0 and empty before the first save) |
| PUT | `/api/board` | save the whole board `{ rev, elements, connectors }` -> `{ rev }`; `rev` must be the one it was loaded with, otherwise 409 `{ error, rev }` and nothing changes |
| GET | `/api/analysis/status` | is Ollama running, which models it has, and whether the figures stay on this computer |
| POST | `/api/analysis/explain` | `{ model, facts }` -> the explanation, streamed as one JSON object per line (`start`, `thinking`, `text`, `done`, `error`) |
| GET | `/api/trash` | what is in the Trash |
| POST | `/api/trash/:type/:id/restore` | restore (`type` = novel, chapter, character, note) |
| DELETE | `/api/trash/:type/:id` · `/api/trash` | delete one / empty the Trash |
| GET | `/api/stats` | words today, streak, last 30 days, totals, recent chapters |
| POST | `/api/media/upload` | multipart `file` (image, max 5 MB) -> `{ url }` |

## Tests

```
cd backend && npm test
```

The tests start their own servers (ports 4196 to 4199) with temporary data folders, so they never touch your real data.
The analysis tests use a stand-in for Ollama, so no model needs to be installed.
They cover both modes: no sign-in, and accounts switched on.

## Switching to online services later

Each one switches on by itself when its keys are in the `.env` files (copy the `.env.example` files):

- **Supabase Auth**: sign-in is switched on and moves to Supabase, which adds Google sign-in. Local accounts are then turned off. The writing itself still lives in `db.json`.
- **Cloudinary**: new uploads go to Cloudinary. Pictures that were already uploaded keep working from `.data/uploads`.

Moving the novels themselves into a hosted database (Supabase Postgres) is a later step. Every read and write goes
through `backend/src/lib/db.js`, so that is the one file to replace.
