<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

## Local mobile development

- When asked to run the app without a platform, use the iOS simulator. Android is opt-in.
- Use an iPhone simulator running **iOS 27**, not the older iOS 18 runtime. `pnpm start`, `pnpm ios`, and `pnpm --filter mobile ios` select an available iOS 27 iPhone, preferring one already booted.
- `pnpm dev --filter=mobile` and `pnpm --filter mobile start` use the same iOS default. `pnpm --filter mobile start:metro` starts only the development server.
- An explicit `--device` argument overrides automatic simulator selection.

## Versioning

- The app version follows semantic versioning (`major.minor.patch`) in `apps/mobile/app.json` (`version`, kept in sync with `apps/mobile/package.json`) and is displayed on screen in the mobile/web app.
- Every change to application behavior, UI, or code must bump the version number appropriately:
  - **major**: breaking changes or major architectural/UX overhauls
  - **minor**: new features or meaningful user-visible behavior changes
  - **patch**: bug fixes, visual polish, or small internal improvements
- Always report the resulting version number (e.g., `1.0.0 -> 1.1.0`) in your final summary so it is clear what version the change will produce once made or merged.
