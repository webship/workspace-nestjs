---
name: nestjs-scenarios
description: The phrases of the NestJS step pack (@webship-js/nestjs-steps) for webship-js, and the traps found on a real NestJS backend in the Webship Workspace — signing in through the backend's own sign-in address, its answers read as Nest writes them (accepted, a field refused by the ValidationPipe, not signed in, not allowed, a status and its message, a missing route), its health, its OpenAPI document and its docs (Swagger UI). Use when writing or fixing a Gherkin scenario for a NestJS app, choosing a step for one of its answers, or reading why one failed.
---

# nestjs-scenarios

The NestJS step pack, [`@webship-js/nestjs-steps`](https://github.com/webship/nestjs-steps), for an app of the
container-based (DDEV by default) Webship Workspace, built with `cmd-nestjs-project.sh` and set up for testing with
`bash cmd-tools-testing.sh <app>`. The requests are webship-js's own API steps; the pack signs them and reads their
answers. No phrase names the framework: they say "the backend".

## The book

For any automated functional testing in this work (a Gherkin feature, a step definition, choosing a
step, a test run and its failures), read the book *Automated Functional Testing Recipes* first.

- **Where.** Use the first that exists: `.claude/automated-functional-testing-recipes/` in the project,
  `~/.claude/automated-functional-testing-recipes/` (installed by webship/webship-js-ai-agent,
  webship/webship-js-skills or webship/ai-agents), or
  https://github.com/webship/webship-js-ai-agent/tree/2.0.x/automated-functional-testing-recipes
- **How.** Its `README.md` first, then the chapter that matches the task (one file per chapter,
  named by its subject), not the single complete file.
- **Which wins.** The installed webship-js package and the step pack are the source of truth for
  step phrasing. When they differ from the book, follow them and say so.
- **For NestJS.** Start with `ch11-api-testing-recipes.md` (requests, answers and their shapes),
  `ch10-authentication-authorization.md` (a token, who may do what, and a refusal) and
  `ch44-javascript-and-friendly-errors.md` (the browser's errors, and the refusals let through by their address).

## The phrases

Signing in, and the answers (the last one webship-js's API steps got):

| Phrase | What it checks |
| --- | --- |
| `Given I am signed in to the backend as "editor"` | The account's token, from the sign-in address, on every later request |
| `Given I am signed out of the backend` | The token taken off them |
| `Then the backend should have accepted the request` | A status from 200 to 299 |
| `Then the backend should have refused "price" with "must not be less than 0"` | A 400 whose list has the field's entry, with the reason |
| `Then the backend should have refused me as not signed in` | A 401 (`… as not allowed`: a 403) |
| `Then the backend should have answered 404 with "Product 99 not found"` | The status and Nest's message |
| `Then the backend should have found no route for the request` | A 404 `Cannot GET /x`, the request's own method and path |
| `Then the backend should be healthy` | A health answer: ok (`degraded`, `unhealthy` too) |
| `Then the backend's "memory_heap" check should be "up"` | One check of that answer |

The document and the docs:

| Phrase | What it checks or does |
| --- | --- |
| `Then the backend should document "POST /v1/products"` | The operation, in the OpenAPI document |
| `Then the backend should document "POST /v1/products" as needing a sign-in` | Its security |
| `Then the backend should document "POST /v1/products" with the required fields "name, price"` | Its body's fields |
| `Then the backend's answer should match its documented schema` | The last answer against its documented response |
| `When I open the backend's docs` | The docs, until their routes are drawn |
| `Then the backend's docs should list "GET /v1/products"` | A route the docs list |
| `When I authorize the backend's docs as "editor"` | The account's token, applied in the Authorize dialog |
| `When I sign out of the backend's docs` | Its Logout |
| `When I try out "GET /v1/products" in the backend's docs` | Try it out, Execute, and wait for the answer |
| `When I try out "POST /v1/products" in the backend's docs with:` | The same, with a body (a doc string) or the parameters (a table) |
| `Then the backend's docs should show the answer 201 saying "Webship test lamp"` | The answer the docs show |
| `When I save the "id" of the backend's docs' answer as placeholder "{{product}}"` | A value of that answer, for the steps after it |

## Traps

- **The global prefix is in every path.** The demo's API is under `/v1` (`/v1/products`, its sign-in
  `/v1/auth/login`); its docs and their document are outside it (`/api`, `/api-json`).
- **The ValidationPipe lists, a pipe of a parameter says one message.** `GET /v1/products/first` is refused by
  ParseIntPipe with one message (`Validation failed (numeric string is expected)`): read it with `answered 400 with
  "…"`, not with `refused "<field>" with "…"`.
- **A missing route has two forms.** Nest answers in JSON; on NestJS 12, Express answers a path outside the global
  prefix itself, with its own page. The step takes both.
- **A refusal in the docs is a browser error.** Let the exact ones a scenario asks for through by their status and
  address in `cucumber.js` (`javascript.ignore`), and keep the error mode at fail.
- **What a scenario adds, it removes.** Keep the id (`I save the JSON property "id" as placeholder "{{product}}"`, or
  from the docs' answer) and remove it as an account that may.
- **The token is masked in the docs' Curl box** once a try-out has answered; never try the sign-in route out in the
  docs with a real password.

## Examples

Three whole features, which pass on the demo (`bash cmd-nestjs-project.sh <app> --install`):

- `examples/answers.feature` — signing in, the ValidationPipe's refusals, the guards, a missing route.
- `examples/document.feature` — the OpenAPI document, and answers against it.
- `examples/docs.feature` — the docs: listed routes, a try-out before and after authorizing.
