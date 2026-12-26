# AGENTS.md

This file provides guidance to coding agents working with code in this repository.

## What this is

`tessera-ui` is TesseraHQ's public, shared React component library — not an app.
It's distributed to consumer apps via `bun link` or a git dependency
(`bun install git+https://github.com/tesserahq/tessera-ui.git`), imported under the
`tessera-ui` path alias. There is no consumer app in this repo; changes here are
verified through unit tests and Storybook.

Consumer apps pin a release tag (`github:tesserahq/tessera-ui#vX.Y.Z`). Keep
`package.json` `version` in sync with the tag; while on `0.x`, bump minor for new
features or breaking changes and patch for fixes.

Testing unreleased changes in a consumer app with `bun link` (`bun link` here,
`bun link tessera-ui` there) symlinks this repo, including its own
`node_modules`:

- The consumer's Vite `resolve.dedupe` must list `react-router` (besides `react`,
  `react-dom`, `@auth0/auth0-react`), or the `tessera-ui/react-router` hooks get
  a second router instance and lose route context.
- In the consumer's dev server (SSR), packages under this repo's `node_modules`
  (`sonner`, `radix-ui`, …) are loaded by Node from their real path, so they
  pick up this repo's own `react` — `dedupe` doesn't apply — and SSR fails with
  `Cannot read properties of null (reading 'useState')`. While linked, point this
  repo's `node_modules/react` and `node_modules/react-dom` at the consumer's
  copies: `rm -rf` them here, then run
  `ln -s ../../<consumer>/node_modules/react node_modules/react` (same for
  `react-dom`). `bun install` here restores them.
- The consumer's `tsc` can still fail with `ref`/`LucideIcon` incompatibilities
  from two `@types/react` copies. That is a link-only artifact — runtime and
  build are fine; run the consumer's typecheck against a tag install instead.
- `bun install` in the consumer replaces the link; re-run `bun link tessera-ui`.

## Commands

```bash
bun install          # install deps
bun storybook        # Storybook dev server on :6006 — primary way to exercise components
bun run dev           # Vite dev server
bun run build         # tsc -b && vite build — library build (entry: src/main.ts)
bun run typecheck     # tsc -b
bun run test          # vitest run (unit tests); one file: bun run test <path>
bun run lint          # eslint src/**/*.{ts,tsx}
bun run lint:fix
bun run format        # prettier --write
bun run format:check
bun run check         # format + lint + typecheck; run this and the tests before considering work done
bun run build-storybook
```

Unit tests use Vitest (Node environment, no DOM) and live next to the code as
`*.test.ts`; CI runs them on every PR. Put logic such as parsing and formatting
under test. Verify how a component looks and behaves in Storybook, by clicking
through the affected story.

## Architecture

### Public API surface (barrel exports)

Everything consumers import flows through `src/main.ts`, which re-exports from:

- `provider/AppProvider` — `TesseraProvider`, `useApp`
- `auth` — `AuthProvider`, `AuthGuard`, `useAuth`
- `components/misc/ProfileMenu`, `components/misc/Form`
- `components` (barrel of `components/index.ts`, itself re-exporting `layouts`,
  `app-menu`, `datetime`, `new-button`, `empty-content`, `not-found`, `toast`,
  `pagination`, `combo-box`, `resource-id`, `tags-input`)

`package.json` also exposes narrower subpath exports (`tessera-ui/layouts`,
`tessera-ui/components`, `tessera-ui/components/delete-confirmation`) mapped
directly to their `index.ts`/component file. When adding a new public component,
wire it into the relevant barrel file, not just its own folder.

Two subpaths are deliberately kept out of `src/main.ts`:

- `tessera-ui/react-router` (`src/react-router/`) — root-template helpers for
  React Router framework mode: `useRequestInfo`/`useOptionalRequestInfo`,
  `useHints`, `useTheme`/`useOptionalTheme`, `useNonce`, `ClientHintCheck`,
  `GenericErrorBoundary`. They need a data router, so they must not leak into the
  main entry (which also works under a plain `<BrowserRouter>`).
- `tessera-ui/server` (`src/server/`) — loader/action/`entry.server` helpers
  (`getRequestInfo`, `getTheme`, `getRequestTheme`, `setTheme`,
  `parseThemeFormData`). No CSS import, no React. Plain filenames (no
  `.server.ts`): the subpath is the boundary.

Contract with consumer apps: the root route keeps id `root` and its loader returns
`requestInfo: getRequestInfo(request)`. The root `ErrorBoundary` also renders when
the root loader did not run (unmatched URLs, loader failures), so anything it
renders — including `GenericErrorBoundary`'s defaults and `NotFound` — must not
require loader data; use the `useOptional*` hooks there. For the right theme on
those pages, `entry.server.tsx` wraps the app in
`<RequestThemeProvider value={getRequestTheme(request)}>`; in the browser
`useOptionalTheme` reads the same cookies via `document.cookie`
(`getThemeFromCookie`), so both sides must keep parsing cookies identically or
hydration will mismatch. Details in `src/react-router/README.md`.

