import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';

// Compiled, these tests run from dist/tests, so the package root is one folder further up.
const PKG = fs.existsSync(path.join(__dirname, '..', 'package.json')) ? path.join(__dirname, '..') : path.join(__dirname, '..', '..');
const FUNCTIONS = path.join(PKG, 'scripts', 'functions', 'fun-nestjs.sh');
const read = (f: string) => fs.readFileSync(path.join(PKG, f), 'utf8');

// The cucumber.js webship-js scaffolds, as far as the testing hook reads it.
const SCAFFOLD = `module.exports = {
  default: {
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',          // Webship-js core step definitions.
      'tests/step-definitions/**/*.js',                                  // Your custom step definitions.
    ],
    paths: ['tests/features/**/*.feature'],
    worldParameters: {
      launchUrl: process.env.LAUNCH_URL || 'http://localhost:8080',
    },
  },
};
`;

const PLAYWRIGHT = `const chromiumArgs: string[] = [
  '--no-sandbox',
  '--disable-dev-shm-usage',
];
`;

// The demo leaves its docs module, the shop's page and its global prefix in the app (the pack's demo/).
const DEMO_MAIN = "app.setGlobalPrefix('v1', { exclude: [{ path: '/', method: RequestMethod.GET }] });\n";

/** A project folder with the testing stack scaffolded, and the tooling folder the installer would have filled. */
function project(kind: 'demo' | 'own' | 'drupal') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nestjs-plugin-'));
  const dir = path.join(root, 'dev', 'app1');
  fs.mkdirSync(path.join(dir, '.ddev'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.ddev', 'config.yaml'), `name: app1\ntype: ${kind === 'drupal' ? 'drupal11' : 'generic'}\n`);
  if (kind !== 'drupal') {
    fs.writeFileSync(path.join(dir, '.ddev', 'config.nestjs.yaml'), '# A NestJS app in this project.\n');
    fs.mkdirSync(path.join(dir, 'app', 'src'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'app', 'src', 'main.ts'), 'await app.listen(process.env.PORT ?? 3000);\n');
    if (kind === 'demo') {
      fs.writeFileSync(path.join(dir, 'app', 'src', 'main.ts'), DEMO_MAIN);
      fs.writeFileSync(path.join(dir, 'app', 'src', 'docs.ts'), 'export function serveDocs() {}\n');
      fs.mkdirSync(path.join(dir, 'app', 'views'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'app', 'views', 'shop.hbs'), '<h1>{{title}}</h1>\n');
    }
  }
  fs.writeFileSync(path.join(dir, 'cucumber.js'), SCAFFOLD);
  fs.writeFileSync(path.join(dir, 'playwright.config.ts'), PLAYWRIGHT);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'app1', devDependencies: { 'webship-js': '^2.0.20' } }, null, 2));
  const scripts = path.join(root, 'core', 'scripts');
  fs.mkdirSync(path.join(scripts, 'plugins', 'nestjs'), { recursive: true });
  fs.copyFileSync(path.join(PKG, 'testing', 'site.feature'), path.join(scripts, 'plugins', 'nestjs', 'site.feature'));
  return { root, dir, scripts };
}

/** Run bash with the plugin's functions sourced and `ddev` replaced by a recorder. */
function bash(script: string, env: Record<string, string> = {}) {
  const fake = 'ddev() { echo "ddev $*" >> "${DDEV_LOG:-/dev/null}" ; return 0 ; }';
  return spawnSync('bash', ['-c', `${fake}\nsource ${FUNCTIONS}\n${script}`], { encoding: 'utf8', env: { ...process.env, ...env } });
}

test('the demo\'s two accounts are listed with the workspace\'s password, and adding or removing them says where they come from', () => {
  let r = bash('set_nestjs_users ; echo "${users[*]}|${user_admin_name}|${user_editor_name}|${user_admin_role}|${user_editor_role}" ; [ -n "${user_admin_password}" ] && [ "${user_admin_password}" = "${user_editor_password}" ] && echo same');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(r.stdout.trim().split('\n'), ['admin editor|admin|editor|admin|editor', 'same']);
  r = bash('add_nestjs_users ; cancel_nestjs_users');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /take the workspace's password from the app's settings \(\.webship-nestjs\/env\), written at the build: there are none to add/);
  assert.match(r.stdout, /are the demo's own: there are none to remove/);
});

const hook = (p: { dir: string; root: string; scripts: string }) =>
  bash(`cd ${p.dir} && testing_configure_nestjs ${p.dir}`, { WORKSPACE_ROOT: p.root, WORKSPACE_SCRIPTS: p.scripts, doc_name: 'dev', PROJECT_NAME: 'app1' });

