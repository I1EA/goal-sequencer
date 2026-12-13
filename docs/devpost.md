# Goal Sequencer: Devpost submission text

All materials are in English.

**Project name:** Goal Sequencer
**Tagline:** Turn a big goal into steps in the right order, so you always know what to do first.
**Category:** Apps for Business Teams
**Bonus prize:** Best Agents (Rovo/Assignable agents)
**Built with:** Atlassian Forge, Forge Custom UI, React, Vite, Node.js, Rovo agent (`rovo:agent`), Rovo actions, Forge key-value storage, Jira REST API
**Repository:** https://github.com/I1EA/goal-sequencer
**Test site (development and production installed; app version 2.3.0 deployed to both on 13 Dec 2026):** https://one-atlas-iwhy.atlassian.net (global page: https://one-atlas-iwhy.atlassian.net/jira/apps/20616493-0c8c-4227-b512-585c200f74fe/88d9f23e-2593-43d4-b0d0-6763c1a7ea07)
**Installation link for judges:** https://developer.atlassian.com/console/install/20616493-0c8c-4227-b512-585c200f74fe?signature=AYABeKMlXhXXScjjbIiM7UT4ktgAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB6VbRDAd7GBpD9SdYGyqVhwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDObcuhJhn2xdiGupIQIBEIA7Kzy0NxsBg51rWmZt8ZPh0bWWVdeEH3eYpCuUWdPB5sZneXdK9sluKBu06domqPAz8bfeXbidA%2B0tcHYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGN1Hbf064bHnCmq3iaKJK3AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMpdwTc9BbU%2FtPLGMhAgEQgDuyxuJW%2FitbDKvxizJjpFF1IW6FUiFSWMjeqKKDyjB%2FKSf8BZsfq%2FNUDtsBHoVtk6zMXJtSukcpm6RMmgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdivRaAr6r0i7RI5qDPypPQAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwNDgndxtT8HaYwKTsCARCAOySXoQE8RN8%2Fb2mF%2FQjkPJg9DJdcKFpxt%2Fx71lOEu7XRnf9%2FQ8AYByRUiOLSYW8JmkeN%2BdNPLX7BfZ0oAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPh%2BvtiDfYCaN%2BkYk%2Fezf4v%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIVQ6uopvOiaKsNfFo0IUcFpZIYyIU3kDEhDUlZ3Q7%2Bf0iFMPQDMPoU2hGHle8wmQXRPGjmqhsxgMbPy47Fbp5wpjE%3D&product=jira
**Demo video (YouTube, under 5 minutes):** https://youtu.be/oyO8y6Rn4Sk

## Inspiration

People and teams often start in the middle of a goal. They jump to the big milestone, get blocked because an earlier step is missing, and give up. Most AI planning tools return a flat list of tasks. A list does not say which task has to come first, and it does not separate a dream from something you can start on Monday.

A recipe works differently. You cannot bake the filling before the crust. Goal Sequencer applies that rule to goals.

## What it does

You enter a goal, for example "Save $10,000 in a year" or "Launch a marketing campaign". The Goal Sequencer Rovo agent answers with:

1. **Reality Check.** The goal is marked actionable, a stretch (with the conditions it needs), or a dream as stated. For a dream, the plan covers the closest actionable version and says what changed.
2. **Short-Term.** Concrete actions. Each one must be 100% finishable in 30 days or less.
3. **Long-Term.** Milestones that take longer than 30 days. Each one must be supported by short-term actions.

Everything is ordered by dependency, and the first step is named. The plan can be saved to a Goal Sequencer page in Jira, where it is shown step by step with a bar for when each step runs. With one click it creates a Jira issue for every step, in order, linked with "is blocked by" so Jira shows the same order.

## How it meets the technology requirement

Goal Sequencer is built on Atlassian Forge, using Custom UI (React) and a Node.js backend. It integrates with Jira through a `jira:globalPage` module, and through the Jira REST API to create issues and "Blocks" links. The Rovo requirement is met with a `rovo:agent` module. The agent's prompt makes it produce a Reality Check, a short-term list (30 days or less) and a long-term roadmap. It must call a `validate-plan` action before it answers. That action is Forge code, not a language model: it rejects any short-term item over 30 days, any long-term milestone without short-term support, unknown ids and circular dependencies, and returns the dependency order the agent has to follow. Two more actions, `save-plan` and `create-jira-issues`, are `action` modules that other Rovo agents can also use as tools. The app uses no Forge LLM calls and no external services.

