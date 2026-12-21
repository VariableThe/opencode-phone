import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { workflowFailures } from "./product-intelligence.mjs"

const path = ".github/workflows/triage-reviews.yml"
const workflow = readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

test("Play triage requires a deployment or an explicit request before starting the job", () => {
  // Check the job guard itself, not a step that still installs dependencies or
  // turns a missing credential into a successful triage.
  const guard = workflow.match(/^  triage:\n(?:    #.*\n)*    if: (.+)$/m)?.[1]
  assert.ok(guard, "missing triage job guard")
  assert.deepEqual(guard.split(/\s*\|\|\s*/).sort(), [
    "github.event_name == 'workflow_dispatch'",
    "github.repository == 'dzianisv/opencode-mobile'",
    "vars.ENABLE_PLAY_REVIEW_TRIAGE == 'true'",
  ])
  assert.match(workflow, /^  workflow_dispatch:/m)
  assert.doesNotMatch(workflow, /^\s*continue-on-error:/m)
})

test("a skipped Play schedule ends its streak without masking another workflow's failures", () => {
  const now = Date.parse("2026-12-19T12:00:00Z")
  const run = (path, conclusion, hours) => ({
    path, conclusion, head_branch: "main", created_at: new Date(now - hours * 3600000).toISOString(),
  })
  const runs = [run(path, "failure", 24), run(path, "failure", 48)]
  assert.deepEqual(workflowFailures(runs, now, "main"), { failedRuns7d: 2, activeFailureStreaks: 1 })
  runs.push(run(path, "skipped", 1))
  assert.deepEqual(workflowFailures(runs, now, "main"), { failedRuns7d: 2, activeFailureStreaks: 0 })
  runs.push(run("build.yml", "failure", 2), run("build.yml", "failure", 4))
  assert.deepEqual(workflowFailures(runs, now, "main"), { failedRuns7d: 4, activeFailureStreaks: 1 })
})
