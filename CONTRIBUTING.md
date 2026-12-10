# Contributing to skeld

Useful contributions make a service easier to build, clarify a guarantee, or fix an observable defect. Keep each change focused enough that a reviewer can understand the problem, the resulting behavior, and the evidence.

For a substantial API or behavior change, open an issue to discuss the use case and tradeoffs before building it. Small fixes and documentation corrections can go directly to a pull request. Report a bug, ask a question or propose a feature through the [issue forms](https://github.com/skeld-dev/skeld/issues/new/choose). Report a security problem privately, as the [security policy](.github/SECURITY.md) describes, and never in a public issue.

## Set up the checkout

Use the Node version pinned in [`.nvmrc`](.nvmrc) and pnpm 12.28.0, pinned in `package.json`. From the repository root:

```sh
pnpm install
pnpm run check
```

The repository uses pnpm workspaces and a single `pnpm-lock.yaml`. Use `pnpm install --frozen-lockfile` to reproduce the locked dependency graph. The [repository map](README.md#repository) identifies each workspace, and the [examples](examples/README.md) show how to run a service and client locally. Source execution uses `node --conditions=skeld-source` so imports resolve to the workspace's TypeScript source.

## Make a focused change

Use public APIs in examples and behavioral tests. Keep related cases together under the [test category](tests/README.md#layout) that owns the behavior. A regression check should expose the original defect and pass after the fix; include a valid control so an unrelated failure cannot masquerade as success. Do not add tests that merely repeat implementation steps or weaken an expectation to make a failing check pass.

Explain changed public behavior in the same pull request. Public API pages are generated from source documentation, while guides explain how to use the behavior. See [writing and checking documentation](docs/maintainers/writing-docs.md) for source ownership, example checks, and diagram guidance.

## Follow the code around you

New code should read like the code beside it. A review holds a change to these conventions:

- **Layout.** One concern per module folder. No `index.ts` and no barrel files; import a module by its `.ts` path. A package's `exports` map is its only public surface.
- **File headers.** Every source file opens with two comment lines: `// Does:` for the file's one job, and `// Holds:` for what it guarantees and a change must not break.
- **Comments inside a file.** One labelled line, `Does:`, `Holds:` or `Why:`, and only where the code cannot say it. A `Why:` gives a reason, never a description of the next line. No `TODO` and no commented-out code.
- **Public API.** Every exported symbol carries a doc comment of at most three lines: what it is, the rules its signature cannot show, and one example that runs. `pnpm run api-check` checks them.
- **Dependencies.** The four packages contain no third-party code. Discuss a change that needs one in an issue first.
- **Checks at the boundary.** Validate untrusted input where it enters and trust the typed code inside; do not repeat a check further in.

## Check the affected behavior

For a code change, start with the relevant category, then run the ordinary suite and repository checks:

```sh
pnpm test contracts
pnpm test
pnpm run lint
pnpm run knip
```

Replace `contracts` with the category your change affects. `pnpm test` builds and runs ordinary correctness checks. The [test guide](tests/README.md#run) explains individual scripts, diagnostic mode, and the separate integrations.

For documentation-only changes, check links, formatting, and any examples or claims you changed. Follow the [documentation checks](docs/maintainers/writing-docs.md#verify-the-claims-that-changed); rerunning unrelated runtime tests is not a substitute for checking a snippet or its explanation.

Performance measurements are separate from correctness tests and need a quiet host. Use the [benchmark guide](benchmarks/README.md) when the change calls for a measurement, and report the environment and workload with any performance claim.

## Pass the pull request checks

The pull request is the only gate. All testing and scanning happens there, and nothing is tested again after it merges. To merge, a pull request must be up to date with `main` and pass `Checks`, the final job of the CI workflow.

Before you open one, run the static analysis that the pull request runs, with the same rules:

```sh
pnpm run sast
```

It runs the Semgrep rules in `.semgrep` over the core and auth sources, then CodeQL with `.github/codeql/codeql-config.yml`, and exits non-zero on any finding, printed as `path:line rule-id`. It needs Semgrep 1.189.0 and the CodeQL CLI 2.27.6 on your `PATH`; when either is missing or at another version, it says which and how to install it. CodeQL is free to use on this repository because it is open source. A CodeQL run takes about three minutes.

Then run the test group your change affects, for example `pnpm test runtime`.

## Submit a pull request

Describe the concrete problem and the resulting behavior. Include reproduction steps when they help, the checks you ran, and any checks you could not run. Call out changes to public contracts, defaults, resource limits, or disclosure behavior so reviewers can assess their effect on existing applications.

Keep unrelated refactoring and generated output out of the diff. When a public API doc comment changes, regenerate its reference with `pnpm run api-docs` and include the resulting pages. Never include credentials or private request data in fixtures, logs, or screenshots.

## Who merges

The maintainers review and merge every pull request. A pull request merges when it is up to date with `main`, `Checks` has passed and a maintainer accepts it.
