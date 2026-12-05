# Local Content works on live

Local Content (port 3029) uses the live database and live's file storage.
What shows locally is what is live, and every edit, delete and upload made
locally happens on live. Tyler picked this on 5 Dec 2026 ("Connect, but
safely"), after a local copy of the database left live's videos unplayable,
because the copy had the records and not the files.

## What is set up

In `.env.local`, with the local values kept in `.env.local.before-live`:

- **The live database**, `content` on server1 at public port 54390. Coolify
  opened that port on 5 Dec 2026. Before that the database was reachable only
  inside server1.
- **Live's file storage**, the R2 bucket live uses, so files are read from
  where live keeps them, and a local upload is a live upload.
- **Live's secret key** (`CUSTOM_SHELL_SECRET_ENCRYPTION_KEY`), so stored AI
  keys, account logins and settings read correctly, and anything saved
  locally can be read by live.
- **`CUSTOM_SHELL_DATABASE_IS_LIVE=1`**, the shell's switch that keeps
  `db:setup` and the background loop off live (`docs/local-enviroment.md`,
  "Working on the live database").

## What to keep in mind

- **The live admin password is the live one.** Local sign-in uses live's
  accounts.
- **This worktree's code can be ahead of live's.** A screen that is built
  locally but not yet deployed still writes to live, in the shape the new
  code expects.
- **Migrations wait for the deploy.** A new migration file in the worktree is
  not run on live by starting the local server; the deploy runs it. Until
  then, local code that needs it fails on live data.
- **Background work is the live worker's.** Locally, nothing ticks: a render,
  an AI clip or a scheduled post started from the local screen is picked up
  by the live worker.

## Going back to a local database

Put `.env.local.before-live` back as `.env.local` and restart the dev server.
The local database is still in the `content-postgres-1` container. It holds
the copy of live taken on 5 Dec 2026. The local data from before that copy is
the database `content_before_live_copy` in the same container.
