# Goal Sequencer: demo video shot list (Codegeist 2026)

Record only after the app is deployed and working on the Rovo-enabled development site (`forge site provision` / `forge install --demo-site`).

## Rules this video must meet

- Under 5 minutes (judges stop watching at 5:00). Target **4:00 to 4:30**.
- Shows the real app working inside Jira, end to end.
- Public on YouTube; link goes in the Devpost form.
- No third-party trademarks and no copyrighted music or other material without permission. Jira's own interface will appear because the app runs in it; do not add Atlassian/Jira/Rovo logos, GitHub or browser logos, stock footage, or music. Use no music, or music you made yourself.
- English: narration/captions and all on-screen text.
- Devpost video tip: say what you built, who it is for and why it matters; show the real app; call out Forge and the bonus prize feature (Rovo agent).
- Do not show personal details, email address, API tokens or the developer console.

## Before recording

- Clean browser profile or full-screen window; hide bookmarks bar, extensions, other tabs, notifications, and personal account avatar if possible.
- Use a realistic goal, e.g. "Launch a marketing campaign" (business team use case). Have a second goal ready to show it is not one hardcoded path, e.g. "Save $10,000 in a year" or a "dream" goal such as "Become fluent in Japanese in one week".
- Start with no saved plans, or delete old ones, so the flow is clean.
- Have a Jira project ready (e.g. a marketing project) to receive the issues.
- Slow, human pace: pause on each result for a few seconds; type naturally.

## Shots

| # | Time | Screen | Say / show |
| --- | --- | --- | --- |
| 1 | 0:00-0:15 | Title card (plain background, text only): "Goal Sequencer" + tagline "Turn a big goal into steps in the right order." | "Goal Sequencer turns a big goal into steps in the right order, so a team always knows what to do first." |
| 2 | 0:15-0:35 | Jira, **Apps > Goal Sequencer**, empty page with "How it works" | Problem: people start in the middle of a goal and get blocked; task lists don't say what comes first. Who it is for: business teams, e.g. marketing, HR, finance. |
| 3 | 0:35-1:30 | Type "Launch a marketing campaign", press **Plan with Rovo**. Rovo chat opens with the Goal Sequencer agent. Let the reply finish. | Show the agent calling **validate-plan** if the chat shows the action. Point at **Reality Check**, **Short-Term** (30 days or less), **Long-Term**, and "Start with". |
| 4 | 1:30-1:50 | Answer "yes" to save. | "The plan passed the checks in code, so it is saved." |
| 5 | 1:50-2:30 | Back on the Goal Sequencer page, **Refresh**, open the plan. | Point at the Reality Check badge, "Start with", the dependency order, the day bars, and "needs ... first". |
| 6 | 2:30-3:10 | Choose the project, press **Create N issues**. Open the project / issue list, open one issue and show its **is blocked by** links and the description with the days. | "Each step becomes a Jira issue, linked so Jira keeps the same order." |
| 7 | 3:10-3:40 | Second goal, ideally a "dream" one, through the agent (or import JSON if time is short). | Show the Reality Check changing the dream into an actionable version, and a different plan. Shows it is not one hardcoded demo. |
| 8 | 3:40-4:10 | Optional: **Import a plan as JSON** with an invalid plan (e.g. a short-term item of 45 days) to show the validator errors. | "The rules are enforced by code, not only by the language model." |
| 9 | 4:10-4:30 | End card (text only): "Built on Forge: jira:globalPage (Custom UI), rovo:agent, three action modules (validate-plan, save-plan, create-jira-issues), Forge storage. Category: Apps for Business Teams. Bonus: Best Agents (Rovo)." + repo link | Short close: what problem it solves and what's next. |

## After recording

- Check length < 5:00, audio clear, English throughout, no logos/music added.
- Upload to YouTube as **Public**. Put the link in docs/devpost.md ("Demo video") and the Devpost form.
- Upload early; the entry can be edited until Tue 22 Dec 2026, 12:00 PST (21:00 UTC+1).
