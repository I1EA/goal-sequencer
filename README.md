# Goal Sequencer

A Jira app with a Rovo agent that turns a big goal into an ordered plan, so you always know what to do first.

You give it a goal such as "Save $10,000 in a year" or "Launch a marketing campaign". The Rovo agent answers with three parts:

1. **Reality Check.** Is the goal actionable as stated, a stretch, or a dream? A dream gets reduced to its closest actionable version.
2. **Short-Term.** Actions that can be 100% finished in 30 days or less.
3. **Long-Term.** Milestones that take longer than 30 days. Each one must be supported by short-term actions.

Everything is ordered by dependency, like a recipe: you cannot bake the filling before the crust. The plan is checked by code, not only by the language model, before the user sees it.

Built for [Codegeist 2026](https://codegeist2026.devpost.com/) (category: Apps for Business Teams; bonus prize: Best Agents, Rovo/Assignable agents).

## What is in the app

| Part | Forge module | What it does |
| --- | --- | --- |
| Jira global page | `jira:globalPage` (Custom UI, React) | Lists saved plans, shows each plan in dependency order with a day-by-day bar, imports plans, creates Jira issues. |
| Rovo agent | `rovo:agent` | Writes the Reality Check, Short-Term and Long-Term plan. Prompt is in [`resource/agent/prompts/agent-prompt.txt`](resource/agent/prompts/agent-prompt.txt). |
| Action `validate-plan` | `action` (GET) | Checks the plan JSON and returns errors to fix, or the dependency order. The agent must call it before showing a plan. |
| Action `save-plan` | `action` (CREATE) | Stores a valid plan for the current user. |
| Action `create-jira-issues` | `action` (CREATE) | Creates one issue per plan item in dependency order, linked with "is blocked by". |
| Resolver | `function` (Node.js 22) | Backend for the global page. Same validation and storage code as the actions. |

The actions are plain `action` modules, so other Rovo agents can also call them as tools.

### Rules the validator enforces

The code is in [`src/lib/validate.js`](src/lib/validate.js) and covered by tests.

- Every short-term item has a whole number of days from 1 to 30.
- Every long-term item takes more than 30 days.
- Every long-term item lists at least one existing short-term item in `supportedBy`.
- Short-term items never depend on long-term items.
- All ids exist and are unique. No item depends on itself.
- No circular dependencies. The result is a topological order. Ties keep the original order.
- The Reality Check has a verdict (`actionable`, `stretch` or `dream`) and a summary.
- At most 40 items per plan.

Warnings (the plan is still valid): the dependency chain pushes a short-term item past day 30, a short-term item leads to no milestone, the verdict is `dream`, or there are no long-term milestones.

## Architecture

```mermaid
flowchart LR
  U[User in Jira] -->|opens Apps > Goal Sequencer| P[Global page<br/>Custom UI, React]
  U -->|Rovo chat| A[Rovo agent<br/>rovo:agent]
  P -->|rovo.open with goal| A
  A -->|1. validate-plan| V[validate.js<br/>rules + topological order]
  A -->|2. save-plan| S[(Forge KVS<br/>plan per user)]
  A -->|3. create-jira-issues| J[Jira REST API<br/>issues + Blocks links]
  P -->|invoke| R[Resolver<br/>Node.js]
  R --> V
  R --> S
  R --> J
```

Flow for one goal:

1. The user types a goal on the global page, or opens the agent in Rovo chat. The page opens the chat with `rovo.open`.
2. The agent writes the plan as JSON and calls `validate-plan`. If there are errors it fixes them and calls again (at most three times).
3. The agent shows the plan in the validated order and asks whether to save it.
4. On yes, `save-plan` stores it in Forge key-value storage under the user's account id.
5. The global page lists the plan. The user picks a Jira project and creates the issues. Each issue gets "is blocked by" links to the steps it needs.

No external services and no Forge LLM calls. All language-model work is done by Rovo. The app does not send data outside Atlassian.

## Permissions

`storage:app`, `read:jira-work`, `write:jira-work`. Plans are stored per user, using the account id from the Forge context. Issues are created with the permissions of the signed-in user (`asUser`).

## Project layout

```
manifest.yml                      Forge manifest
src/index.js                      Handlers referenced by the manifest
src/actions.js                    Rovo action handlers and shared issue creation
src/lib/validate.js               Plan rules and dependency ordering (pure code)
src/lib/storage.js                Per-user plan storage (Forge KVS)
src/lib/jira.js                   Issue and link creation (Jira client is injected)
resource/agent/prompts/           Rovo agent prompt
static/frontend/                  Custom UI (Vite + React); build output goes to static/frontend/build
test/                             Unit tests (Node's built-in test runner)
scripts/offline-lint.cjs          Manifest + lint check that works without forge login
docs/example-plan.json            A valid example plan
docs/devpost.md                   Devpost submission text
docs/video-shot-list.md           Shot list for the demo video
docs/hackathon-notes.md           Hackathon rules and deadlines
```

## Setup

You need Node.js 22.x (22.23.4 or later) or 24.x (24.22.1 or later), and an Atlassian account.

```bash
# 1. Install the Forge CLI (do not use sudo)
npm install -g @forge/cli

# 2. Create an API token at https://id.atlassian.com/manage-profile/security/api-tokens
#    ("Create API token with scopes", app: Forge), then log in:
forge login

# 3. Install dependencies and build the UI
npm install
npm run build:ui

# 4. Register the app (this writes your own app id into manifest.yml)
forge register

# 5. Get a free development site with Jira and Rovo (90 days)
forge site provision

# 6. Deploy and install
forge deploy
forge install --demo-site      # or: forge install --site your-site.atlassian.net
```

After installing, open Jira and choose **Apps > Goal Sequencer**. Open the Rovo chat and pick the **Goal Sequencer** agent, or type a goal on the page and press **Plan with Rovo**.

When you change the manifest (scopes or modules), run `forge deploy` and then `forge install --upgrade`. When you only change code, `forge deploy` is enough. `forge tunnel` gives hot reload for the resolver while developing.

### Share an install link (for judges)

1. `forge deploy -e production`
2. Open the [developer console](https://developer.atlassian.com/console/myapps/), choose the app, then **Distribution > Edit**, choose **Sharing**, select Jira, and save.
3. Copy the installation link. The person installing must be an admin of a site with Jira and Rovo.

## Tests and checks

```bash
npm test                    # unit tests: validation, storage, issue creation, actions
npm run build:ui            # builds the Custom UI
node scripts/offline-lint.cjs   # manifest validation and Forge linters, no login needed
forge lint                  # the official check (needs forge login)
```

What the tests cover: every validation rule above (including cycles and the 30-day boundary), reordering of input, per-user storage isolation, issue creation order, the "is blocked by" link direction, stopping on the first failed issue, and the agent action handlers. They use an in-memory stand-in for Forge storage and a fake Jira client. They do not call a real Jira site or a real Rovo agent.

## Known limits

- The quality of the plan text depends on Rovo. The code guarantees the structure and ordering, not that the advice is good.
- Agent action inputs are plain strings, so the plan travels as one JSON string.
- Issue creation uses the project's "Task" type (or its first non-sub-task type) and the standard "Blocks" link type. Projects that removed them need adjusting.
- The global page can open the agent but cannot read the agent's reply. Plans reach the page through the `save-plan` action or the import box.
- Only the plan items are created in Jira. Due dates are written into the issue description, not the due date field, because that field is not on every project's create screen.

## Licence

MIT. See [LICENSE](LICENSE).