/** The configuration cucumber-js would load from a project's cucumber.js. */
function loaded(dir: string, env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, ['-e', `const c = require(${JSON.stringify(path.join(dir, 'cucumber.js'))}).default; console.log(JSON.stringify(c))`], { encoding: 'utf8', env: { ...process.env, ...env } });
  assert.strictEqual(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test('the testing hook adds the step pack, the demo\'s accounts and its sign-in, and a first feature, once', () => {
  const p = project('demo');
  const r = hook(p);
  assert.strictEqual(r.status, 0, r.stderr + r.stdout);
  const pkg = JSON.parse(fs.readFileSync(path.join(p.dir, 'package.json'), 'utf8'));
  assert.strictEqual(pkg.devDependencies['@webship-js/nestjs-steps'], '^2.0.0');
  assert.strictEqual(pkg.devDependencies['webship-js'], '^2.0.20', 'what was there stays');
  const cucumber = fs.readFileSync(path.join(p.dir, 'cucumber.js'), 'utf8');
  const lines = cucumber.split('\n');
  const core = lines.findIndex((l) => l.includes('node_modules/webship-js/tests/step-definitions'));
  assert.strictEqual(lines[core + 1], "      'node_modules/@webship-js/nestjs-steps/tests/step-definitions/*.js',", 'the pack is listed right after webship-js');
  const config = loaded(p.dir, { NESTJS_ADMIN_PASSWORD: '', NESTJS_EDITOR_PASSWORD: 'from-the-environment' });
  assert.strictEqual(config.require.length, 3);
  assert.deepStrictEqual(config.paths, ['tests/features/**/*.feature']);
  assert.strictEqual(config.worldParameters.users.admin.username, 'admin');
  assert.strictEqual(config.worldParameters.users.editor.username, 'editor');
  assert.strictEqual(config.worldParameters.users.editor.password, 'from-the-environment', 'a password in the environment wins');
  assert.ok(config.worldParameters.users.admin.password, 'else the workspace\'s, the one the build gave the demo');
  assert.deepStrictEqual(config.worldParameters.nestjs, { signIn: { path: '/v1/auth/login' }, document: '/api-json', docs: '/api' });
  assert.strictEqual(config.worldParameters.launchUrl, 'http://localhost:8080', 'the address is the core\'s to set');
  assert.strictEqual(fs.readFileSync(path.join(p.dir, 'playwright.config.ts'), 'utf8'), PLAYWRIGHT, 'the browser\'s arguments are the project\'s');
  assert.strictEqual(fs.readFileSync(path.join(p.dir, 'tests', 'features', 'site.feature'), 'utf8'), read('testing/site.feature'));
  assert.match(r.stdout, /cucumber\.js: the demo's accounts admin and editor \(NESTJS_ADMIN_PASSWORD, NESTJS_EDITOR_PASSWORD\)/);
  assert.match(r.stdout, /cucumber\.js: the demo's sign-in, \/v1\/auth\/login/);
  assert.match(r.stdout, /tests\/features\/site\.feature: a first feature for the demo/);
  assert.doesNotMatch(r.stdout + r.stderr, /dD\.123123ddd/, 'no password is printed');
  // Again, after a person changed the feature: nothing is doubled, nothing is reset.
  fs.writeFileSync(path.join(p.dir, 'tests', 'features', 'site.feature'), 'Feature: mine\n');
  const again = hook(p);
  assert.strictEqual(again.status, 0);
  assert.doesNotMatch(again.stdout, /package\.json:|cucumber\.js:|tests\/features\/site\.feature:/, 'a second run adds nothing');
  assert.strictEqual(fs.readFileSync(path.join(p.dir, 'cucumber.js'), 'utf8'), cucumber);
  assert.strictEqual(fs.readFileSync(path.join(p.dir, 'tests', 'features', 'site.feature'), 'utf8'), 'Feature: mine\n');
});

test('an app of your own gets the step pack, and no accounts, sign-in or first feature: it has its own', () => {
  const p = project('own');
  const r = hook(p);
  assert.strictEqual(r.status, 0, r.stderr + r.stdout);
  const cucumber = fs.readFileSync(path.join(p.dir, 'cucumber.js'), 'utf8');
  assert.match(cucumber, /@webship-js\/nestjs-steps\/tests\/step-definitions/);
  assert.doesNotMatch(cucumber, /users:|nestjs:/, 'its accounts and its sign-in are its own to name');
  assert.ok(!fs.existsSync(path.join(p.dir, 'tests', 'features', 'site.feature')));
  assert.match(r.stdout, /the app is not the demo template, so no first feature is written/);
});

test('the testing hook waits for the testing stack: without cucumber.js it says to run the setup again', () => {
  const p = project('demo');
  fs.rmSync(path.join(p.dir, 'cucumber.js'));
  const r = hook(p);
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout, /cucumber\.js is not here yet/);
});

test('the testing hook leaves any other project alone', () => {
  const p = project('drupal');
  const r = hook(p);
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, '');
  assert.strictEqual(fs.readFileSync(path.join(p.dir, 'cucumber.js'), 'utf8'), SCAFFOLD);
  assert.ok(!fs.existsSync(path.join(p.dir, 'tests')));
});

const SERVE = 'while [ ! -f /var/www/html/.webship-nestjs/serve.sh ]; do sleep 2; done; exec bash /var/www/html/.webship-nestjs/serve.sh';

test('the app\'s container waits for the builder\'s serve script, then runs it', () => {
  const r = bash('nestjs_serve_command');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout.trim(), SERVE);
  assert.doesNotMatch(r.stdout, / ;/, 'no space before a ";": DDEV\'s supervisor reads " ;" as a comment');
});

