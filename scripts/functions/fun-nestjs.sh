#!/usr/bin/env bash

# NestJS for the Webship Workspace: make a NestJS app with the framework's own command-line tool (or take one from its
# repository), build it and serve it from a container of its own, and wire the NestJS step pack into the testing setup
# of that app.
#
# Placed by `plugins.sh --install nestjs` in core/scripts/plugins/nestjs/functions/, where bootstrap sources it after the
# core's own functions. Everything runs in the project's containers, never on the host: Node.js is the app's language
# and runs in the app's own container, where the app is made (`nest new`, the command-line tool pinned per release
# line), built (the app's own build, `nest build`) and served with its own start (`node dist/main`, its start:prod).
#
# The stop: the docs' own Dockerfile runs `node dist/main` as the container's first process, and the skeleton `nest new`
# makes has no `app.enableShutdownHooks()`: such a process does not take a stop, and is killed at the end of the
# runtime's timeout. Here the app's server is never the first process. On DDEV it is a daemon of the web container,
# which its supervisor stops; elsewhere the core's start script is the first process and passes the stop on to the
# server's own process group (webship/workspace#983).
#
# The runtimes:
#   - DDEV (the default): a project with DDEV's generic web server and the Node.js of the workspace rule in its web
#     container; the app's server is a daemon of the web container, and the router sends the project's address to it
#     (.ddev/config.nestjs.yaml).
#   - Docker Compose, Podman and Kubernetes (--runtime docker, podman, kubernetes): the language stack of the core's
#     runtime layer (webship/workspace#841): Node.js's own image at the same major version (rt_stack node), and the
#     app's server as the web container's own (rt_serve); at http://127.0.0.1:<port>, or on Kubernetes (kind) at the
#     node's address and a NodePort.
# Lando and Docksal are not proven for it yet: asked for one, the builder says so and changes nothing.
#
# The project's folder: app/ (the NestJS app: the skeleton of the command-line tool, the skeleton with the demo of the
# NestJS step pack, or a repository cloned with --source), app/dist/ (its build), and .webship-nestjs/ (the script that
# serves the build, and the app's settings, env, which only the project's user can read). There is no database: the
# skeleton has none, and Nest takes any (an app that needs one gets it from the workspace's database plugins).
#
# The container tool has no project type for NestJS, so a project of this builder is recognised by its mark
# (.ddev/config.nestjs.yaml on DDEV, `platform: nestjs` in compose.yaml elsewhere), and four names are the ones the
# core's tools look for:
#   set_nestjs_users          the demo's two accounts, admin and editor                  (cmd-tools-add-users.sh)
#   add_nestjs_users          says where the demo's accounts take their passwords from   (the same tool)
#   cancel_nestjs_users       says so, and removes nothing                               (cmd-tools-cancel-users.sh)
#   testing_configure_nestjs  the step pack in the testing stack                         (cmd-tools-testing.sh)

# The step pack an app is tested with, and the release line it is required at.
readonly NESTJS_STEPS_PACKAGE='@webship-js/nestjs-steps';
readonly NESTJS_STEPS_VERSION='^2.0.0';

# The release of the step pack whose demo the demo template takes (its demo/ folder, and the packages its
# demo/packages.json names for the line): pinned, so the demo the builder makes is the one that pack's features were
# proven on.
readonly NESTJS_DEMO_PACK_VERSION='2.0.0';

# The framework's command-line tool (https://github.com/nestjs/nest-cli) per release line: 12, the latest, by default,
# and 11, the last of 11. The same releases as the pack's demo/packages.json.
readonly NESTJS_LINES='12 11';
readonly NESTJS_CLI_12='12.0.15';
readonly NESTJS_CLI_11='11.0.24';

# The framework's agent skills (https://www.npmjs.com/package/@nestjs/skills), pinned: what --with-skills adds to a new
# app of NestJS 12 once its packages are installed (`nest new --skip-install` writes only CLAUDE.md for them).
readonly NESTJS_SKILLS_VERSION='0.1.4';

# Node.js, the app's language, at the major version of the workspace rule: DDEV's web container on DDEV, the stack's
# image (node:<version>-bookworm-slim) on another runtime.
readonly NESTJS_NODE_VERSION='24';

# The port the app's server listens on in the web container (its PORT), the app's folder, and the builder's own folder.
readonly NESTJS_PORT='3000';
readonly NESTJS_APP='app';
readonly NESTJS_OWN='.webship-nestjs';

