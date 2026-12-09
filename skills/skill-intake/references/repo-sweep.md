# Sweeping a change across all his repos

For harness work that touches every repo at once: installing or replacing a git hook, archiving branches a
retired team left, removing stray checkout folders, moving where a repository's `.git` lives. Run it only
after his yes (harness-audit step 7). Each step has a check; a sweep without the after-check is not done.

## 1. Find every repo with a path-safe search

Search with Python (`glob.glob(root + "/**/.git/hooks/pre-commit", recursive=True)`, skip `node_modules`)
or `find ... -print0 | xargs -0`. Never loop over `$(find ...)`: it splits on spaces, so repos such as
"My Old Project" drop out silently and the sweep reports a count that looks complete.
Search `~/Desktop` and `~/Documents`; studio repos are not the only ones.

## 2. Back up before touching anything

- Hooks: `cp -R "$(git -C <repo> rev-parse --path-format=absolute --git-common-dir)/hooks" <backup>/<name>.hooks`.
  Use the common dir: linked worktrees share one hooks folder.
- Refs and history: `git -C <repo> bundle create <backup>/<name>.bundle --all`, then
  `git bundle verify` it. Stop the sweep if a bundle fails to verify.
- Backups go in the engineering-god profile's `backups/<what>-<date>/`. Keep them until he has seen the
  affected projects working, then clear them on his word. Say their size in the report.

## 3. Snapshot every ref

`git for-each-ref --format='%(objectname) %(refname)' refs/heads` per repo, saved in memory or a file,
before any change. Also list worktrees (`git worktree list --porcelain`) with their dirty-file count and
any ignored files that are not build output (`git status --ignored --porcelain`; an `.env.local` there
means the folder holds secrets).

## 4. Change through a script with a dry mode

Write the moves as one bash script (`MODE=${1:-dry}`; each command echoed, run only under `apply`, failures
logged and reported, not fatal). Read the dry run, then apply. Rules for the moves:

- A branch that may hold work is never just deleted: `git tag archive/<branch> <branch>`, then
  `git branch -D <branch>`.
- The branch holding current unshipped work is renamed `feature/<name>` or `fix/<name>` after the work it
  holds (his rule since 10 Nov 2026: main, then `feature/` or `fix/`, then the name); never a retired prefix.
- Remove a worktree only when it is clean (`git worktree remove`, never `--force`), then
  `git worktree prune`. A worktree with uncommitted changes, unique work or secret files is listed for
  his call, never removed.
- Hooks: install the current main guard with `sh ~/.agents/tools/main-guard/install.sh <repo>`, then
  `cmp` each installed hook against `~/.agents/tools/main-guard/` to prove it landed.

## 5. Account for every ref afterwards

For each ref in the snapshot, one of these must hold at the same commit: still there, renamed (the new name
points to the old SHA), or tagged `archive/<branch>`. Report "N of N refs kept, renamed or tagged". Then
recount the leftovers with a second, independent search (for example, no old hook text left anywhere
under `~/Desktop`). A count from the method that did the sweep is not proof the sweep was complete.

## Moving where a repository lives

When the active project is a linked worktree of a repository that sits in an archive folder, deleting the
archive breaks the active project. Move the repository into the active project and make the archives its
linked worktrees:

1. Rehearse the exact commands on a copy of the same layout (`cp -cR`, APFS clone) first.
2. Before and after, record branches, each worktree's HEAD, dirty counts, every ref and `git stash list`;
   all must be identical.
3. Then `git fsck --connectivity-only` (only dangling objects are acceptable), `git worktree repair` and
   `git worktree prune -n` (both should find nothing).
4. Update any README in the archive folder that describes the layout.

## Report

If an earlier report claimed a count the recount disproves, open with the correction: what was claimed,
the real number, why it was missed, and what is fixed now.
