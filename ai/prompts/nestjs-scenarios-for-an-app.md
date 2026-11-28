Write and run the webship-js scenarios of one NestJS app of the workspace, from what its backend really answers.

The launch command below is for Claude Code, the default; the text between the triple quotes can be given to another AI CLI as it is.

```
claude --permission-mode bypassPermissions """
Write the webship-js scenarios of the NestJS app <name>, from what its backend answers, and run them
# ~/workspace/<dev|test|sandboxes|demos>/<name> · container-based (DDEV by default) · the app is built already
# steps: the skill nestjs-scenarios, then bash cmd-tools-testing.sh <name> --list-steps; no phrase names the framework
# a feature to write or a run to read: the book Automated Functional Testing Recipes first (its README.md, then the matching chapter), from .claude/automated-functional-testing-recipes/ in the project, ~/.claude/automated-functional-testing-recipes/ or https://github.com/webship/webship-js-ai-agent/tree/2.0.x/automated-functional-testing-recipes

1. bash cmd-tools-testing.sh <name>   (when the app has no cucumber.js yet)
2. Read its routes in its docs (<its docs, /api for the demo>) and its OpenAPI document; for an app of your own, set its accounts and its sign-in in cucumber.js (worldParameters.users, worldParameters.nestjs.signIn)
3. Write a feature for <the routes to cover>: an answer accepted, a body refused field by field, a route that needs a sign-in refused without one, and the documented answer
4. bash cmd-tools-testing.sh <name> --dry-run, then --run, and read every failure from its message and hint

Report what you wrote, what ran, what passed, and for each failure what the backend answered.
"""
```