# The templates a new app can be made from, and the runtimes an app is built on.
readonly NESTJS_TEMPLATES='demo minimal';
readonly NESTJS_RUNTIMES='ddev docker podman kubernetes';

# The demo's two accounts, the ones a scenario signs in as: admin (removes products) and editor (adds them). The demo
# takes their passwords from its settings (NESTJS_ADMIN_PASSWORD, NESTJS_EDITOR_PASSWORD), which the builder writes
# with the workspace's password. An app of your own keeps its own accounts.
function set_nestjs_users() {
  users=(admin editor);
  user_admin_name='admin' ; user_admin_mail='admin@example.com' ; user_admin_password='dD.123123ddd' ;
  user_admin_fullname='' ; user_admin_role='admin' ;
  user_editor_name='editor' ; user_editor_mail='editor@example.com' ; user_editor_password='dD.123123ddd' ;
  user_editor_fullname='' ; user_editor_role='editor' ;
}

# The runtime of the project in this folder, or of a new build (--runtime, else the workspace's setting, else DDEV).
# A core without the runtime layer has DDEV only.
function nestjs_runtime() {
  if declare -f runtime_of > /dev/null ; then runtime_of ; else echo 'ddev' ; fi
}

# The address of the app in this folder: https://<name>.ddev.site on DDEV, http://127.0.0.1:<port> on Docker Compose
# and Podman, the node's address and a port on Kubernetes. Asked after `ddev config`.
function nestjs_url() {
  if declare -f rt_url > /dev/null ; then rt_url ; else echo "https://${PROJECT_NAME}.ddev.site" ; fi
}

# The project's folder in the web container.
function nestjs_root() {
  echo '/var/www/html' ;
}

# Is this folder a project of the NestJS builder? On DDEV the builder leaves .ddev/config.nestjs.yaml in it; on another
# runtime it claims the project (`platform: nestjs` in the x-webship block).
function nestjs_is_project() {
  local project_path="$1";
  [ -f "${project_path}/.ddev/config.nestjs.yaml" ] && return 0 ;
  declare -f rt_is_platform > /dev/null && rt_is_platform "${project_path}" nestjs ;
}

# The pinned command-line tool of a release line, or nothing for a line the builder does not know.
function nestjs_cli_version() {
  case "$1" in
    12) echo "${NESTJS_CLI_12}" ;;
    11) echo "${NESTJS_CLI_11}" ;;
  esac
}

# What the command-line tool is told besides the skeleton, per release line, and with --with-skills. Asked nothing, the
# tool of NestJS 12 sets up an observability package (@nestjs/observe) and the framework's agent skills (CLAUDE.md, and
# the skills of three coding agents once the packages are installed): neither is part of what the app runs, so the
# builder leaves both out, as analytics is off in the other builders. AGENTS.md, the skeleton's own pointer to the docs
# for coding agents, stays as its README.md does. --with-skills keeps the skills (`--skills all`, then @nestjs/skills
# once the packages are installed); the app's owner adds the observability package when they want it. The tool of 11
# does neither, and has no such flags.
function nestjs_new_flags() {
  local line="$1" skills="$2" ;
  [ "${line}" = '12' ] || return 0 ;
  if [ "${skills}" = 'yes' ] ; then echo '--no-observe --skills all' ; else echo '--no-observe --skip-skills' ; fi
}

# Is this app the demo template's? The pack's demo leaves its docs module, the shop's page and its global prefix in it.
function nestjs_is_demo() {
  local app="$1" ;
  [ -f "${app}/src/docs.ts" ] && [ -f "${app}/views/shop.hbs" ] && grep -q "setGlobalPrefix('v1'" "${app}/src/main.ts" 2> /dev/null ;
}

# The command the app's container runs: it waits for the builder's serve script (written once the app is built), then
# runs it. No space before a `;`: in the supervisor configuration DDEV writes from it, " ;" starts a comment.
function nestjs_serve_command() {
  local root ; root="$(nestjs_root)" ;
  echo "while [ ! -f ${root}/${NESTJS_OWN}/serve.sh ]; do sleep 2; done; exec bash ${root}/${NESTJS_OWN}/serve.sh" ;
}

