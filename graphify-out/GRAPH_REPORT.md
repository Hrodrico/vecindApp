# Graph Report - business-web-starter  (2026-11-24)

## Corpus Check
- 104 files · ~26,807 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 4, .css 2, .example 1)

## Summary
- 521 nodes · 1083 edges · 22 communities (14 shown, 8 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 37 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0f74f45e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Páginas y metadatos SEO
- package.json
- Workflow de CI
- ImageGallery.tsx
- Arquitectura y reglas (docs)
- Layout raíz, navegación y tema
- Config de TypeScript
- BookingDialog.tsx
- Scripts npm
- vitest
- Tema, tipos y validación de contenido
- Reglas de graphify
- Fuente única de datos
- Convenciones de código
- Tipos globales de rutas
- Registro de negocios
- index.ts
- (site)/layout.tsx
- updates

## God Nodes (most connected - your core abstractions)
1. `vitest` - 28 edges
2. `react` - 23 edges
3. `next` - 22 edges
4. `Container()` - 19 edges
5. `@testing-library/react` - 18 edges
6. `ContactSection()` - 16 edges
7. `compilerOptions` - 16 edges
8. `SiteLayout()` - 13 edges
9. `useSwipeTrack()` - 13 edges
10. `ButtonLink()` - 13 edges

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

## Communities (22 total, 8 thin omitted)

### Community 0 - "Páginas y metadatos SEO"
Cohesion: 0.06
Nodes (64): NotFound(), HomePage(), metadata, metadata, ProjectsPage(), generateMetadata(), generateStaticParams(), Params (+56 more)

### Community 1 - "package.json"
Cohesion: 0.06
Nodes (45): eslintConfig, dependencies, next@16.4.6, react@19.3.1, react-dom@19.3.1, @vercel/analytics@^2.0.1, devDependencies, eslint@^10.15.0 (+37 more)

### Community 2 - "Workflow de CI"
Cohesion: 0.05
Nodes (44): if, name, needs, runs-on, steps, timeout-minutes, concurrency, cancel-in-progress (+36 more)

### Community 3 - "ImageGallery.tsx"
Cohesion: 0.10
Nodes (37): react, CardCarousel(), getPageSize(), Pages(), PagesProps, Props, QUERIES, subscribe() (+29 more)

### Community 4 - "Arquitectura y reglas (docs)"
Cohesion: 0.06
Nodes (24): generate-agent-files.js (next dev re-adds block), node_modules/next/dist/docs (local Next.js docs), Active business flow (sites/index.ts -> lib/site.ts, lib/data.ts), Project architecture (app/components/lib/sites/types), business-web-starter (template base), Cache Components (use cache, cacheLife, connection), CI workflow (.github/workflows/ci.yml), E2E tests (Playwright, e2e/, Pixel 7 + desktop) (+16 more)

### Community 6 - "Layout raíz, navegación y tema"
Cohesion: 0.14
Nodes (18): geistSans, metadata, RootLayout(), MoonIcon(), SunIcon(), applyTheme(), isDarkNow(), isDarkOnServer() (+10 more)

### Community 8 - "Config de TypeScript"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 9 - "BookingDialog.tsx"
Cohesion: 0.16
Nodes (13): BookingDialog(), normalize(), Props, options, setup(), BookingFrame(), Props, BookingOptions() (+5 more)

### Community 10 - "Scripts npm"
Cohesion: 0.18
Nodes (11): scripts, build, dev, images:placeholders, lint, prebuild, predev, start (+3 more)

### Community 11 - "vitest"
Cohesion: 0.08
Nodes (15): @testing-library/react, vitest, props, ProjectCard(), Props, project, cards, finishProgress() (+7 more)

### Community 12 - "Tema, tipos y validación de contenido"
Cohesion: 0.33
Nodes (4): src/sites/sites.test.ts content validation, Theme flow (config.theme -> themeToCssVars -> --brand-* -> globals.css @theme inline), Colocated unit tests (Vitest + Testing Library), Tests (README)

### Community 19 - "index.ts"
Cohesion: 0.07
Nodes (22): contentSecurityPolicy, nextConfig, securityHeaders, @playwright/test, files, imagesDir, listImages(), output (+14 more)

### Community 20 - "(site)/layout.tsx"
Cohesion: 0.06
Nodes (43): next, getCurrentYear(), SiteLayout(), Footer(), FooterContactLine, Props, Variant, variants (+35 more)

### Community 21 - "updates"
Cohesion: 0.14
Nodes (13): minor-y-parches, dependency-name, update-types, update-types, interval, updates, directory, groups (+5 more)

## Knowledge Gaps
- **17 isolated node(s):** `{ config, content }`, `Theme flow (config.theme -> themeToCssVars -> --brand-* -> globals.css @theme inline)`, `Colocated unit tests (Vitest + Testing Library)`, `graphify skill (project)`, `graphify usage rules (query before grep, update after edits)` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 193 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `ImageGallery.tsx` to `Páginas y metadatos SEO`, `package.json`, `Layout raíz, navegación y tema`, `BookingDialog.tsx`, `vitest`, `(site)/layout.tsx`?**
  _High betweenness centrality (0.100) - this node is a cross-community bridge._
- **What connects `{ config, content }`, `Theme flow (config.theme -> themeToCssVars -> --brand-* -> globals.css @theme inline)`, `Colocated unit tests (Vitest + Testing Library)` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Páginas y metadatos SEO` be split into smaller, more focused modules?**
  _Cohesion score 0.05967540574282147 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `Páginas y metadatos SEO`, `package.json`, `ImageGallery.tsx`, `Layout raíz, navegación y tema`, `BookingDialog.tsx`, `index.ts`, `(site)/layout.tsx`?**
  _High betweenness centrality (0.088) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05673758865248227 - nodes in this community are weakly interconnected._
- **Why does `next` connect `(site)/layout.tsx` to `Páginas y metadatos SEO`, `package.json`, `ImageGallery.tsx`, `Layout raíz, navegación y tema`, `vitest`, `index.ts`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **Should `Workflow de CI` be split into smaller, more focused modules?**
  _Cohesion score 0.049494949494949494 - nodes in this community are weakly interconnected._