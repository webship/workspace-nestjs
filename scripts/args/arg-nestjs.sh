#!/usr/bin/env bash

argparse "$@" <<ARGEOF || exit 1
parser.add_argument('PROJECT_NAME',
                    help='The name of the project: its folder, and its project on the container runtime.')
parser.add_argument('--runtime',
                    dest='RUNTIME',
                    default="_none_",
                    choices=['ddev', 'docker', 'podman', 'kubernetes'],
                    help='The container runtime to build on: ddev (the default, or container.runtime of settings.yml), docker (Docker Compose), podman or kubernetes.')
parser.add_argument('--line',
                    dest='LINE',
                    default="_none_",
                    choices=['12', '11'],
                    help='The release line of a new app: 12 (the default: NestJS 12, the latest) or 11 (NestJS 11, the last of 11). The command-line tool that makes it is pinned for each.')
parser.add_argument('--with-skills',
                    dest='WITH_SKILLS',
                    action='store_true',
                    default=False,
                    help='On NestJS 12: keep the agent skills of the framework in the new app (CLAUDE.md and the skills of three coding agents, added once its packages are installed), which the builder leaves out by default.')
parser.add_argument('-t', '--template',
                    dest='TEMPLATE',
                    default="_none_",
                    choices=['demo', 'minimal'],
                    help='The template a new app is made from: demo (the default: the skeleton of the command-line tool with the demo of the NestJS step pack: a shop API under /v1 with two accounts, the ValidationPipe, a guard and roles, Swagger docs at /api, a health check and a page drawn on the server) or minimal (the skeleton alone).')
parser.add_argument('-s', '--source',
                    default="${app_source}",
                    help="A git repository of a NestJS app to build instead of a new one; empty means a new app of the command-line tool. [default %(default)s]")
parser.add_argument('-r', '--ref',
                    default="${app_source_ref}",
                    help='A branch or a tag of that repository; empty means its default branch. Example: --ref main [default %(default)s]')
parser.add_argument('-p', '--path',
                    dest='APP_PATH',
                    default="${app_source_path}",
                    help='The folder of the app in that repository, for a repository of several apps; empty means its root. Example: --path apps/api [default %(default)s]')
parser.add_argument('-i', '--install',
                    action='store_true',
                    default=False,
                    help='Serve the built app and check that it answers at its address (https://<name>.ddev.site on DDEV, a port of this machine on Docker Compose and Podman, a port of the node on Kubernetes).')
parser.add_argument('-a', '--add-users',
                    action='store_true',
                    default=False,
                    help='Taken so that every builder accepts the same flags: the accounts of the demo get the password of the workspace at every build, and an app of your own keeps its own.')
parser.add_argument('-l', '--launch',
                    action='store_true',
                    default=False,
                    help='Open the app in a browser when it is ready.')
ARGEOF