# What DDEV is told about the app: the router sends the project's address to the app's server, which the web container
# runs as a daemon. The file also marks the project as one of this builder.
function nestjs_write_ddev_config() {
  local project_path="$1" made="$2" ;
  mkdir -p "${project_path}/.ddev" || return 1 ;
  cat > "${project_path}/.ddev/config.nestjs.yaml" <<YAMLEOF
# A NestJS app in this project. Written by the NestJS builder of the workspace; build again rather than editing by
# hand. The web container serves no files of its own: the router sends ports 80 and 443 of the project's address to
# the app's server, a daemon of the web container that runs ${NESTJS_OWN}/serve.sh once the builder has written it.
# app: ${made}
web_extra_exposed_ports:
  - name: nestjs
    container_port: ${NESTJS_PORT}
    http_port: 80
    https_port: 443
web_extra_daemons:
  - name: nestjs
    command: "bash -c '$(nestjs_serve_command)'"
    directory: $(nestjs_root)
YAMLEOF
}

# On another runtime than DDEV (webship/workspace#841): the plugin's claim, Node.js's own image as the stack, and the
# app's server as the web container's own, once the app is built.
function nestjs_runtime_config() {
  rt_claim nestjs || return 1 ;
  rt_stack node "${NESTJS_NODE_VERSION}" || return 1 ;
  rt_serve "${NESTJS_PORT}" "$(nestjs_serve_command)" ;
}

# Wait until the app's server answers (any answer of HTTP: an app of your own may have no route at its root).
function nestjs_wait() {
  local attempt ;
  for attempt in $(seq 1 60) ; do
    if ddev exec "curl -sS -o /dev/null http://127.0.0.1:${NESTJS_PORT}/" < /dev/null > /dev/null 2>&1 ; then
      return 0 ;
    fi
    sleep 2 ;
  done
  echo "The app's server does not answer." ;
  return 1 ;
}

# The package manager of an app from its lock file: npm (package-lock.json, or none), pnpm or yarn, the last two
# through Node.js's corepack. Bun is not in the app's container.
function nestjs_package_manager() {
  local app="$1" ;
  if [ -f "${app}/pnpm-lock.yaml" ] ; then echo 'pnpm' ;
  elif [ -f "${app}/yarn.lock" ] ; then echo 'yarn' ;
  elif [ -f "${app}/bun.lock" ] || [ -f "${app}/bun.lockb" ] ; then echo 'bun' ;
  else echo 'npm' ; fi
}

# The command line of a package manager in the container: pnpm and yarn through corepack, without its prompt.
function nestjs_pm() {
  case "$1" in
    npm) echo 'npm' ;;
    *) echo "COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack $1" ;;
  esac
}

# The file the app's own start runs, read from its package.json once it is built: the file of its start:prod script
# when that is `node <file>` (the skeleton's is `node dist/main`), else dist/main when the build left it; else nothing.
function nestjs_main() {
  local app="$1" ;
  python3 - "${app}" <<'PYEOF'
import json, os, re, sys
app = sys.argv[1]
try:
    scripts = json.load(open(os.path.join(app, 'package.json'))).get('scripts') or {}
except Exception:
    scripts = {}
start = (scripts.get('start:prod') or '').strip()
m = re.fullmatch(r'node\s+([\w./@-]+)', start)
if m:
    target = m.group(1)
    if os.path.isfile(os.path.join(app, target)) or os.path.isfile(os.path.join(app, target + '.js')):
        print(target)
        sys.exit(0)
if os.path.isfile(os.path.join(app, 'dist', 'main.js')):
    print('dist/main')
PYEOF
}

# The packages the pack's demo names for a release line (its demo/packages.json), as name@version, one line.
function nestjs_demo_packages() {
  local file="$1" line="$2" ;
  python3 - "${file}" "${line}" <<'PYEOF'
import json, sys
try:
    lines = json.load(open(sys.argv[1])).get('lines') or {}
except Exception:
    sys.exit(0)
print(' '.join('%s@%s' % (name, version) for name, version in ((lines.get(sys.argv[2]) or {}).get('packages') or {}).items()))
PYEOF
}

# The app's settings (.webship-nestjs/env), which only the project's user can read: the port its server listens on,
# and for the demo template its two accounts' passwords, the workspace's. Never printed.
function nestjs_write_env() {
  local project_path="$1" demo="$2" own ;
  own="${project_path}/${NESTJS_OWN}" ;
  mkdir -p -m 700 "${own}" || return 1 ;
  set_nestjs_users ;
  ( umask 077
    {
      echo "# The settings of this NestJS app, written by the NestJS builder of the workspace. Read by its serve script; never printed." ;
      echo "PORT=${NESTJS_PORT}" ;
      if [ "${demo}" = 'yes' ] ; then
        echo "NESTJS_ADMIN_PASSWORD=${user_admin_password}" ;
        echo "NESTJS_EDITOR_PASSWORD=${user_editor_password}" ;
      fi
    } > "${own}/env"
  ) ;
}