## How I built it

- A `rovo:agent` with a structured prompt and three `action` modules.
- A pure JavaScript validator that checks the rules and sorts the plan topologically (stable, so ties keep the agent's order). It also computes a start and end day for each step.
- Forge key-value storage keeps one plan record per user, keyed by account id from the Forge context.
- A Custom UI global page (Vite and React) shows saved plans. It opens the agent in Rovo chat with `rovo.open`, and has an import box for plans written elsewhere.
- Issue creation runs in dependency order, stops at the first failure so no step is created without its prerequisites, and records what it created so a retry cannot duplicate issues.
- 50 unit tests cover the rules, storage isolation between users, issue and link creation, and the agent action handlers.

## Challenges

- **Language models do not reliably obey rules like "30 days or less".** The fix was to stop relying on the prompt alone. The agent proposes, the validator decides, and the agent has to repair the plan until it passes.
- **Rovo action inputs are plain strings, numbers and booleans.** The plan travels as one JSON string, so the validator reports errors in plain language that the agent can act on.
- **Direction of Jira "Blocks" links** is easy to get backwards. A test fixes the direction: the prerequisite is sent as the inward issue, so the dependent issue shows "is blocked by" its prerequisite.
- **Partial failure when creating issues.** Creating issues for steps whose prerequisites failed would give a misleading board, so creation stops at the first failure and the result says which steps exist.

## Accomplishments

- The ordering and the 30-day rules are enforced by code, so a plan shown to the user has passed them.
- A plan goes from one sentence to linked Jira issues without leaving Jira.
- The validation, storage and issue-creation code runs under unit tests without a Jira site.

## What I learned

- A split of roles works better than a long prompt: the model writes and explains, code checks.
- Forge actions are a good place for checks the agent must pass, and other agents can reuse them.
- Forge Custom UI cannot read the agent's reply, so the agent saves the plan through an action and the page reads it from storage.

## What's next

- Re-plan when a step slips, and recompute the later dates.
- Write due dates into the Jira due date field where the project allows it.
- Show the plan as a Jira dependency timeline.
- Offer the same agent in Confluence.

## Bonus prize write-up: Best Agents (Rovo/Assignable agents)

Goal Sequencer includes a `rovo:agent` module, the **Goal Sequencer** agent. It turns a goal into a Reality Check, short-term actions (30 days or less) and long-term milestones, ordered by dependency. The agent does not rely on its prompt alone: before it shows a plan it must call the `validate-plan` action, which is Forge code. The action rejects short-term items over 30 days, long-term milestones without short-term support, unknown ids and circular dependencies, and returns the dependency order. The agent fixes the plan and calls the action again, at most three times.

The three actions `validate-plan`, `save-plan` and `create-jira-issues` are Forge `action` modules with plain inputs, so other Rovo agents can call them as tools too. For example, another agent can have its own plan checked by `validate-plan`, or turn a saved plan into linked Jira issues with `create-jira-issues`.

## Testing instructions for judges

**Requirements:** an Atlassian Cloud site with Jira and Rovo enabled (judges' sites have Rovo, and the free Forge development site from `forge site provision` has it too). The person who installs the app must be a site admin. No other configuration, accounts, API keys or integrations are needed.

1. Open the installation link, choose your site and Jira, and install the app.
2. In Jira, open **Apps > Goal Sequencer**. The page explains how the app works.
3. Type a goal, for example "Launch a marketing campaign", and press **Plan with Rovo**. The Rovo chat opens with the Goal Sequencer agent and the goal as the prompt.
4. Read the Reality Check, Short-Term and Long-Term sections and the "Start with" line. Answer "yes" when the agent asks whether to save the plan.
5. Back on the Goal Sequencer page, press **Refresh** and open the saved plan. It shows the steps in dependency order, with a bar for when each step runs.
6. Choose a Jira project and press **Create issues**. Open the project to see one issue per step, linked with "is blocked by".
7. If Rovo is not available on the site, use **Import a plan as JSON**, press **Insert example**, then **Validate and save**, and continue from step 5. An example plan is also in the repository at `docs/example-plan.json`.