test('the serve script reads the app\'s settings as an env file is read, never through the shell, then runs the app\'s own start', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nestjs-serve-'));
  const r = bash(`nestjs_write_serve ${dir} dist/main`);
  assert.strictEqual(r.status, 0, r.stderr);
  const serve = fs.readFileSync(path.join(dir, '.webship-nestjs', 'serve.sh'), 'utf8');
  const lines = serve.trim().split('\n');
  assert.strictEqual(lines[2], 'cd /var/www/html/app || exit 1');
  assert.strictEqual(lines[4], 'exec node dist/main', 'the app\'s own start, from its folder');
  // The loader, on a settings file with a space and a command in a value: both are taken as they are.
  const env = path.join(dir, 'env');
  const marker = path.join(dir, 'ran');
  fs.writeFileSync(env, `# a comment\nPORT=3000\n\nNESTJS_ADMIN_PASSWORD=a b $(touch ${marker})\n`);
  const loader = lines[3].replace('/var/www/html/.webship-nestjs/env', env);
  const run = spawnSync('bash', ['-c', `${loader}\necho "$PORT|$NESTJS_ADMIN_PASSWORD"`], { encoding: 'utf8' });
  assert.strictEqual(run.status, 0, run.stderr);
  assert.strictEqual(run.stdout.trim(), `3000|a b $(touch ${marker})`);
  assert.ok(!fs.existsSync(marker), 'nothing in a value is run');
});

test('the app\'s settings are the project user\'s only: its port, and the demo\'s passwords for the demo alone', () => {
  for (const demo of ['yes', 'no']) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nestjs-env-'));
    const r = bash(`nestjs_write_env ${dir} ${demo}`);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.strictEqual(r.stdout, '', 'nothing is printed');
    const file = path.join(dir, '.webship-nestjs', 'env');
    assert.strictEqual(fs.statSync(file).mode & 0o777, 0o600);
    assert.strictEqual(fs.statSync(path.dirname(file)).mode & 0o777, 0o700);
    const env = fs.readFileSync(file, 'utf8');
    assert.match(env, /^PORT=3000$/m);
    if (demo === 'yes') {
      assert.match(env, /^NESTJS_ADMIN_PASSWORD=.+$/m);
      assert.match(env, /^NESTJS_EDITOR_PASSWORD=.+$/m);
    } else {
      assert.doesNotMatch(env, /PASSWORD/, 'an app of your own keeps its own accounts');
    }
  }
});

test('the file the app\'s start runs is its start:prod\'s, else the build\'s dist/main', () => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'nestjs-main-'));
  const main = () => bash(`nestjs_main ${app}`).stdout.trim();
  assert.strictEqual(main(), '', 'no build: nothing to run');
  fs.mkdirSync(path.join(app, 'dist', 'apps', 'api'), { recursive: true });
  fs.writeFileSync(path.join(app, 'dist', 'main.js'), '');
  fs.writeFileSync(path.join(app, 'dist', 'apps', 'api', 'main.js'), '');
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ scripts: { 'start:prod': 'node dist/main' } }));
  assert.strictEqual(main(), 'dist/main', 'the skeleton\'s start:prod');
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ scripts: { 'start:prod': 'node dist/apps/api/main' } }));
  assert.strictEqual(main(), 'dist/apps/api/main', 'a monorepo\'s app');
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ scripts: { 'start:prod': 'nest start' } }));
  assert.strictEqual(main(), 'dist/main', 'a start:prod that is not node <file>: the build\'s dist/main');
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ scripts: { 'start:prod': 'node dist/gone' } }));
  assert.strictEqual(main(), 'dist/main', 'a file the build did not leave: the build\'s dist/main');
});

const PACKAGES = JSON.stringify({ lines: { 12: { cli: '12.0.15', packages: { '@nestjs/swagger': '12.1.3', hbs: '4.2.0' } }, 11: { cli: '11.0.24', packages: { '@nestjs/swagger': '11.4.8', hbs: '4.2.0' } } } });

test('the demo\'s packages are the ones the pack names for the line', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nestjs-packages-')), 'packages.json');
  fs.writeFileSync(file, PACKAGES);
  assert.strictEqual(bash(`nestjs_demo_packages ${file} 12`).stdout.trim(), '@nestjs/swagger@12.1.3 hbs@4.2.0');
  assert.strictEqual(bash(`nestjs_demo_packages ${file} 11`).stdout.trim(), '@nestjs/swagger@11.4.8 hbs@4.2.0');
  assert.strictEqual(bash(`nestjs_demo_packages ${file} 10`).stdout.trim(), '');
  assert.strictEqual(bash(`nestjs_demo_packages ${file}.gone 12`).stdout.trim(), '');
});

