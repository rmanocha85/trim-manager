# Work OS development workflow

Recommendation reviewed November 29, 2026. Project/sidebar restructuring has not been performed.

## For Rahul

Use one **Work OS** Codex project attached to the Git repository. Keep this main chat for the backlog and ongoing decisions. Continue it for related refinements; create another chat when starting a distinct deliverable or when the current one is no longer useful. A new chat reads the maintained handover rather than requiring you to retell the history.

Ask for outcomes in ordinary language. Codex handles branches, worktrees, tests and integration. You do not need to choose a Git arrangement for each request.

Useful instruction for a fresh development chat:

> Use $work-os. Read AGENTS.md and docs/work-os-handover.md, check Git status and origin, and continue the next agreed task. Preserve separate Notes work. Update the handover and pending list when done. Report local testing and deployment separately.

The general discussion-saving skill is **$save-to-markdown**. For this codebase, **$work-os** already requires updating the development handover after each task.

## Repository and chat structure

- One repository contains the Work OS shell, shared controls and app modules. Keep each app's data persistence and clinical workflow separate; share UI behavior through common components.
- `main` is the integration/release branch. Use short-lived feature branches; avoid permanent branches for Roster, Notes, MAID or OAT.
- Reuse a clean suitable checkout for sequential work. Create a worktree for genuinely concurrent work or to protect unfinished edits. A worktree is an isolated working folder, not another copy of the product to maintain indefinitely.
- One chat owns a change batch. Other chats must not independently edit the same checkout. Coordinate overlapping files before integration.
- Finish each batch with tests, a coherent commit, concise handover, and explicit implemented/tested/deployed status. Integrate through a reviewed diff/PR and deploy when requested. Archive a worktree only after its work is safely integrated or deliberately retained elsewhere.
- Keep Git code in a stable local development directory outside the broad synced Drive root. Keep clinical data in its existing authorized locations. Do not move either automatically.

## Current migration concern

The visible project currently covers the broad My Drive folder rather than this Git repository. The laptop checkout at `C:/Users/rmano/Documents/Codex/trim-app` has substantial uncommitted Notes work and a branch diverged from current `origin/main`. Protect it before any integration. Do not reset it or replace its files with the new checkout.

Current development is isolated at `C:/Users/rmano/.codex/worktrees/work-os-pending-fixes/trim-app`, branch `codex/work-os-pending-fixes`, based on `d491b71` with the earlier palliative change recovered. Setting up the dedicated project and reconciling Notes are distinct next actions; neither happened as part of the UI fixes.

## Durable context

| File | Purpose |
| --- | --- |
| AGENTS.md | Working rules every development chat follows |
| docs/work-os-handover.md | Short current state, checkout, release status and next action |
| docs/planned-improvements.md | Unfinished work only |
| docs/work-os-shared-controls.md | Shared behavior and record ownership |
| docs/work-os-ui-plan.md | App coverage and deliberate exceptions |
| Commits/PRs | Detailed code and validation evidence |

Official Codex references: [Projects and chats](https://learn.chatgpt.com/docs/projects.md), [Git worktrees](https://learn.chatgpt.com/docs/environments/git-worktrees.md). Chats hold conversations; repository guidance holds durable project instructions. Worktrees isolate concurrent work while sharing Git history.