# The script that serves the build: the app's settings put in the environment as an env file is read (each KEY=value
# line as it is, never through the shell), then the app's own start, from its folder.
function nestjs_write_serve() {
  local project_path="$1" main="$2" root ;
  root="$(nestjs_root)" ;
  mkdir -p "${project_path}/${NESTJS_OWN}" || return 1 ;
  cat > "${project_path}/${NESTJS_OWN}/serve.sh" <<SERVEEOF
#!/usr/bin/env bash
# Written by the NestJS builder of the workspace: the app's own start (node ${main}), with its settings.
cd ${root}/${NESTJS_APP} || exit 1
while IFS= read -r l ; do case "\$l" in ''|'#'*) ;; *=*) export "\${l%%=*}=\${l#*=}" ;; esac ; done < ${root}/${NESTJS_OWN}/env
exec node ${main}
SERVEEOF
}

# The app in app/: a new one of the framework's command-line tool at the line's pinned release (the demo template puts
# the demo of the NestJS step pack over its skeleton, at the pack's pinned release, with the packages that demo names for
# the line), or the folder of a repository. An app of your own must be a NestJS app whose packages are its own (not
# those of a workspace of its repository).
function nestjs_get_app() {
  local project_path="$1" template="$2" line="$3" source="$4" ref="$5" app_path="$6" skills="${7:-no}" root cli ;
  root="$(nestjs_root)" ;
  if [ -z "${source}" ] ; then
    cli="$(nestjs_cli_version "${line}")" ;
    local extra ; extra="$(nestjs_new_flags "${line}" "${skills}")" ;
    echo "Making a new app with the framework's command-line tool (@nestjs/cli ${cli}, NestJS ${line}): its skeleton." ;
    ddev exec -d "${root}" "npx --yes @nestjs/cli@${cli} new ${NESTJS_APP} --package-manager npm --skip-git --skip-install${extra:+ ${extra}}" < /dev/null \
      || { echo "nest new failed." ; return 1 ; } ;
    local packages='' ;
    if [ "${template}" = 'demo' ] ; then
      echo "Putting the demo of ${NESTJS_STEPS_PACKAGE} ${NESTJS_DEMO_PACK_VERSION} over the skeleton." ;
      ddev exec -d "${root}" "rm -rf /tmp/nestjs-demo && mkdir -p /tmp/nestjs-demo && cd /tmp/nestjs-demo && npm pack --silent ${NESTJS_STEPS_PACKAGE}@${NESTJS_DEMO_PACK_VERSION} > /dev/null && tar -xzf ./*.tgz && test -d package/demo/src && rm -rf ${root}/${NESTJS_APP}/src/app.service.ts ${root}/${NESTJS_APP}/src/app.controller.spec.ts ${root}/${NESTJS_APP}/test && cp -a package/demo/src/. ${root}/${NESTJS_APP}/src/ && cp -a package/demo/views ${root}/${NESTJS_APP}/ && cp package/demo/packages.json ${root}/${NESTJS_OWN}/demo-packages.json && rm -rf /tmp/nestjs-demo" < /dev/null \
        || { echo "The demo of ${NESTJS_STEPS_PACKAGE} ${NESTJS_DEMO_PACK_VERSION} could not be taken from npm." ; return 1 ; } ;
      packages="$(nestjs_demo_packages "${project_path}/${NESTJS_OWN}/demo-packages.json" "${line}")" ;
      rm -f "${project_path}/${NESTJS_OWN}/demo-packages.json" ;
      [ -n "${packages}" ] || { echo "The demo of ${NESTJS_STEPS_PACKAGE} ${NESTJS_DEMO_PACK_VERSION} names no packages for NestJS ${line}." ; return 1 ; } ;
      echo "The demo's packages: ${packages}." ;
    fi
    echo "Installing the app's packages with npm." ;
    ddev exec -d "${root}/${NESTJS_APP}" "npm install --no-audit --no-fund${packages:+ --save-exact ${packages}}" < /dev/null \
      || { echo "npm install failed." ; return 1 ; } ;
    if [ "${skills}" = 'yes' ] ; then
      echo "Adding the framework's agent skills (@nestjs/skills ${NESTJS_SKILLS_VERSION}, every agent it knows)." ;
      ddev exec -d "${root}/${NESTJS_APP}" "npx --yes @nestjs/skills@${NESTJS_SKILLS_VERSION} add --agent all" < /dev/null \
        || { echo "The framework's agent skills could not be added." ; return 1 ; } ;
    fi
    return 0 ;
  fi
  echo "Getting the app: ${source}${ref:+ at ${ref}}${app_path:+, its folder ${app_path}/}" ;
  ddev exec "rm -rf /tmp/nestjs-source && git clone --quiet --depth 1 ${ref:+--branch '${ref}'} '${source}' /tmp/nestjs-source" < /dev/null \
    || { echo "The app could not be cloned from ${source}${ref:+ at ${ref}}." ; return 1 ; } ;
  ddev exec "test -f '/tmp/nestjs-source/${app_path:+${app_path}/}package.json' && mkdir -p ${root}/${NESTJS_APP} && cp -a '/tmp/nestjs-source/${app_path:+${app_path}/}.' ${root}/${NESTJS_APP}/ && rm -rf ${root}/${NESTJS_APP}/.git" < /dev/null \
    || { echo "${source}${app_path:+ (${app_path}/)} has no package.json: it is not the folder of an app." ; return 1 ; } ;
  ddev exec "rm -rf /tmp/nestjs-source" < /dev/null ;
  local app="${project_path}/${NESTJS_APP}" ;
  if ! grep -q '"@nestjs/core"' "${app}/package.json" ; then
    echo "${source}${app_path:+ (${app_path}/)} is not a NestJS app (no @nestjs/core in its package.json): this builder makes and serves NestJS apps." ;
    return 1 ;
  fi
  if grep -q '"workspace:' "${app}/package.json" ; then
    echo "The app takes packages of a workspace of its repository (\"workspace:\" in its package.json), which are not copied with it: build it from a repository of its own." ;
    return 1 ;
  fi
  local pm ; pm="$(nestjs_package_manager "${app}")" ;
  if [ "${pm}" = 'bun' ] ; then
    echo "The app is installed with Bun (its lock file), which is not in the app's container: npm, pnpm and yarn are." ;
    return 1 ;
  fi
  echo "Installing the app's packages with ${pm}." ;
  ddev exec -d "${root}/${NESTJS_APP}" "$(nestjs_pm "${pm}") install" < /dev/null \
    || { echo "${pm} install failed." ; return 1 ; } ;
}