test('on DDEV the router sends the address to the app\'s server, a daemon that waits for the serve script', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nestjs-ddev-'));
  const r = bash(`nestjs_write_ddev_config ${root} 'the skeleton of @nestjs/cli 12.0.15 (NestJS 12)'`);
  assert.strictEqual(r.status, 0, r.stderr);
  const yaml = fs.readFileSync(path.join(root, '.ddev', 'config.nestjs.yaml'), 'utf8');
  assert.match(yaml, /web_extra_exposed_ports:\n  - name: nestjs\n    container_port: 3000\n    http_port: 80\n    https_port: 443/);
  assert.ok(yaml.includes(`web_extra_daemons:\n  - name: nestjs\n    command: "bash -c '${SERVE}'"\n    directory: /var/www/html`), yaml);
  assert.match(yaml, /^# app: the skeleton of @nestjs\/cli 12\.0\.15 \(NestJS 12\)$/m);
  assert.ok(!fs.existsSync(path.join(root, '.ddev', 'web-build')), 'the web image is DDEV\'s own: Node.js comes with the project\'s nodejs_version');
});

const SKELETON = '{"name":"app","scripts":{"build":"nest build","start:prod":"node dist/main"},"dependencies":{"@nestjs/core":"^12.0.0"}}';

/** A build of app1 in a fresh workspace folder, with `ddev` and the core's helpers recorded; `layer` stands for the
 * core's runtime layer (fun-runtime.sh), as far as the builder asks it. The recorder makes the files the commands in
 * the container would: the skeleton, the demo over it (with the pack's packages.json), the copied app (its package.json
 * from PKGJSON, its lock file LOCK), the build (BUILD: yes, or nothing). */
function build(opts: { layer?: string; env?: Record<string, string> } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nestjs-build-'));
  fs.mkdirSync(path.join(root, 'dev'), { recursive: true });
  const scripts = path.join(root, 'core', 'scripts');
  fs.mkdirSync(path.join(scripts, 'plugins', 'nestjs'), { recursive: true });
  const log = path.join(root, 'ddev.log');
  const project = path.join(root, 'dev', 'app1');
  const app = path.join(project, 'app');
  fs.writeFileSync(path.join(root, 'packages.json'), PACKAGES);
  const script = [
    'trim_project_name() { :; } ; drop_database() { :; } ; ddev_up() { ddev "$@" ; } ; ddev_nodejs_version() { echo 24 ; }',
    `ddev() { echo "ddev $*" >> ${log} ; case "$*" in`,
    `  *"@nestjs/cli@"*" new app "*) mkdir -p ${app}/src && printf '%s' '${SKELETON}' > ${app}/package.json && echo 'await app.listen(3000);' > ${app}/src/main.ts ;;`,
    `  *"npm pack --silent"*) touch ${app}/src/docs.ts && printf '%s' "${DEMO_MAIN.trim()}" > ${app}/src/main.ts && mkdir -p ${app}/views && touch ${app}/views/shop.hbs && cp ${root}/packages.json ${project}/.webship-nestjs/demo-packages.json ;;`,
    `  *"cp -a '/tmp/nestjs-source/"*) mkdir -p ${app} && printf '%s' "$PKGJSON" > ${app}/package.json && { [ -z "$LOCK" ] || touch ${app}/$LOCK ; } ;;`,
    `  *" run build"*) [ "$BUILD" = yes ] && mkdir -p ${app}/dist && touch ${app}/dist/main.js ;;`,
    'esac ; return 0 ; }',
    opts.layer || '',
    'PROJECT_NAME=app1',
    'nestjs_build',
  ].join('\n');
  const r = spawnSync('bash', ['-c', `source ${FUNCTIONS}\n${script}`], { encoding: 'utf8', env: { ...process.env, WORKSPACE_ROOT: root, WORKSPACE_SCRIPTS: scripts, doc_name: 'dev', INSTALL: 'yes', PKGJSON: '', LOCK: '', BUILD: 'yes', ...(opts.env || {}) } });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  const own = path.join(project, '.webship-nestjs');
  const file = (f: string) => (fs.existsSync(path.join(own, f)) ? fs.readFileSync(path.join(own, f), 'utf8') : '');
  return { r, calls, root, log, project, serve: file('serve.sh'), env: file('env') };
}

