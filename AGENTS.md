# Zargota workspace rules

## GM map preparation from code

For requests to prepare a village/session map, points, location images, people,
goods/prices or documents, read `docs/GM_MAP_AUTHORING.md` first. Use the
`ZargotaMapPreparation` read/preview/apply API and a structured packet instead of
manually entering each UI field. Preserve stable IDs and unrelated preparation.
Seeds, JSON files, the master's browser storage and published content are different
states; do not claim an apply without fresh readback. The API requires a connected
master page; it is not an automatic CLI/browser bridge. Follow the lore gate below.

## Personal character updates from code

For an authorized change to a player's live ability, trait or inventory entry,
use `scripts/character-patch.cjs`; read `docs/character-patch-tool.md` first.
It reuses the master session and existing transactional save/history. Do not
manually re-enter a sheet, replace it with seed JSON, or direct-write Firebase.
Keep credentials outside Git and publish/verify art before saving image paths.

## Global lore gate

Before authoring or changing world lore, dialogue or quests, read relevant entries in
`GLOBAL_LORE.md` and follow their source links. Record newly agreed lore in that file
in the same change, with stable IDs, RU/UK wording, source, status and spoiler boundary.
Separate confirmed canon, existing project-source facts, episode drafts and unresolved
conflicts. Never silently promote an AI invention or an ambiguous spoken name to canon.
The ledger is the retrieval entry point; it does not replace runnable episode data.

## Worktree handoff gate

Before changing files for a task that continues or combines another Zargota task:

1. Read `WORKTREE_COORDINATION.md`.
2. Run `zsh scripts/audit-worktrees.sh`.
3. Identify the exact source worktree and run the audit again with `--source`.
4. Record source path, HEAD, branch/detached state, dirty-file count, transfer mode,
   included paths, excluded paths, and required validation in the task commentary.
5. If the source is dirty, do not assume that its HEAD, branch name, task title,
   or chat handoff contains the local changes. Compare and transfer them explicitly.

Never replace shared high-conflict files wholesale when integrating parallel work.
Preserve unrelated dirty changes. Do not commit, push, reset, stash, delete, or move
work between worktrees unless the user explicitly authorizes that operation.

## Bilingual user-facing text gate

Whenever Codex adds or changes user-facing prose, add the Russian and Ukrainian
variants in the same change. This includes the current entry in
`ZG_APP_CHANGELOG`: keep the Russian text in `notes` and the Ukrainian text in
`notesUk`. Do not leave a new interface label, description, notice, or update-log
entry in only one locale. Technical identifiers and developer-only comments are
exempt.

## Dialogue causality and voice gate

Before writing or revising dialogue in any episode, read
`docs/story-dialogue-craft.md`. Review the playable sequence as well as the prose:
arrival, approach, discovery, decision, outcome, revisit. A character must not
announce hidden details before observing them or narrate the UI instead of having
a personal response. Keep approved author wording; do not bulk rewrite episodes.
When gameplay changes, audit dialogue that depended on the old mechanic.

## Full-screen ability artwork captions

When opening artwork for a spell, personal skill, trait or mastery entry, the
target design is a short, deliberately authored atmospheric quote about that
specific ability. Do not auto-extract a caption from its description,
manifestation or rules. Supply RU and UK versions selected by the site locale.
See `docs/SPELL_ICON_ART_GUIDE.md` for the recorded requirement; this note does
not mean the current caption fallback has already been replaced.
