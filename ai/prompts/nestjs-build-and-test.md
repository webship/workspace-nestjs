Build a NestJS app in a sites folder, serve it, and prove it with its first webship-js feature.

The launch command below is for Claude Code, the default; the text between the triple quotes can be given to another AI CLI as it is.

```
claude --permission-mode bypassPermissions """
Build the NestJS app named <name> in this sites folder, serve it and test it with webship-js
# ~/workspace/<dev|test|sandboxes|demos> · https://<name>.ddev.site · container-based (DDEV by default)
# the builder deletes a project of the same name first: stop if <name> is an app somebody still needs
# nothing on the host: no node, npm, npx or nest outside the app's container
# a feature to write or a run to read: the book Automated Functional Testing Recipes first (its README.md, then the matching chapter), from .claude/automated-functional-testing-recipes/ in the project, ~/.claude/automated-functional-testing-recipes/ or https://github.com/webship/webship-js-ai-agent/tree/2.0.x/automated-functional-testing-recipes

1. bash cmd-nestjs-project.sh <name> --line <12|11> --install   (the skeleton of the command-line tool with the step pack's demo, its accounts admin and editor)
2. bash cmd-tools-testing.sh <name>   (webship-js, the NestJS step pack, the accounts, the demo's sign-in, a first feature)
3. bash cmd-tools-testing.sh <name> --run, and read every failure from its message and hint
4. Add one scenario of your own for <what the backend should answer>, from the skill nestjs-scenarios, and run it

Report the address, what ran, what passed, and what you changed.
"""
```