test('a new app: the skeleton of the pinned command-line tool with the demo of the pinned pack, built in the container, served by its own start', () => {
  const b = build();
  assert.strictEqual(b.r.status, 0, b.r.stderr + b.r.stdout);
  assert.match(b.calls, /^ddev config --project-type=generic --webserver-type=generic --docroot= --project-name=app1 --omit-containers=db --nodejs-version=24$/m);
  assert.ok(fs.readFileSync(path.join(b.project, '.ddev', 'config.nestjs.yaml'), 'utf8').includes(SERVE), 'the daemon runs the serve script');
  assert.match(b.calls, /^ddev start -y$/m);
  assert.match(b.calls, /^ddev exec -d \/var\/www\/html npx --yes @nestjs\/cli@12\.0\.15 new app --package-manager npm --skip-git --skip-install --no-observe --skip-skills$/m, 'the app holds only what it runs: no observability package, no agent skills');
  assert.match(b.calls, /^ddev exec -d \/var\/www\/html rm -rf \/tmp\/nestjs-demo && mkdir -p \/tmp\/nestjs-demo && cd \/tmp\/nestjs-demo && npm pack --silent @webship-js\/nestjs-steps@2\.0\.0 > \/dev\/null && tar -xzf \.\/\*\.tgz && test -d package\/demo\/src && /m);
  assert.match(b.calls, /rm -rf \/var\/www\/html\/app\/src\/app\.service\.ts \/var\/www\/html\/app\/src\/app\.controller\.spec\.ts \/var\/www\/html\/app\/test && cp -a package\/demo\/src\/\. \/var\/www\/html\/app\/src\/ && cp -a package\/demo\/views \/var\/www\/html\/app\/ /, 'the demo goes over the skeleton, in place of its example');
  assert.match(b.calls, /^ddev exec -d \/var\/www\/html\/app npm install --no-audit --no-fund --save-exact @nestjs\/swagger@12\.1\.3 hbs@4\.2\.0$/m, 'the packages the pack names for the line, at their exact versions');
  assert.match(b.calls, /^ddev exec -d \/var\/www\/html\/app npm run build$/m);
  const order = ['ddev start', '@nestjs/cli@12.0.15 new', 'npm pack', 'npm install', 'npm run build'].map((s) => b.calls.indexOf(s));
  assert.deepStrictEqual([...order].sort((x, y) => x - y), order, 'made in the container once it runs, the demo over the skeleton, then installed and built');
  assert.ok(!fs.existsSync(path.join(b.project, '.webship-nestjs', 'demo-packages.json')), 'the pack\'s list of packages is not kept');
  assert.match(b.serve, /^exec node dist\/main$/m, 'the app\'s own start');
  assert.match(b.env, /^NESTJS_ADMIN_PASSWORD=.+$/m, 'the demo\'s accounts get the workspace\'s password');
  assert.match(b.r.stdout, /The app's own start serves it: node dist\/main, on port 3000; the demo's accounts, admin and editor, have the workspace's password\./);
  assert.doesNotMatch(b.r.stdout + b.r.stderr, /dD\.123123ddd/, 'no password is printed');
  assert.match(b.calls, /curl -sS -o \/dev\/null http:\/\/127\.0\.0\.1:3000\//, '--install waits for the app\'s server');
  assert.match(b.r.stdout, /^Go to https:\/\/app1\.ddev\.site$/m);
  assert.match(b.r.stdout, /dev app1 is served: the NestJS app in app\/ \(the skeleton of @nestjs\/cli 12\.0\.15 \(NestJS 12\), with the demo of @webship-js\/nestjs-steps 2\.0\.0\)\./);
  assert.doesNotMatch(b.calls, /^ddev stop/m, 'with --install the app stays served');
  assert.doesNotMatch(b.calls, /git clone|@latest/, 'nothing is cloned, nothing is taken at latest');
  assert.doesNotMatch(b.calls, /@nestjs\/skills/, 'no agent skills without --with-skills');
});

test('--line 11: the command-line tool of 11 and the packages the pack names for 11', () => {
  const b = build({ env: { LINE: '11' } });
  assert.strictEqual(b.r.status, 0, b.r.stderr + b.r.stdout);
  assert.match(b.calls, /npx --yes @nestjs\/cli@11\.0\.24 new app --package-manager npm --skip-git --skip-install$/m, 'the tool of 11 adds neither, and has no such flags');
  assert.match(b.calls, /npm install --no-audit --no-fund --save-exact @nestjs\/swagger@11\.4\.8 hbs@4\.2\.0$/m);
  assert.match(b.r.stdout, /\(the skeleton of @nestjs\/cli 11\.0\.24 \(NestJS 11\), with the demo of @webship-js\/nestjs-steps 2\.0\.0\)/);
});

test('--with-skills keeps the framework\'s agent skills on NestJS 12, and is refused with --source or on 11', () => {
  const b = build({ env: { WITH_SKILLS: 'yes' } });
  assert.strictEqual(b.r.status, 0, b.r.stderr + b.r.stdout);
  assert.match(b.calls, /^ddev exec -d \/var\/www\/html npx --yes @nestjs\/cli@12\.0\.15 new app --package-manager npm --skip-git --skip-install --no-observe --skills all$/m, 'the skills of every agent the tool knows, still no observability package');
  assert.match(b.calls, /^ddev exec -d \/var\/www\/html\/app npx --yes @nestjs\/skills@0\.1\.4 add --agent all$/m, 'the skills themselves, pinned, once the packages are installed');
  assert.ok(b.calls.indexOf('npm install') < b.calls.indexOf('@nestjs/skills@'), 'after the packages');
  assert.match(b.r.stdout, /\(the skeleton of @nestjs\/cli 12\.0\.15 \(NestJS 12\), with the demo of @webship-js\/nestjs-steps 2\.0\.0, with the framework's agent skills\)/);
  for (const [env, message] of [
    [{ WITH_SKILLS: 'yes', SOURCE: 'https://example.com/app.git' }, /--with-skills is for a new app: an app of your own \(--source\) has what it has\./],
    [{ WITH_SKILLS: 'yes', LINE: '11' }, /--with-skills is for NestJS 12: the command-line tool of 11 adds no agent skills\./],
  ] as Array<[Record<string, string>, RegExp]>) {
    const refused = build({ env });
    assert.strictEqual(refused.r.status, 1, JSON.stringify(env));
    assert.match(refused.r.stdout, message);
    assert.strictEqual(refused.calls, '', 'no ddev command ran');
  }
});

test('without --install the app is built and the project stopped; --template minimal is the skeleton alone', () => {
  const b = build({ env: { INSTALL: '', TEMPLATE: 'minimal' } });
  assert.strictEqual(b.r.status, 0, b.r.stderr + b.r.stdout);
  assert.match(b.calls, /@nestjs\/cli@12\.0\.15 new app --package-manager npm --skip-git --skip-install --no-observe --skip-skills$/m);
  assert.doesNotMatch(b.calls, /npm pack/, 'no demo');
  assert.match(b.calls, /^ddev exec -d \/var\/www\/html\/app npm install --no-audit --no-fund$/m, 'the skeleton\'s own packages');
  assert.doesNotMatch(b.env, /PASSWORD/, 'the skeleton has no accounts');
  assert.match(b.calls, /^ddev stop$/m, 'ddev stop takes no -y');
  assert.match(b.r.stdout, /dev app1 is ready: the NestJS app in app\/ \(the skeleton of @nestjs\/cli 12\.0\.15 \(NestJS 12\)\)\./);
  assert.match(b.r.stdout, /Serve it with: cd app1 && ddev start/);
});

const OWN = '{"name":"own","scripts":{"build":"nest build","start:prod":"node dist/main"},"dependencies":{"@nestjs/core":"^11.1.0"}}';

test('an app of your own: cloned in the container, installed, built and served by its own start', () => {
  const b = build({ env: { SOURCE: 'https://example.com/app.git', REF: 'main', PKGJSON: OWN, LOCK: 'package-lock.json' } });
  assert.strictEqual(b.r.status, 0, b.r.stderr + b.r.stdout);
  assert.match(b.calls, /^ddev exec rm -rf \/tmp\/nestjs-source && git clone --quiet --depth 1 --branch 'main' 'https:\/\/example\.com\/app\.git' \/tmp\/nestjs-source$/m);
  assert.match(b.calls, /^ddev exec -d \/var\/www\/html\/app npm install$/m);
  assert.match(b.calls, /^ddev exec -d \/var\/www\/html\/app npm run build$/m);
  assert.doesNotMatch(b.calls, /@nestjs\/cli|npm pack/, 'nothing is made: the app is the repository\'s');
  assert.match(b.serve, /^exec node dist\/main$/m);
  assert.doesNotMatch(b.env, /PASSWORD/, 'an app of your own keeps its own accounts');
  assert.match(b.r.stdout, /The app's own start serves it: node dist\/main, on port 3000\.$/m);
  assert.match(b.r.stdout, /dev app1 is served: the NestJS app in app\/ \(https:\/\/example\.com\/app\.git \(main\)\)\./);
});

test('an app of your own with pnpm or yarn: installed and built through corepack', () => {
  for (const [lock, pm] of [['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn']]) {
    const b = build({ env: { SOURCE: 'https://example.com/app.git', PKGJSON: OWN, LOCK: lock } });
    assert.strictEqual(b.r.status, 0, b.r.stderr + b.r.stdout);
    assert.match(b.calls, new RegExp(`^ddev exec -d /var/www/html/app COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack ${pm} install$`, 'm'));
    assert.match(b.calls, new RegExp(`^ddev exec -d /var/www/html/app COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack ${pm} run build$`, 'm'));
  }
});

test('a build that leaves nothing the app\'s start runs stops with a message, and serves nothing', () => {
  const b = build({ env: { BUILD: '' } });
  assert.strictEqual(b.r.status, 1);
  assert.match(b.r.stdout, /The build left no file the app's start runs \(its start:prod, node <file>, or dist\/main\.js\): the builder cannot serve it\./);
  assert.strictEqual(b.serve, '', 'no serve script');
});

test('an app that is not a NestJS app, takes packages of its repository\'s workspace, or needs Bun stops the build with a message', () => {
  for (const [env, message] of [
    [{ PKGJSON: '{"dependencies":{"express":"^5.0.0"}}' }, /is not a NestJS app \(no @nestjs\/core in its package\.json\)/],
    [{ PKGJSON: '{"dependencies":{"@nestjs/core":"^12.0.0","shared":"workspace:*"}}' }, /takes packages of a workspace of its repository/],
    [{ PKGJSON: OWN, LOCK: 'bun.lock' }, /installed with Bun \(its lock file\), which is not in the app's container/],
  ] as Array<[Record<string, string>, RegExp]>) {
    const b = build({ env: { SOURCE: 'https://example.com/app.git', ...env } });
    assert.strictEqual(b.r.status, 1, JSON.stringify(env));
    assert.match(b.r.stdout, message);
    assert.doesNotMatch(b.calls, / install$| run build$/m, 'nothing is installed or built');
  }
});

test('--template or --line with --source, an unknown template or line, --path without --source, a path out of the repository, or a bad project name stop the build before anything is made', () => {
  for (const [env, message] of [
    [{ TEMPLATE: 'minimal', SOURCE: 'https://example.com/app.git' }, /--template makes a new app, and --source takes an app of your own: give one of them\./],
    [{ LINE: '11', SOURCE: 'https://example.com/app.git' }, /--line picks the release of a new app, and an app of your own \(--source\) has its own: give one of them\./],
    [{ TEMPLATE: 'library' }, /--template takes demo or minimal/],
    [{ LINE: '10' }, /--line takes 12 \(the latest, the default\) or 11 \(the last of 11\)\./],
    [{ APP_PATH: 'api' }, /--path names a folder of the repository given with --source: give --source too\./],
    [{ SOURCE: 'https://example.com/app.git', APP_PATH: '../etc' }, /take a repository, a branch or tag, and a folder inside the repository/],
    [{ SOURCE: "https://example.com/app.git'; rm -rf /" }, /take a repository, a branch or tag, and a folder inside the repository/],
  ] as Array<[Record<string, string>, RegExp]>) {
    const b = build({ env });
    assert.strictEqual(b.r.status, 1, JSON.stringify(env));
    assert.match(b.r.stdout, message);
    assert.strictEqual(b.calls, '', 'no ddev command ran');
    assert.ok(!fs.existsSync(b.project), 'no project folder was made');
  }
  const b = spawnSync('bash', ['-c', `source ${FUNCTIONS}\ntrim_project_name() { :; } ; ddev() { echo ran ; } ; PROJECT_NAME=App_1 ; nestjs_build`], { encoding: 'utf8', env: { ...process.env, WORKSPACE_ROOT: os.tmpdir(), doc_name: 'dev' } });
  assert.strictEqual(b.status, 1);
  assert.match(b.stdout, /The project name App_1 must be small letters, digits and dashes/);
  assert.doesNotMatch(b.stdout, /^ran$/m);
});

/** The core's runtime layer, as far as the builder asks it: the runtime, the address, the claim, the stack. */
const layer = (rt: string, url: string) => [
  `runtime_of() { echo ${rt} ; }`,
  `rt_url() { echo ${url} ; }`,
  'rt_claim() { echo "rt_claim $*" >> "$WORKSPACE_ROOT/ddev.log" ; }',
  'rt_stack() { echo "rt_stack $*" >> "$WORKSPACE_ROOT/ddev.log" ; }',
  'rt_web_build() { echo "rt_web_build $*" >> "$WORKSPACE_ROOT/ddev.log" ; cat > /dev/null ; }',
  'rt_serve() { echo "rt_serve $1" >> "$WORKSPACE_ROOT/ddev.log" ; printf "%s\\n" "$2" > "$WORKSPACE_ROOT/serve.txt" ; }',
].join(' ; ');

test('on DDEV the build runs the same commands with the runtime layer as without it', () => {
  const without = build();
  const withLayer = build({ layer: layer('ddev', 'https://app1.ddev.site') });
  for (const b of [without, withLayer]) {
    assert.strictEqual(b.r.status, 0, b.r.stderr + b.r.stdout);
    assert.doesNotMatch(b.calls, /rt_claim|rt_stack|rt_serve/, 'the language stack is for the other runtimes');
  }
  assert.strictEqual(withLayer.calls.split(withLayer.root).join(''), without.calls.split(without.root).join(''), 'the same ddev commands, to the letter');
  assert.strictEqual(withLayer.serve, without.serve, 'the same serve script');
});

for (const [rt, url] of [['docker', 'http://127.0.0.1:43210'], ['podman', 'http://127.0.0.1:43211'], ['kubernetes', 'http://172.18.0.2:30080']]) {
  test(`on ${rt}: the claim, Node.js's own image at the workspace's version, the app's server as the web container's own; never a ddev.site`, () => {
    const b = build({ layer: layer(rt, url), env: { RUNTIME: rt } });
    assert.strictEqual(b.r.status, 0, b.r.stderr + b.r.stdout);
    assert.match(b.calls, /^ddev config --project-type=generic --webserver-type=generic --docroot= --project-name=app1 --omit-containers=db --auto$/m);
    assert.match(b.calls, /^rt_claim nestjs$/m);
    assert.match(b.calls, /^rt_stack node 24$/m);
    assert.match(b.calls, /^rt_serve 3000$/m);
    assert.doesNotMatch(b.calls, /rt_web_build/, 'Node.js\'s image and the stack\'s layer carry all the app needs');
    assert.strictEqual(fs.readFileSync(path.join(b.root, 'serve.txt'), 'utf8').trim(), SERVE);
    assert.ok(!fs.existsSync(path.join(b.project, '.ddev')), 'no .ddev folder: it would make the project a DDEV one');
    assert.ok(b.calls.indexOf('ddev config') < b.calls.indexOf('rt_claim nestjs'), 'the claim comes after the runtime\'s files are written');
    assert.match(b.calls, /@nestjs\/cli@12\.0\.15 new app /, 'the app is made in the container, as on DDEV');
    assert.match(b.calls, /npm pack --silent @webship-js\/nestjs-steps@2\.0\.0/, 'with the same demo');
    assert.match(b.r.stdout, new RegExp(`^Go to ${url.replace(/[.:/]/g, '\\$&')}$`, 'm'));
    assert.doesNotMatch(b.r.stdout, /ddev\.site/, 'no message names a DDEV address');
  });
}

test('--runtime on a core without the runtime layer is refused, and nothing is started', () => {
  const b = build({ env: { RUNTIME: 'docker' } });
  assert.strictEqual(b.r.status, 1);
  assert.match(b.r.stdout, /--runtime docker needs a Webship Workspace with the container runtimes \(webship\/workspace#694\)/);
  assert.strictEqual(b.calls, '', 'no ddev command ran');
  assert.ok(!fs.existsSync(b.project), 'no project folder was made');
});

for (const rt of ['lando', 'docksal']) {
  test(`a runtime this builder is not proven on (${rt}, the workspace's setting) stops the build before anything is made`, () => {
    const b = build({ layer: layer(rt, 'http://127.0.0.1:43212') });
    assert.strictEqual(b.r.status, 1);
    assert.match(b.r.stdout, new RegExp(`builds on DDEV, Docker Compose, Podman and Kubernetes for now \\(--runtime ddev, docker, podman or kubernetes\\), not on ${rt}`));
    assert.strictEqual(b.calls, '', 'no ddev command ran');
    assert.ok(!fs.existsSync(b.project), 'no project folder was made');
  });
}

test('a project of the builder is known by DDEV\'s file, else by the core\'s rt_is_platform', () => {
  let r = bash('rt_is_platform() { echo "asked $*" ; return 0 ; } ; nestjs_is_project /x/app1');
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout.trim(), 'asked /x/app1 nestjs');
  r = bash('rt_is_platform() { return 1 ; } ; nestjs_is_project /x/app1');
  assert.strictEqual(r.status, 1);
  const p = project('demo');
  assert.strictEqual(bash(`nestjs_is_project ${p.dir}`).status, 0, 'without the layer, .ddev/config.nestjs.yaml says so');
  fs.rmSync(path.join(p.dir, '.ddev', 'config.nestjs.yaml'));
  assert.strictEqual(bash(`nestjs_is_project ${p.dir}`).status, 1);
});

test('the demo is known by its docs module, its shop\'s page and its global prefix', () => {
  const p = project('demo');
  const app = path.join(p.dir, 'app');
  assert.strictEqual(bash(`nestjs_is_demo ${app}`).status, 0);
  fs.writeFileSync(path.join(app, 'src', 'main.ts'), 'await app.listen(3000);\n');
  assert.strictEqual(bash(`nestjs_is_demo ${app}`).status, 1, 'an app with the same files but no /v1 prefix is not the demo');
  assert.strictEqual(bash(`nestjs_is_demo ${path.join(project('own').dir, 'app')}`).status, 1);
});

test('the package manager of an app is read from its lock file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nestjs-pm-'));
  const pm = () => bash(`nestjs_package_manager ${dir}`).stdout.trim();
  assert.strictEqual(pm(), 'npm', 'no lock file: npm');
  for (const [lock, wanted] of [['package-lock.json', 'npm'], ['yarn.lock', 'yarn'], ['pnpm-lock.yaml', 'pnpm'], ['bun.lockb', 'pnpm']]) {
    fs.writeFileSync(path.join(dir, lock), '');
    assert.strictEqual(pm(), wanted, lock);
  }
  assert.strictEqual(bash('nestjs_pm npm').stdout.trim(), 'npm');
  assert.strictEqual(bash('nestjs_pm pnpm').stdout.trim(), 'COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack pnpm');
});

test('the builder takes the runtimes it is proven on, the two lines and the two templates, and never a flag that would take the name PATH', () => {
  const args = read('scripts/args/arg-nestjs.sh');
  assert.match(args, /choices=\['ddev', 'docker', 'podman', 'kubernetes'\]/);
  assert.match(args, /dest='RUNTIME',\n\s+default="_none_"/);
  assert.match(args, /'--line',\n\s+dest='LINE',\n\s+default="_none_",\n\s+choices=\['12', '11'\]/);
  assert.match(args, /'--with-skills',\n\s+dest='WITH_SKILLS',\n\s+action='store_true',\n\s+default=False,/);
  assert.match(args, /'--template',\n\s+dest='TEMPLATE',\n\s+default="_none_",\n\s+choices=\['demo', 'minimal'\]/);
  assert.match(args, /'--path',\n\s+dest='APP_PATH',/, '--path would otherwise set PATH');
  for (const help of args.match(/help='[^\n]*/g) || []) assert.match(help, /^help='[^']*'\)?$/, help);
  const src = read('scripts/functions/fun-nestjs.sh');
  assert.match(src, /^readonly NESTJS_RUNTIMES='ddev docker podman kubernetes';$/m);
  assert.match(src, /^readonly NESTJS_TEMPLATES='demo minimal';$/m);
  assert.match(src, /^readonly NESTJS_LINES='12 11';$/m);
});

test('the first feature names no framework or platform in the words of a step', () => {
  const feature = read('testing/site.feature');
  const steps = feature.split('\n').filter((l) => /^\s*(Given|When|Then|And|But) /.test(l));
  assert.ok(steps.length >= 10);
  for (const s of steps) assert.doesNotMatch(s.replace(/"[^"]*"/g, '""'), /nest|express|fastify|node|swagger|terminus|drupal|wordpress|joomla/i, s);
});
