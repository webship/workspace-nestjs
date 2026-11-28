/**
 * NestJS for Webship Workspace: a plugin for NestJS apps.
 *
 * What the package carries is placed by the installer from the manifest: the builder in the sites
 * folders, its functions, argparse and machine files (a first feature) under core/scripts/plugins/nestjs/,
 * its AI items (ai/) in the AI folders. The builder makes a NestJS app with the framework's own
 * command-line tool (its skeleton, with the demo of the NestJS step pack by default; NestJS 12 or 11) or
 * takes one from its repository, builds it with its own build and serves it with its own start from a
 * container of its own. Node.js, the app's language, runs in the app's container, never on the machine.
 * The step pack (@webship-js/nestjs-steps) goes into the testing setup of such an app with the core's
 * `cmd-tools-testing.sh <project>`. The dashboard needs nothing drawn for it: the builder is in the
 * Build list because it is a cmd-*-project.sh, the row menus are the core's, the AI items are listed
 * like any other. What register() adds is what the assistant is told.
 *
 * Everything the dashboard is asked for goes through `api`; this package requires nothing from the
 * dashboard's own files, so it can be installed from npm and removed without a trace.
 */

import type { PluginApi } from '@webship.co/workspace-plugin-api';

/** The plugin's name, which its functions are named after. */
export const PLATFORM = 'nestjs';

/** The commands the installer places in every sites folder. */
export const COMMANDS = ['cmd-nestjs-project.sh'];

/** The agents the installer places in the AI Agents folder. */
export const AGENTS = ['nestjs-app-builder', 'nestjs-tester'];

/** The skill the installer places in the AI Skills folder (a folder each, with its SKILL.md). */
export const SKILLS = ['nestjs-scenarios'];

/** The slash command the installer places in the AI Commands folder. */
export const AI_COMMANDS = ['nestjs-test'];

/** The prompts the installer places in the AI Prompts folder: whole launch commands for a new session. */
export const PROMPTS = ['nestjs-build-and-test', 'nestjs-scenarios-for-an-app'];

/** What the assistant is told about NestJS in this workspace. */
export function assistantContext(): string {
  return [
    'NestJS (a plugin, @webship.co/workspace-nestjs): its builder makes a NestJS app and serves it from a container of its own, with',
    '`bash cmd-nestjs-project.sh <name> --install` from a sites folder (dev, test, sandboxes, demos): the app is the skeleton of the',
    'framework\'s command-line tool (nest new, pinned per release line: NestJS 12 by default, --line 11 for the last of 11) with the',
    'demo of the NestJS step pack (a shop API under /v1 with the accounts admin and editor, the ValidationPipe, a guard and roles,',
    'Swagger docs at /api, a health check at /v1/health; --template minimal for the skeleton alone, or a repository of your own with',
    '--source, --ref and --path), built with the app\'s own build in the app\'s container, where Node.js runs, and served with its own',
    'start (node dist/main) at https://<name>.ddev.site. The app\'s source is in <name>/app/. There is no database; the demo\'s two',
    'accounts have the workspace\'s password. `--runtime docker`, `podman` or `kubernetes` builds it on Docker Compose, Podman or a',
    'Kubernetes cluster instead of DDEV, at the address that runtime gives (the build prints it).',
    '`bash cmd-tools-testing.sh <name>` sets up webship-js with the step pack @webship-js/nestjs-steps on such an app: its steps sign',
    'in through the backend\'s own sign-in address, read its answers as Nest writes them (the ValidationPipe\'s refusals field by',
    'field, its guards, a missing route), its health, its OpenAPI document and its docs, and wait on the backend\'s own answers.',
    `For building or fixing a NestJS app (its build, its modules and routes), hand over to the agent \`${AGENTS[0]}\`; for testing one, to \`${AGENTS[1]}\`.`,
    `The plugin also places the skill ${SKILLS.map((a) => `\`${a}\``).join(', ')} (the step pack's phrases) in ai-skills/,`,
    `the command ${AI_COMMANDS.map((a) => `\`/${a} <app>\``).join(', ')} in ai-commands/ and the prompts ${PROMPTS.map((a) => `\`${a}\``).join(' and ')} in ai-prompts/.`,
    'Never run node, npm, npx or nest on the host for a project.',
  ].join(' ');
}

export function register(api: PluginApi): void {
  api.addAssistantContext(assistantContext);
}
