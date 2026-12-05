> **Round 2:** ownership and the task list are in `docs/CHANGES.md` (it overrides the table below).

# Three agents — ownership and how to hand out tasks

Owners avoid merge conflicts. Each agent works **directly in this repo/folder** (no new branches or worktrees), and only edits its own files.

| Agent | Owns | Typical tasks |
|---|---|---|
| **Agent 1 — Forms & Data** | `src/forms.js`, `src/doc.html` | add/fix form fields, new forms from client files, labels, required flags, blue/black fields, conditional fields, update the flow doc |
| **Agent 2 — Flows & Logic** | `src/flows.js`, `src/app.js`, `tests/e2e.js` | workflow steps, role access, gates, dashboards logic, admin/expert screens, notifications, tests |
| **Agent 3 — UI/UX & Design** | `src/shell.html` (+ view markup strings in `src/app.js` only for class names/layout, coordinated with Agent 2) | visual design, animation, responsive/RTL polish, empty states, accessibility |

Shared files: only Agent 2 edits the logic parts of `app.js`. Agent 3 may touch `app.js` only to change markup/classes, in small edits, and says so in the report.

## Prompt template (copy, fill the brackets, paste to the agent)

```
Agent [1|2|3]
Read AGENTS.md and AGENT_TASKS.md first. You own: [files]. Work directly in this folder.

TASK: [one clear task, with the source: file name / quote from the client]
DONE WHEN: [observable result]
Do not touch: files owned by other agents.

Plan first: write a short plan, then implement. Run `npm test` before finishing.
Write a full report to reports/agent[N]-[topic].md (changes, files, test output, open questions). Do NOT report in chat: reply only with the file path + one line.
```
