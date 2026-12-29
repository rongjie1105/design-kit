---
name: design-kit
description: >-
  Design, build, review, and update web UIs using the target project's actual
  design system, components, and conventions. Use for page or interaction design,
  frontend implementation and styling, UI review and repair, design-system
  initialization, and local update planning. Skip backend-only, infrastructure,
  and non-UI tasks.
---

# Design Kit

Follow this workflow for each UI task. Keep discovery, implementation, and verification tied to the current target application.

## 1. Route the request

Identify the target application, requested deliverable, and authorized scope of changes. Select the matching path:

| Goal | Path | Boundary |
| --- | --- | --- |
| Initialize or inherit a design system | [Init](references/workflows/init.md) | Preview before applying changes |
| Create a proposal or interaction design only | [Design](references/workflows/design.md) · Full | Deliver the proposal without changing source code |
| Implement a new page or multi-page flow | Design → [Build](references/workflows/build.md) → [Review](references/workflows/review.md) | Complete the authorized implementation, then verify it |
| Adjust an existing page, component, or style | Build → targeted Review | Keep changes scoped to the requested adjustment |
| Review UI only | Review | Leave source code unchanged |
| Review and repair | Review → Build → Review | Fix evidence-backed defects and recheck affected paths |
| Plan a design-system update | [Update](references/workflows/update.md) | Compare local versions without performing an upgrade |

Use Design Quick only for authorized implementation with an established pattern. Use Full for proposal-only work, complex flows, and significant trade-offs. When initialization and development are both requested, check the existing integration first.

## 2. Discover the project

Set these variables:

- `KIT`: absolute path to the directory containing this file.
- `TARGET`: application directory or changed file specified by the user; otherwise use the business working directory.
- `STAGE`: lowercase name of the current stage.

Run discovery from the business working directory, not from `KIT`:

```sh
node "$KIT/scripts/detect-project.mjs" "$TARGET" --stage "$STAGE"
```

If the user explicitly selects a design system, append `--system "absolute-directory"`. Process discovery results according to the [asset loading policy](references/policies/asset-loading.md).

If discovery returns `ambiguous` or multiple application candidates, list only business candidates and ask the user to select one. Exclude Showcase and example directories. Never infer a target from directory names or placeholder content. Until the target is resolved, stop at routing and do not design, build, or write files.

## 3. Load and execute the current stage

Follow the [workflow protocol](references/workflows/protocol.md) and read only the files returned for the current stage, in the returned order. Load additional documents when entering a new stage. Run discovery again when the target, paths, manifests, or relevant files change.

Before any write, read the [modification policy](references/policies/modification-policy.md). Keep changes within the authorized scope and preserve existing content and behavior.

Use the application's actual components, theme, and architecture. The default design system is an optional starting point, not a reason to migrate an existing component library. Never treat reference components, Showcase behavior, or historical verification as evidence about the current application.

For Design delivery, compare the application's component sources with the design system. If they differ, identify both, explain the compatibility impact, and state the reuse decision.

## 4. Verify and report

Browser review loads Playwright from the target project and writes screenshots and a report to the selected output directory. Use it only with trusted dependencies and authorized URLs and actions. For untrusted projects, use static checks or an isolated test environment. Keep evidence private and exclude credentials and sensitive data.

Prefer Playwright for UI review and collect evidence from the actual application route. Do not treat a successful build, screenshot capture, or Showcase test as proof that the business page passed review.

When moving from review to repair, first identify each defect, its evidence, and the smallest appropriate change. Recheck the original failures and affected paths after editing.

At delivery, report each applicable result separately:

- design-system assets and validation;
- application build status;
- rendered-page and interaction checks;
- remaining conflicts or unverified items.

Mark checks that could not run as unverified. Do not infer success from incomplete evidence.
