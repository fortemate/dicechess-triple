# Working on Triple Rush

Start with one player action and its expected outcome. Follow the event into the owning
module and identify what happens when the screen closes, the network drops or the clock
expires. Check one neighboring mode for unintended changes.

Write a focused regression before a fix when possible. Keep the change local to the owner
of the state. Update README.md for changes a player or station operator will notice.
Format only edited files with `npx --no-install prettier --write <paths>`.

In your handoff, describe the change, the checks you ran and any remaining risk.
When an agent suggests a fix, explain which behavior justified accepting or changing it.