# Build an app from nothing: the project and its container, the app, its build, its settings and the script that
# serves it, and with --install the app served and checked.
function nestjs_build() {
  trim_project_name ;
  local base_url runtime ;
  runtime="$(nestjs_runtime)" ;
  if [ "${RUNTIME:-_none_}" != '_none_' ] && [ "${RUNTIME}" != "${runtime}" ] ; then
    echo "--runtime ${RUNTIME} needs a Webship Workspace with the container runtimes (webship/workspace#694): update the workspace, or build on DDEV." ;
    exit 1 ;
  fi
  case " ${NESTJS_RUNTIMES} " in
    *" ${runtime} "*) ;;
    *) echo "A NestJS app builds on DDEV, Docker Compose, Podman and Kubernetes for now (--runtime ddev, docker, podman or kubernetes), not on ${runtime}: that runtime is not proven for it yet. Nothing was changed." ; exit 1 ;;
  esac
  if [ "${runtime}" != 'ddev' ] && ! declare -f rt_serve > /dev/null ; then
    echo "NestJS on ${runtime} needs a Webship Workspace whose runtimes take an application's own language and server (webship/workspace#841, core 1.0.32 or later): update the workspace, or build on DDEV." ;
    exit 1 ;
  fi
  local source="${SOURCE:-${app_source:-}}" ;
  local ref="${REF:-${app_source_ref:-}}" ;
  local app_path="${APP_PATH:-${app_source_path:-}}" ;
  local template="${TEMPLATE:-_none_}" ;
  [ "${template}" = '_none_' ] && template='' ;
  local line="${LINE:-_none_}" ;
  [ "${line}" = '_none_' ] && line='' ;
  if [ -n "${template}" ] && [ -n "${source}" ] ; then
    echo "--template makes a new app, and --source takes an app of your own: give one of them. Nothing was changed." ;
    exit 1 ;
  fi
  if [ -n "${line}" ] && [ -n "${source}" ] ; then
    echo "--line picks the release of a new app, and an app of your own (--source) has its own: give one of them. Nothing was changed." ;
    exit 1 ;
  fi
  local skills='no' ;
  [ "${WITH_SKILLS:-}" = 'yes' ] || [ "${WITH_SKILLS:-}" = 'True' ] && skills='yes' ;
  if [ "${skills}" = 'yes' ] && [ -n "${source}" ] ; then
    echo "--with-skills is for a new app: an app of your own (--source) has what it has. Nothing was changed." ;
    exit 1 ;
  fi
  if [ "${skills}" = 'yes' ] && [ "${line}" = '11' ] ; then
    echo "--with-skills is for NestJS 12: the command-line tool of 11 adds no agent skills. Nothing was changed." ;
    exit 1 ;
  fi
  if [ -z "${source}" ] ; then
    template="${template:-demo}" ;
    line="${line:-12}" ;
  fi
  case " ${NESTJS_TEMPLATES} " in
    *" ${template:-demo} "*) ;;
    *) echo "--template takes demo or minimal: the skeleton of the command-line tool with the step pack's demo, or the skeleton alone. Nothing was changed." ; exit 1 ;;
  esac
  if [ -z "${source}" ] ; then
    case " ${NESTJS_LINES} " in
      *" ${line} "*) ;;
      *) echo "--line takes 12 (the latest, the default) or 11 (the last of 11). Nothing was changed." ; exit 1 ;;
    esac
  fi
  if [ -n "${app_path}" ] && [ -z "${source}" ] ; then
    echo "--path names a folder of the repository given with --source: give --source too. Nothing was changed." ;
    exit 1 ;
  fi
  if [[ "${app_path}" == /* ]] || [[ "/${app_path}/" == */../* ]] || [[ "${app_path}" == *"'"* ]] || [[ "${source}${ref}" == *"'"* ]] ; then
    echo "--source, --ref and --path take a repository, a branch or tag, and a folder inside the repository. Nothing was changed." ;
    exit 1 ;
  fi
  if [ ${#PROJECT_NAME} -gt 40 ] || ! [[ "${PROJECT_NAME}" =~ ^[a-z0-9][a-z0-9-]*$ ]] ; then
    echo "The project name ${PROJECT_NAME} must be small letters, digits and dashes (its address and its containers take it). Nothing was changed." ;
    exit 1 ;
  fi
  local project_path="${WORKSPACE_ROOT}/${doc_name}/${PROJECT_NAME}" ;
  local root ; root="$(nestjs_root)" ;
  local made ;
  if [ -n "${source}" ] ; then made="${source}${ref:+ (${ref})}${app_path:+, ${app_path}/}" ;
  elif [ "${template}" = 'demo' ] ; then made="the skeleton of @nestjs/cli $(nestjs_cli_version "${line}") (NestJS ${line}), with the demo of ${NESTJS_STEPS_PACKAGE} ${NESTJS_DEMO_PACK_VERSION}" ;
  else made="the skeleton of @nestjs/cli $(nestjs_cli_version "${line}") (NestJS ${line})" ; fi
  [ "${skills}" = 'yes' ] && made="${made}, with the framework's agent skills" ;

  cd ${WORKSPACE_ROOT}/${doc_name} || exit 1 ;

  # A project of the same name goes first, with its containers.
  drop_database ;
  rm -rf "${PROJECT_NAME:?}" ;
  mkdir -p "${PROJECT_NAME}/${NESTJS_OWN}" ;
  chmod 700 "${PROJECT_NAME}/${NESTJS_OWN}" ;
  cd "${project_path}" || exit 1 ;

  # A generic web server, no database, and Node.js in the app's container: the app's own server serves it.
  if [ "${runtime}" == 'ddev' ] ; then
    ddev config --project-type=generic --webserver-type=generic --docroot="" --project-name=${PROJECT_NAME} \
      --omit-containers=db --nodejs-version=$(ddev_nodejs_version) < /dev/null || exit 1 ;
    nestjs_write_ddev_config "${project_path}" "${made}" || exit 1 ;
  else
    # The runtime's own project: Docker Compose, Podman or Kubernetes, through the runtime layer.
    ddev config --project-type=generic --webserver-type=generic --docroot="" --project-name=${PROJECT_NAME} \
      --omit-containers=db --auto < /dev/null || exit 1 ;
    nestjs_runtime_config || { echo "The app's stack could not be written through the runtime layer." ; exit 1 ; } ;
  fi
  # The address is the runtime's to say, once the project is configured: never a written ddev.site.
  base_url="$(nestjs_url)" ;

  echo "Starting the project: Node.js ${NESTJS_NODE_VERSION} in the app's container." ;
  ddev_up start -y < /dev/null || exit 1 ;

  nestjs_get_app "${project_path}" "${template}" "${line}" "${source}" "${ref}" "${app_path}" "${skills}" || exit 1 ;

  local app="${project_path}/${NESTJS_APP}" ;
  local pm ; pm="$(nestjs_package_manager "${app}")" ;
  echo "Building the app: ${pm} run build." ;
  ddev exec -d "${root}/${NESTJS_APP}" "$(nestjs_pm "${pm}") run build" < /dev/null \
    || { echo "The app's build failed." ; exit 1 ; } ;
  local main ; main="$(nestjs_main "${app}")" ;
  if [ -z "${main}" ] ; then
    echo "The build left no file the app's start runs (its start:prod, node <file>, or dist/main.js): the builder cannot serve it." ;
    exit 1 ;
  fi
  local demo='no' ;
  nestjs_is_demo "${app}" && demo='yes' ;
  nestjs_write_env "${project_path}" "${demo}" || exit 1 ;
  nestjs_write_serve "${project_path}" "${main}" || exit 1 ;
  if [ "${demo}" = 'yes' ] ; then
    echo "The app's own start serves it: node ${main}, on port ${NESTJS_PORT}; the demo's accounts, admin and editor, have the workspace's password." ;
  else
    echo "The app's own start serves it: node ${main}, on port ${NESTJS_PORT}." ;
  fi

  [ "${ADD_USERS}" == 'yes' ] && add_nestjs_users ;

  if [ "${INSTALL}" == 'yes' ] ; then
    nestjs_wait || exit 1 ;
    echo "${doc_name} ${PROJECT_NAME} is served: the NestJS app in ${NESTJS_APP}/ (${made})." ;
    echo "Go to ${base_url}" ;
  else
    ddev stop < /dev/null ;
    echo "${doc_name} ${PROJECT_NAME} is ready: the NestJS app in ${NESTJS_APP}/ (${made})." ;
    if [ "${runtime}" = 'ddev' ] ; then
      echo "Serve it with: cd ${PROJECT_NAME} && ddev start   (or build with --install)" ;
    else
      echo "Serve it with Start in its row of the dashboard (or build with --install)" ;
    fi
  fi

  if [ "${LAUNCH}" == 'yes' ] ; then
    ddev launch ;
  fi

  cd ${WORKSPACE_ROOT}/${doc_name};
}

# The demo's accounts take their passwords from the app's settings, which the build writes with the workspace's: there
# is nothing to add, and nothing to remove. An app of your own keeps its own accounts.
function add_nestjs_users() {
  echo "The NestJS demo's accounts, admin and editor, take the workspace's password from the app's settings (${NESTJS_OWN}/env), written at the build: there are none to add. An app of your own keeps its own accounts." ;
}

function cancel_nestjs_users() {
  echo "The NestJS demo's accounts, admin and editor, are the demo's own: there are none to remove." ;
}

# The step pack in the testing stack of an app of this builder. The core's testing_configure calls this in the project
# folder once webship-js is scaffolded and before the dependencies are installed; for a project that is not an app of
# this builder it changes nothing.
#
# It adds the pack to package.json and lists its step definitions in cucumber.js after webship-js's own; for the demo
# template it also names the demo's two accounts (their passwords from the environment, else the workspace's) and its
# sign-in under the global prefix /v1, and writes a first feature when the project has none of its own. Every part is
# skipped when it is already done, so a second run adds what the first missed and never resets a suite. The suite is
# the project's (its package.json, cucumber.js and tests/ are next to app/, not in it).
function testing_configure_nestjs() {
  local project_path="$1";
  nestjs_is_project "${project_path}" || return 0 ;
  if [ ! -f "${project_path}/cucumber.js" ] || [ ! -f "${project_path}/package.json" ] ; then
    echo "  NestJS: cucumber.js is not here yet — run the testing setup again once webship-js is scaffolded." ;
    return 1 ;
  fi
  local demo='no' ;
  nestjs_is_demo "${project_path}/${NESTJS_APP}" && demo='yes' ;
  set_nestjs_users ;

  echo "Adding the NestJS step pack (${NESTJS_STEPS_PACKAGE} ${NESTJS_STEPS_VERSION}).";

  python3 - "${project_path}" "${NESTJS_STEPS_PACKAGE}" "${NESTJS_STEPS_VERSION}" "${demo}" "${user_admin_password}" <<'PYEOF' || return 1
import json, re, sys

project, pack, version, demo, password = sys.argv[1:6]

# package.json: the pack as a dev dependency, at the release line this plugin was proven on.
pkg_file = project + '/package.json'
pkg = json.load(open(pkg_file))
if pack not in pkg.get('dependencies', {}) and pack not in pkg.get('devDependencies', {}):
    pkg.setdefault('devDependencies', {})[pack] = version
    open(pkg_file, 'w').write(json.dumps(pkg, indent=2) + '\n')
    print('  package.json: %s %s' % (pack, version))

cucumber_file = project + '/cucumber.js'
src = open(cucumber_file).read()
before = src

# The pack's step definitions after webship-js's own.
if ('node_modules/%s/' % pack) not in src:
    line = "'node_modules/%s/tests/step-definitions/*.js'," % pack
    core = re.search(r"^([ \t]*)'node_modules/webship-js/tests/step-definitions/[^']*',.*$", src, re.M)
    opening = re.search(r"^([ \t]*)require:[ \t]*\[[ \t]*$", src, re.M)
    if core:
        src = src[:core.end()] + '\n' + core.group(1) + line + src[core.end():]
    elif opening:
        src = src[:opening.end()] + '\n' + opening.group(1) + '  ' + line + src[opening.end():]
    else:
        sys.exit("  cucumber.js has no require list this can add to. Add this line to it:\n    " + line)
    print('  cucumber.js: the step definitions of %s' % pack)

# The demo's two accounts, their passwords from the environment, else the workspace's (the one the build gave them).
wp = re.search(r"^([ \t]*)worldParameters:[ \t]*\{[ \t]*$", src, re.M)
if demo == 'yes' and wp and not re.search(r"^\s*users:\s*\{", src, re.M):
    users = [
        "users: {",
        "  admin: { username: process.env.NESTJS_ADMIN_USERNAME || 'admin', password: process.env.NESTJS_ADMIN_PASSWORD || '%s' }," % password,
        "  editor: { username: process.env.NESTJS_EDITOR_USERNAME || 'editor', password: process.env.NESTJS_EDITOR_PASSWORD || '%s' }," % password,
        "},",
    ]
    indent = wp.group(1) + '  '
    src = src[:wp.end()] + '\n' + '\n'.join(indent + l for l in users) + src[wp.end():]
    print("  cucumber.js: the demo's accounts admin and editor (NESTJS_ADMIN_PASSWORD, NESTJS_EDITOR_PASSWORD)")

# The demo's sign-in, under its global prefix /v1 (the pack's default is Nest's docs' /auth/login).
wp = re.search(r"^([ \t]*)worldParameters:[ \t]*\{[ \t]*$", src, re.M)
if demo == 'yes' and wp and not re.search(r"^\s*nestjs:\s*\{", src, re.M):
    settings = [
        "// The NestJS step pack's settings: the demo's API is under /v1, its docs at /api and their document at /api-json.",
        "nestjs: { signIn: { path: '/v1/auth/login' }, document: '/api-json', docs: '/api' },",
    ]
    indent = wp.group(1) + '  '
    src = src[:wp.end()] + '\n' + '\n'.join(indent + l for l in settings) + src[wp.end():]
    print("  cucumber.js: the demo's sign-in, /v1/auth/login")

if src != before:
    open(cucumber_file, 'w').write(src)
PYEOF

  # A first feature, for the demo template only (an app of your own has its own routes), when the project has none yet.
  local feature="${WORKSPACE_SCRIPTS}/plugins/nestjs/site.feature" ;
  if [ -f "${feature}" ] && [ ! -f "${project_path}/tests/features/site.feature" ] ; then
    if [ "${demo}" = 'yes' ] ; then
      mkdir -p "${project_path}/tests/features" && cp "${feature}" "${project_path}/tests/features/site.feature" \
        && echo "  tests/features/site.feature: a first feature for the demo" ;
    else
      echo "  NestJS: the app is not the demo template, so no first feature is written: write one from what its routes answer." ;
    fi
  fi
}
