# Purging a retired agent system from every store

For when he orders a system (a bot, a teaching setup, a retired team) removed "all of it", clean slate. A
purge deletes; it does not archive, and it takes no backup of the purged content (the backup is the thing
being purged). His own project code and records of other work stay. Run the inventory before any delete.

## 1. Inventory the whole lineage

1. Name every version, not just the latest. Rebuilds rename the system; read each version's README and
   design notes for the predecessor it replaced, and add each old name to the search.
2. Search with the system's distinctive phrases (its rule names, file names, plugin and profile names, every
   version name), never generic words: `rg -l -i --hidden -g '!**/node_modules/**' -g '!**/.git/**'
   -g '!*.db*' -g '!**/hermes-agent/**' -e '<term>' ... ~/.hermes ~/.agents ~/.claude ~/Desktop ~/.t3
   ~/.local/bin ~/.config`, plus `find ~ -maxdepth 4 -type d -iname '*<name>*' -not -path '*/Library/*'`.
3. Query the databases separately (the `rg` pass skips them): Hermes `state.db` of every profile (FTS on
   `messages_fts`, then titles and first user messages), claude-mem's `project` column, `.usage.json`.
4. Classify every hit before deleting anything:
   - **Owned**: exists only for the system. Delete whole.
   - **Mixed**: a backup archive, config, history file or database that also holds other work. Remove only
     the system's entries.
   - **Mention only**: other work that names it in passing (team docs, transcripts of other projects).
     Leave it and report the count. For a transcript, count system terms against other-project terms; two
     mentions inside hundreds of lines about another project is mention-only.

## 2. Where it hides, and how to remove it

| Store | Remove with |
|---|---|
| Hermes profile | `hermes profile delete NAME -y` (removes its state.db, SOUL, skills, plugins) |
| Plugin in another profile | `hermes plugins disable NAME`, delete the dir, then `hermes config set plugins.disabled '[]'` (disable moves the name into the disabled list). Agent file tools refuse `config.yaml`; use `hermes config set`. The running gateway keeps the hook until he restarts Hermes: do not restart it from a session the gateway serves. |
| Launcher | `~/.local/bin/<name>` |
| Skills | `~/.agents/skills/<x>`, `~/.claude/skills/<x>` (symlinks), profile `skills/`, claude.ai synced skills in `~/.claude/skills/synced/<org>_<acct>/<x>`: these re-download from claude.ai, so deleting there is his step |
| Skill telemetry and versions | keys in `~/.hermes/skills/.usage.json`, lines in `~/.hermes/skills/.curator_ledger.jsonl` by `"skill"`, pre-patch copies in `~/.hermes/.curator_backups/blobs/` (find by frontmatter `name: <x>` or a distinctive header) |
| Hooks and tools | `~/.hermes/agent-hooks/<x>.py`; lists naming it in `~/.hermes/tools/*` |
| Backups | owned dirs and files in `~/.hermes/backups/`; inside archives `tar -czf a.new --exclude '<path>' @a && mv a.new a`, including symlink entries such as `profiles/<p>/skills/<x>`, then `tar -tzf a \| grep -c` must be 0 |
| Hermes chats | `hermes sessions delete -y <id>` for sessions about the system only; the current session is his to delete afterwards |
| Memory | the memory tool, remove the entry |
| Claude Code transcripts | `~/.claude/projects/<encoded-path>/`, its `-private-tmp-claude-...` probe dirs, and memory files in a mixed project's `memory/` (delete the file and its `MEMORY.md` line) |
| Claude Code prompt history | `~/.claude/history.jsonl`: rewrite in Python, dropping lines whose `project` is a system path |
| Claude Code jobs | `~/.claude/jobs/<id>/` whose `state.json` `cwd` is a system path |
| Claude Code settings | `autoMode.environment` entries naming the system's repo in `~/.claude/settings.json`: edit with Python `json`, then reparse |
| claude-mem | in `~/.claude-mem/claude-mem.db`, one transaction: `DELETE` from `user_prompts` (by `content_session_id` of the project's `sdk_sessions`), `session_summaries`, `observations`, `sdk_sessions` where `project=<name>`; FTS triggers update the indexes |
| T3 Code | `~/.t3/scratch/<thread-slug>/`; the thread in the app sidebar is his step |
| Git repos | delete the folder in the working tree and report it as uncommitted; history keeps it. Never commit or push without asking |
| Cloud | GitHub repo (`gh repo delete` is irreversible: his call), claude.ai synced skills, Notion pages |

## 3. Pitfalls

- **Claude Code project dirs start with `-`.** `rm` and `xargs rm` read `-Users-...` as options and fail
  silently: use `rm -rf -- <path>` or `cd` and `./<name>`, then recount.
- **A hit is not a target.** Classify before the delete: grep over transcripts and logs returns other
  projects' files that only mention the system.
- **Edit mixed files surgically and validate them** (JSON reparses, archive lists, row counts); never
  replace a mixed file wholesale.

## 4. Verify and report

1. Rerun the same sweep. The always-loaded places must return nothing: Hermes `config.yaml`, every
   `SOUL.md` and `memories/`, every skills tree, `~/.agents/CORE.md`, `~/.claude/CLAUDE.md`,
   `~/.claude/settings.json`, plugins, hooks, tools, launchers. Name any hit there.
2. Report three lists: deleted (by store), kept on purpose (his code, mixed records with counts by area),
   and his steps (restart Hermes, delete the current chat, cloud copies), with the exact command for each.
