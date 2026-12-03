# App Platform Design System

App Platform owns the interface used to inspect and edit a graph. A project's
Design System owns the tokens, components, and layouts available to that project's
UI drafts. This reference covers the current behavior of both.

## Built-in interface

| Area | Current behavior | Source |
| --- | --- | --- |
| Theme and focus | The editor uses a dark theme, the Inter/system font stack, and CSS variables for muted text, borders, panels, and accents. Controls have visible focus styles. | [Base styles](src/styles.css) |
| Graph category appearance | Category colors and Tabler glyphs help identify node types. The draft dock and node cards reuse the same category appearance. Status has its own text and styling. | [Graph chrome](src/graph-chrome.tsx), [graph styles](src/graph-chrome.css), [palette](src/draft-catalog.ts) |
| Workspace and context | Tenant and project are selected in the top bar. The workspace selector opens Infrastructure, Ontology, or Design System. The Environment selector accompanies Infrastructure and the drilled-in Database view. Drilled-in breadcrumbs identify the graph context and node. | [App shell](src/main.tsx) |
| Live graph and Details | Live resource cards show the recorded state and a status-change timestamp when available. Details shows deployment history or the selected resource. A failed refresh keeps the previous graph visible and shows “Live updates delayed.” | [Live canvas](src/graph-view.tsx), [refresh loop](src/live-graph.ts) |
| Draft graph and node editor | The draft adds draggable nodes and directed links. Selecting opens Details, and double-clicking or pressing Enter opens the focused node's editor. The editor's Details lists inputs and outputs. A newly added draft node is saved before its editor opens. | [Draft editor](src/draft-editor.tsx), [node inspection](src/node-inspection.tsx), [node workspace](src/node-editors/workspace.tsx) |
| Save and error feedback | The graph draft and node editor show saving, unsaved, and saved revision states. A node save conflict keeps the edits visible and offers to reload the saved design. Error text uses an alert in the node editor. | [Draft editor](src/draft-editor.tsx), [node workspace](src/node-editors/workspace.tsx) |
| Empty and loading states | The shell shows a loading message while the current selection opens. An environment without resources has an empty canvas message. Deployment history and the library show separate empty messages. | [App shell](src/main.tsx), [live canvas](src/graph-view.tsx), [Design System editor](src/design-system/view.tsx) |

### Theme roles and category appearances

| Theme role | Source value |
| --- | --- |
| Platform background and foreground | `#101720` and `#edf3fc` |
| Muted text | `--muted: #9badc2` |
| Border | `--line: #2a3a4c` |
| Panel | `--panel: #192433` |
| Accent | `--accent: #9ec8ff` |
| Global focus outline | `#a9d2ff` |

| Category | Default Tabler glyph | Tone |
| --- | --- | --- |
| Auth | `shield-lock` | `#f8bf7a` |
| Data | `database` | `#74d7ec` |
| Realtime and async | `cpu` | `#76dfb5` |
| AI | `robot` | `#c2a1ff` |
| Communication | `mail` | `#a6bad7` |
| Configuration | `settings` | `#f9a8c4` |
| Observability | `eye` | `#c8df83` |
| Hosting | `world` | `#76bdff` |
| Apps | `apps` | `#b3a8f5` |

Individual nodes can override the glyph. FileBucket uses `box`, API uses
`api`, and UI uses `browser`. Values come from the
[base stylesheet](src/styles.css) and [graph appearance map](src/graph-chrome.tsx).