`src/components/layouts` uses a compound-component export pattern — `Layout` is
assembled in `layouts/index.ts` as `Object.assign(Layout, { Main, Header, Detail,
DetailHeader, DetailSidenav, DetailContent })`, so `Layout.Main`, `Layout.Header`,
etc. are the real public names, not the underlying `MainLayout`/`Header` component
names.

### Auth and app data flow

- `AuthProvider` (`src/auth/AuthProvider.tsx`) wraps Auth0 (`@auth0/auth0-react`)
  and bridges it to this library's own context: it waits for Auth0 to finish
  loading, resolves an access token via `getAccessTokenSilently`, and only then
  mounts `TesseraProvider` around `children`. If there's no token and
  `requireAuth` is false, `children` render _without_ `TesseraProvider` — so
  anything reading `useApp()` in that path must tolerate/handle that.
- `TesseraProvider` (`src/provider/AppProvider.tsx`) calls `useIdenties`
  (`src/hooks/useIdenties.ts`), which fetches the current user and applications
  from `createIdentiesClient` (`src/api/client.ts`, an Axios wrapper) and exposes
  `user`, `isLoadingIdenties`, `error`, `applications`, `isLoadingApps`,
  `updateUser` via `useApp()`.
- **Provider placement matters**: any component that calls `useApp()` must be
  rendered under `TesseraProvider` in the actual React tree — not just visually
  nested via CSS (e.g. `position: fixed`). Since `Layout.Header` and `Layout.Main`
  are composed as siblings-in-JSX-but-parent/child-in-render by consumer apps
  (`Layout.Header` is typically passed as a child of `Layout.Main`, which wraps
  its `children` in its own `SidebarProvider`), always check where a new
  `useApp()`/`useSidebar()` consumer sits in the actual component tree, not just
  where it appears visually in the header/layout.
- Storybook mocks: `src/auth/auth.mock.tsx` provides `MockAuthProvider`/`withAuth`
  (wraps both `Auth0Context.Provider` and `TesseraUIContext.Provider` with fixed
  mock data) for stories that need a populated user/app context without hitting
  the real API. Stories that just need _a_ provider (without caring about the
  data) instead mount the real `TesseraProvider` directly with
  `identiesApiUrl=""` `token=""` — see `header.stories.tsx`. Any story rendering
  a component that calls `useApp()` needs one of these two, or it will throw.

### Sidebar / mobile layout

`src/components/ui/sidebar.tsx` is a shadcn-style sidebar primitive
(`SidebarProvider`, `Sidebar`, `SidebarTrigger`, `SidebarRail`, `SidebarInset`,
etc.) with its own mobile/desktop branching: below the `768px` breakpoint
(`src/hooks/use-mobile.ts`, `useIsMobile()`) it renders as a `Sheet` overlay
controlled by `openMobile`/`setOpenMobile`; at `md:` and above it renders as a
persistent flex column. `src/components/layouts/main/sidebar/sidebar-panel.tsx`
and `main-layout.tsx` are the concrete usage of this primitive for the app's main
nav.

This project's Tailwind theme (`src/styles/theme.css`, `@theme inline` block) only
defines `--color-sidebar-background` (not the shadcn-standard bare
`--color-sidebar`) plus `sidebar-border`/`sidebar-accent`/`sidebar-foreground`/etc.
When touching `ui/sidebar.tsx`, use `bg-sidebar-background`, not `bg-sidebar` —
the latter silently resolves to nothing (transparent) since it isn't a defined
token in this theme.

### Styling conventions

- Tailwind v4, CSS-first config (no `tailwind.config.ts`). Color tokens live in
  `src/styles/theme.css`, exported as `tessera-ui/theme.css` and imported by every consumer
  app: `:root`/`.dark` hold bare HSL channels, `@theme inline` maps them to `--color-*`.
  Neutral tokens are owned here; apps override only `--primary`, `--primary-foreground`,
  `--accent`, `--accent-foreground` (ring, sidebar brand and `chart-1` derive from those).
  `src/index.css` is Storybook's entry and just imports the theme; the Storybook toolbar
  has a Light/Dark toggle.
- Never use raw palette classes for color in components (`slate-*`, `gray-*`, `navy-*`,
  `white`): consumers don't share a palette (`navy` only exists in some portals'
  configs) and it bypasses the theme. Use semantic tokens, or a token with opacity
  (`bg-foreground/10`) for overlays that must work on any surface.
- `cn()` (`src/utils/misc.ts`, `clsx` + `tailwind-merge`) is the standard
  className-merge helper used throughout — prefer it over string concatenation
  for any conditional/overridable className.
- kebab-case filenames; Prettier is configured with `prettier-plugin-tailwindcss`
  (auto-sorts Tailwind classes) and `@trivago/prettier-plugin-sort-imports`
  (auto-sorts imports) — don't hand-order either, formatting will reorder them.
- No semicolons, single quotes, 100-char print width (`prettier.config.mjs`).

### Known documentation drift

Several `.md`/`.stories.tsx`/docstring examples in this repo (e.g.
`src/docs/coreui-provider.md`, the `MainLayout` docstring, parts of
`src/components/layouts/README.md`) describe older prop APIs (like a `header`
prop on `MainLayout`) that no longer match the current implementation. Don't
trust doc comments or `.md` files over the actual component source/props when
they conflict — verify against the real `interface`/`Props` type.
