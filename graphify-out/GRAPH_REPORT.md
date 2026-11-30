# Graph Report - vecindApp  (2026-11-30)

## Corpus Check
- 89 files · ~23,535 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .example 1, .css 1)

## Summary
- 517 nodes · 1057 edges · 30 communities (20 shown, 10 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 29 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1a92a4c0`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- (app)/layout.tsx
- package.json
- Workflow de CI
- ImageGallery.tsx
- Arquitectura y reglas (docs)
- parking.ts
- Layout raíz, navegación y tema
- estacionamientos/page.tsx
- Config de TypeScript
- @testing-library/react
- Scripts npm
- ModuleToggleList.test.tsx
- Tema, tipos y validación de contenido
- Reglas de graphify
- Fuente única de datos
- Convenciones de código
- Tipos globales de rutas
- lib/site.ts
- index.ts
- { config, demo }
- updates
- vitest
- dependencies
- eslint.config.mjs
- next.config.ts
- ImageCarousel.test.tsx
- Media.tsx

## God Nodes (most connected - your core abstractions)
1. `vitest` - 25 edges
2. `react` - 20 edges
3. `next` - 20 edges
4. `getSession()` - 18 edges
5. `compilerOptions` - 16 edges
6. `ParkingContent()` - 15 edges
7. `ReservationForm()` - 14 edges
8. `@testing-library/react` - 14 edges
9. `ThemeToggle()` - 12 edges
10. `getEnabledModules()` - 12 edges

## Surprising Connections (you probably didn't know these)
- `graphify skill (project)` --conceptually_related_to--> `graphify usage rules (query before grep, update after edits)`  [INFERRED]
  .claude/CLAUDE.md → CLAUDE.md
- `How to grow a project (outside base)` --semantically_similar_to--> `Scaling a clone (demos removal, sections, pages, login, DB/CMS, forms, e-commerce, remote images)`  [INFERRED] [semantically similar]
  README.md → CLAUDE.md
- `Tests (README)` --semantically_similar_to--> `Colocated unit tests (Vitest + Testing Library)`  [INFERRED] [semantically similar]
  README.md → CLAUDE.md
- `Continuous integration and ruleset setup` --semantically_similar_to--> `CI workflow (.github/workflows/ci.yml)`  [INFERRED] [semantically similar]
  README.md → CLAUDE.md
- `Pre-publish checklist` --semantically_similar_to--> `Minimum quality (a11y, mobile-first, next/image Media, SEO, real content)`  [INFERRED] [semantically similar]
  README.md → CLAUDE.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Six non-breakable architecture rules** — claude_rule_agnostic_components, claude_rule_data_layer, claude_rule_single_source, claude_rule_generic_vocabulary, claude_rule_color_tokens, claude_rule_types_first [EXTRACTED 1.00]
- **Next.js 16 project particularities** — claude_cache_components, claude_generate_static_params, claude_global_route_types, claude_per_user_data, claude_server_components_default, claude_proxy_ts [INFERRED 0.85]
- **Testing and CI quality gate** — claude_unit_tests_colocated, claude_e2e_playwright, claude_sites_test, claude_ci_workflow, claude_main_branch_protection, claude_verification_workflow [INFERRED 0.85]

## Communities (30 total, 10 thin omitted)

### Community 0 - "(app)/layout.tsx"
Cohesion: 0.12
Nodes (23): AppLayout(), DemoSwitcher(), Navigation(), SessionNavigation(), Variant, AppNavigation(), icons, Props (+15 more)

### Community 1 - "package.json"
Cohesion: 0.11
Nodes (24): devDependencies, jsdom@^31.0.1, sharp@^0.35.5, tailwindcss@^4, @tailwindcss/turbopack@^4, @testing-library/dom@^10.4.2, @testing-library/user-event@^14.6.13, @types/node@^24.19.2 (+16 more)

### Community 2 - "Workflow de CI"
Cohesion: 0.05
Nodes (45): if, name, needs, runs-on, steps, timeout-minutes, concurrency, cancel-in-progress (+37 more)

### Community 3 - "ImageGallery.tsx"
Cohesion: 0.11
Nodes (31): react, base, ChevronLeftIcon(), ChevronRightIcon(), CloseIcon(), ExpandIcon(), IconProps, PauseIcon() (+23 more)

### Community 4 - "Arquitectura y reglas (docs)"
Cohesion: 0.06
Nodes (24): generate-agent-files.js (next dev re-adds block), node_modules/next/dist/docs (local Next.js docs), Active business flow (sites/index.ts -> lib/site.ts, lib/data.ts), Project architecture (app/components/lib/sites/types), business-web-starter (template base), Cache Components (use cache, cacheLife, connection), CI workflow (.github/workflows/ci.yml), E2E tests (Playwright, e2e/, Pixel 7 + desktop) (+16 more)

### Community 5 - "parking.ts"
Cohesion: 0.07
Nodes (62): metadata, ParkingContent(), ParkingPage(), ParkingSkeleton(), reservationListItems(), spotGridItems(), HomeContent(), HomePage() (+54 more)

### Community 6 - "Layout raíz, navegación y tema"
Cohesion: 0.11
Nodes (22): geistSans, metadata, RootLayout(), viewport, AppHeader(), Props, MoonIcon(), SunIcon() (+14 more)

### Community 7 - "estacionamientos/page.tsx"
Cohesion: 0.09
Nodes (41): cancelReservationAction(), reserveParkingAction(), setDemoProfileAction(), setModuleEnabledAction(), AdminContent(), AdminPage(), metadata, moduleDescriptions (+33 more)

### Community 8 - "Config de TypeScript"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 9 - "@testing-library/react"
Cohesion: 0.25
Nodes (6): @testing-library/jest-dom@^8.0.0, @testing-library/react@^16.3.3, @testing-library/jest-dom, @testing-library/react, Notice(), Props

### Community 10 - "Scripts npm"
Cohesion: 0.18
Nodes (11): scripts, build, dev, images:placeholders, lint, prebuild, predev, start (+3 more)

### Community 11 - "ModuleToggleList.test.tsx"
Cohesion: 0.47
Nodes (4): ModuleToggleItem, ModuleToggleList(), Props, items

### Community 12 - "Tema, tipos y validación de contenido"
Cohesion: 0.33
Nodes (4): src/sites/sites.test.ts content validation, Theme flow (config.theme -> themeToCssVars -> --brand-* -> globals.css @theme inline), Colocated unit tests (Vitest + Testing Library), Tests (README)

### Community 18 - "lib/site.ts"
Cohesion: 0.10
Nodes (17): next, AppleIcon(), contentType, size, contentType, Icon(), size, metadata (+9 more)

### Community 19 - "index.ts"
Cohesion: 0.07
Nodes (15): @playwright/test@^1.65.1, @playwright/test, imagesDir, listImages(), output, placeholders, root, Site (+7 more)

### Community 21 - "updates"
Cohesion: 0.14
Nodes (13): minor-y-parches, dependency-name, update-types, update-types, interval, updates, directory, groups (+5 more)

### Community 22 - "vitest"
Cohesion: 0.25
Nodes (5): @vitejs/plugin-react@^6.3.0, vitest@^5.1.1, @vitejs/plugin-react, vitest, withPlaceholder()

### Community 23 - "dependencies"
Cohesion: 0.29
Nodes (7): dependencies, next@16.4.6, react@19.3.1, react-dom@19.3.1, @vercel/analytics@^2.0.1, react-dom, @vercel/analytics

### Community 24 - "eslint.config.mjs"
Cohesion: 0.33
Nodes (5): eslintConfig, eslint@^10.15.0, eslint-config-next@16.4.6, eslint, eslint-config-next

### Community 25 - "next.config.ts"
Cohesion: 0.33
Nodes (5): contentSecurityPolicy, nextConfig, securityHeaders, engines, node

## Knowledge Gaps
- **17 isolated node(s):** `{ config, demo }`, `Theme flow (config.theme -> themeToCssVars -> --brand-* -> globals.css @theme inline)`, `Colocated unit tests (Vitest + Testing Library)`, `graphify skill (project)`, `graphify usage rules (query before grep, update after edits)` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 192 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `(app)/layout.tsx`, `package.json`, `ImageGallery.tsx`, `parking.ts`, `Layout raíz, navegación y tema`, `estacionamientos/page.tsx`, `@testing-library/react`, `ModuleToggleList.test.tsx`, `lib/site.ts`, `index.ts`, `ImageCarousel.test.tsx`, `Media.tsx`?**
  _High betweenness centrality (0.100) - this node is a cross-community bridge._
- **What connects `{ config, demo }`, `Theme flow (config.theme -> themeToCssVars -> --brand-* -> globals.css @theme inline)`, `Colocated unit tests (Vitest + Testing Library)` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `(app)/layout.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11827956989247312 - nodes in this community are weakly interconnected._
- **Why does `next` connect `lib/site.ts` to `(app)/layout.tsx`, `package.json`, `ImageGallery.tsx`, `parking.ts`, `Layout raíz, navegación y tema`, `estacionamientos/page.tsx`, `dependencies`, `next.config.ts`, `Media.tsx`?**
  _High betweenness centrality (0.096) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.11333333333333333 - nodes in this community are weakly interconnected._
- **Why does `react` connect `ImageGallery.tsx` to `(app)/layout.tsx`, `package.json`, `parking.ts`, `Layout raíz, navegación y tema`, `estacionamientos/page.tsx`, `@testing-library/react`, `lib/site.ts`, `dependencies`?**
  _High betweenness centrality (0.091) - this node is a cross-community bridge._
- **Should `Workflow de CI` be split into smaller, more focused modules?**
  _Cohesion score 0.04830917874396135 - nodes in this community are weakly interconnected._