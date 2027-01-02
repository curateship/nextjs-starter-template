# What Task does

Task is a copy of the shell with nothing of its own yet. It was made from the
Custom Shell scaffold, and on 1 Jan 2027 every file in `apps/task` has a file
at the same path in `apps/shell`.

## What it has

Everything the shell gives every app, and no more:

- **Accounts:** register, sign in, the sign-in link, forgot and reset
  password, change email, and the account pages.
- **The signed-in side:** Home, Workspaces, the changelog, and Admin with the
  CRM, Automations and Settings.
- **Public pages:** the front page, Pricing, Search, the maintenance page and
  the not-found page.

The repo's `docs/` explains each of those, one copy for every app.

## What it does not have

- **No dashboard of its own.** There is no task list, board or record. Nothing
  in the left menu is Task's own.
- **No tables of its own.** `drizzle/` holds the shell's migrations only, up to
  `0125_custom_shell_app_broadcasts.sql`.
- **No answers in `src/app/`.** `options.ts` is the empty `{}` the shell ships,
  and `server-options.ts` and `open-endpoints.ts` are the shell's own copies.

## Where it runs

Its local port is 3025, from `local-apps.json` at the root of the repo. The
root `CLAUDE.md` says never to start a dev server, so use the one already on
that port.

## When Task gets its own work

- **Its screens and server code** go in new files, never in a file that also
  exists in `apps/shell`. An edited shell file conflicts on every later shell
  merge (`docs/shell/shell-and-apps.md`).
- **Its answers to the shell** go in `src/app/`, which `src/app/README.md`
  explains.
- **Its docs** go in this folder, one file per thing, with a line in
  `README.md`. Its tasks go in `workspace/tasks/`.
- **Each shell merge** gets a record here, as Note's and Course's
  `shell-integration.md` keep theirs.
