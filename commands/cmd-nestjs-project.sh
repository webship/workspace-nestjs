#!/usr/bin/env bash

# workspace-name: NestJS (NestJS app)

# Installed by the NestJS plugin (plugins.sh --install nestjs); __WORKSPACE__ is the workspace it was installed into.
#
# Make a NestJS app with the framework's own command-line tool (its skeleton, with the NestJS step pack's demo by
# default; NestJS 12 by default, or 11 with --line 11), or take one from its repository with --source, build it with
# its own build, and serve it with its own start (node dist/main) from a container of its own. Node.js, the app's
# language, runs in the app's container, never on the machine. With --install the app is served and checked. It has no
# database; the demo's two accounts, admin and editor, get the workspace's password. The workspace is container-based
# (DDEV by default, at https://<name>.ddev.site); --runtime docker, podman or kubernetes builds it on Docker Compose,
# Podman or a Kubernetes cluster instead, at the address that runtime gives.

# Bootstrap.
# Find the workspace tooling from this script, so a fresh clone needs no setup.
WORKSPACE_SCRIPTS="${WORKSPACE_SCRIPTS:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../core/scripts" && pwd)}";
source ${WORKSPACE_SCRIPTS}/bootstrap.sh || exit 1 ;

# Load workspace settings.
eval $(parse_yaml ${WORKSPACE_CONFIG}/workspace.__WORKSPACE__.settings.yml);

# Where the app comes from: nothing means a new app of the framework's command-line tool.
app_source="";
app_source_ref="";
app_source_path="";

# Distribution.
distribution_name="nestjs";
distribution_title="NestJS";
distribution_webroot="app/dist";

ARGPARSE_DESCRIPTION="Build a ${distribution_title} project in __WORKSPACE__"
# The args file comes with the plugin: core/scripts/plugins/nestjs/ is where plugins.sh --install puts it.
source ${WORKSPACE_SCRIPTS}/plugins/nestjs/args/arg-nestjs.sh || exit 1 ;

shift $#;

nestjs_build ;