The graph's **category** describes what a node is. **Status** describes an
observed lifecycle state. For example, a cyan FileBucket uses the Data category
and can show `Planned` as its state. A missing timestamp reads “Time
unavailable.” The [platform ontology](platform-ontology.md#saved-promoted-and-serving)
explains the difference between resource state, design revision, and serving
deployment.

### Interaction and accessibility evidence

In Chromium on a disposable Atlas fixture, Tab reached a live resource node,
Space selected it, and Enter opened its editor. Focus moved to the editor
container. Activating the Infrastructure breadcrumb by keyboard restored focus
to the originating node. Normal save feedback appeared as a status, and a
simulated save conflict appeared as an alert. The workspace fit at 887 px
wide, and the Apps palette remained reachable in its scrollable dock at
390 px wide. These observations cover the tested paths. Screen-reader speech
and a complete accessibility audit remain unverified.

## Project-authored library

Each tenant and project has one Design System. Each save appends an immutable
revision. The Design System editor uses the current revision as the expected
head when saving and can show older revisions. UI nodes in the project's
environments can select the same library revision. A UI draft saves its own
selection in its environment-scoped node settings. [Revision store](src/server/design-system-store.ts)
· [Revision schema](db/migrations/20261203073928_store_fixture_design_system.sql)
· [UI settings](src/node-editors/apps/ui-document.ts)

| Asset | Current contract |
| --- | --- |
| Token | Has an ID, name, kind, and value. Color accepts six-digit hex, spacing accepts 0–99 pixels, and font offers system, serif, or mono. A component style references a token of the corresponding kind. |
| Component | Has an ID, name, supported kind, allowed props, and optional style references. Props use strings or booleans. |
| Layout | Places components into ordered slots in a stack or in columns. An exposed port names a property input or an action on a specific slot and can mark a binding as required. |
| UI placement | Inserts a component or layout from the selected revision. A binding identifies the placement, slot when applicable, port, module, and module member. |
| Browser module | `localStorage` and IndexedDB expose `value`, `write`, and `clear`. HTTP modules expose `rows`, `status`, `message`, and `run`. An HTTP module can pin an approved operation and cite a storage module as its search input. |

The [library validator](src/design-system/document.ts) checks unique IDs, token
types, component references, and valid ports. A revision supports up to 48
tokens, 36 components, and 18 layouts, with at most 24 slots and 32 ports per
layout. Its JSON limit is 131,072 bytes. The [UI validator](src/node-editors/apps/ui-document.ts)
limits a composition to 36 placements, 24 modules, 80 bindings, and 31,000
bytes. It validates binding structure. The editor's resolver reports missing
components, unbound required ports, and incompatible bindings during
composition or revision preview.

### Project starters

Each new project starts with a Design System revision containing semantic
color, spacing, and font tokens and an editable list-and-filter layout. The
layout uses the editor’s Heading, Input, Button, and Table primitives.
Tailwind’s theme variables inform the token categories, shadcn/ui informs
semantic color roles and the filterable table pattern, and Aceternity UI's
Floating Dock is the reference for the platform editing toolbar. [Tailwind
theme variables](https://tailwindcss.com/docs/theme) · [shadcn/ui
theming](https://ui.shadcn.com/docs/theming) · [shadcn/ui Data
Table](https://ui.shadcn.com/docs/components/base/data-table) · [Aceternity
Floating Dock](https://ui.aceternity.com/components/floating-dock).

Atlas **Ogentic Platform** includes the App Platform and Customer Directory design
assets in its own revision history. Juniper **Studio Web** has a separate
Design System history.

### Built-in component kinds

| Kind | Property inputs | Actions |
| --- | --- | --- |
| Heading | `text` | None |
| Text | `text` | None |
| Input | `label`, `placeholder`, `value` | `input`, `enter` |
| Button | `label` | `click` |
| Table | `label`, `rows` | None |
| Checkbox | `label`, `checked` | `change` |

`rows` is a binding input for a Table. The saved component props use the
allowed scalar fields. A layout chooses which of its slots' inputs and
actions to expose to the screen. [Component contracts](src/design-system/document.ts)
· [Binding compatibility](src/node-editors/apps/ui-document.ts)

## Customer Directory

The [sample library](src/design-system/document.ts) supplies a heading, search
input, Search button, Remember search checkbox, and results table. The Search
button uses the project's accent and spacing tokens. The UI editor's Save design
button uses App Platform's built-in controls.

```mermaid
flowchart LR
    SearchInput["Search input"] -->|"input writes query"| Query["localStorage fixture"]
    SearchButton["Search button"] -->|"click runs module"| Request["HTTP module"]
    Query -->|"supplies search text"| Request
    Request -->|"pins listDirectoryEntries"| Contract["Approved sample OpenAPI operation"]
    Request -->|"supplies rows"| Results["Results table"]
    Reminder["Remember search checkbox"] <-->|"reads and writes preference"| Preference["IndexedDB fixture"]
```

The [sample UI draft](src/node-editors/apps/ui-document.ts) uses the approved
public `listDirectoryEntries` operation from the
[sample OpenAPI artifact](fixtures/api/sample-directory.openapi.yaml).
The [module editor](src/node-editors/apps/ui-modules.tsx) verifies the artifact
digest and schema fingerprints and reports changed or removed operations. The
[isolated preview](src/design-system/preview.tsx) simulates storage in the
frame and renders the verified Directory fixture in success, loading, empty,
and error states. Other operations without a configured response fixture show
an unavailable fixture state. The preview frame blocks outbound requests.

| Action | Effect on the UI draft |
| --- | --- |
| Preview revision | Render the candidate in the isolated frame and show bindings that need review. The saved pin still selects the previous revision. |
| Cancel preview | Return to the selected revision. |
| Adopt revision | Select the candidate in the working draft. |
| Save design | Persist the selected revision for this UI node. Other UI drafts keep their own pins. |

Chromium verified the sample contract selection, all four fixture outcomes,
preview and cancellation, adoption, and reopen after Save design. It observed
zero HTTP requests from the preview frame. The [local Apps HTTP check](scripts/test-app-designs.ts)
verifies that another draft keeps its prior pin and that saves leave the
selected revision scoped to the project.

## Prioritized proposals

| Priority | Evidence and proposal | Verification |
| --- | --- | --- |
| 1. Verify keyboard and screen-reader flows | The Chromium path reached the editor and restored focus, and the save states expose status and alert roles. Record how assistive technology announces these events across graph, editor, and revision dialogs. | Test with a named screen-reader and browser combination. Record focus order, announcement text, and blocked tasks. [WCAG status messages](https://www.w3.org/TR/WCAG22/#status-messages) · [USWDS test log example](https://designsystem.digital.gov/components/table/accessibility-tests/) |
| 2. Name recurring style roles | Global variables cover a few roles, while shell surfaces and control states also use literal colors. Evaluate a named role set for surface, border, text, focus, and state. Keep graph category appearances traceable to the catalog. | Inventory two workspaces and the inspector. Check contrast and compare default, focus, selected, disabled, and error states before proposing a rollout. [Carbon component specification](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/specifications) |
| 3. Define evidence for shared patterns | The current asset schema defines kinds, props, slots, ports, and revision pins. Evaluate documenting task context, intended use, accessible behavior, and the effect of changes for the Customer Directory layout. | Gather evidence for real reuse, test equivalent use with two UI drafts, and show how an incompatible port change is reported. [GOV.UK contribution criteria](https://design-system.service.gov.uk/community/contribution-criteria/) |
