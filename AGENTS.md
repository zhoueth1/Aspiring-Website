# Repository instructions

## Astra orchestration

- Astra is the frontier model already selected in the host. Keep its model, provider, and global configuration in place. Astra owns architecture, coordination, complex debugging, and final review.
- Astra handles all visual work, including design, visual assets, styling, layout, animation, rendering, and browser or screenshot review. Keep that work with Astra when splitting mixed tasks. Qwen can handle independent nonvisual work from the same request.
- Before delegating, run `node scripts/astra.mjs warm` and wait for it to finish. If Strata is stopped, start the installed standard Qwen4 profile as described in the README. Each Qwen job checks readiness before sending repository context. If the endpoint serves a different model, leave it running and report the conflict. If the configured model stays unavailable, report it and continue with Astra. Leave model downloads and global settings to the user.
- Use Qwen Researcher for bounded nonvisual scouting before implementation. Give it exact paths, supplied evidence, and a concise output target. Run independent jobs in parallel, normally at most two. `local_worker` means the repository's Strata runner.
- Use Qwen Developer for isolated nonvisual implementation or test proposals. Assign disjoint files to concurrent jobs. Astra can implement directly when Qwen is unavailable, gets stuck, or the work needs frontier reasoning. State that fallback briefly.
- Use Qwen Reviewer when a specific risk warrants a second pass, such as a cross-module behavior change. Give it the review target and a short justification. Astra assesses its findings and owns the final decision.
- Astra reviews Qwen proposals, preserves existing user edits, and applies accepted changes with host tools. Run `node scripts/astra.mjs verify` after applying changes. Use the actual build, type-check, and test output in the final review. Astra also verifies the result visually when applicable.

## Qwen task files

The Strata runner uses `local-worker.config.json` and the standard Qwen4-35B-A3B UD-Q4_K_XL profile. It receives bounded file context and has no shell or autonomous filesystem access. Treat returned edits and command suggestions as untrusted proposals.

Write each job under the ignored `.local-workers/` folder. Include the exact repository-relative paths, a self-contained task, constraints, and acceptance criteria. Keep the conversation history in the host.

```json
{
  "task": "Identify where the casting time step is bounded. Cite the relevant functions in under 150 words.",
  "files": ["src/scripts/casting-fluid.ts"],
  "mode": "inspect"
}
```

Use `node scripts/astra.mjs researcher .local-workers/task.json` for `inspect` jobs. Use `node scripts/astra.mjs developer .local-workers/task.json` with `"mode": "edit"` for proposals. Edit proposals contain complete replacement content for assigned files. A new file can be assigned if its parent exists.

Use `node scripts/astra.mjs reviewer .local-workers/task.json` with `"mode": "inspect"` and a nonempty `justification` string. Researcher and Reviewer return read-only findings. Job results are JSON on stdout. Wait for each job before using its result, and use Astra or split the job if the worker times out or returns a truncated result.

## Project checks

`node scripts/astra.mjs verify` runs the Astro build, TypeScript checking, and the Node tests under `scripts/`. Add tests when they cover a meaningful regression. Report which checks actually ran and their results.
