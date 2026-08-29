// quant-daemon — headless "autopilot" driver for the quant_lab paper->strategy loop.
// Spawns one `openalpha run` iteration after another, around the clock, until the
// agent writes a stop marker (done/stale) or the run budget is exhausted.
//
// Usage (from the openalpha fork root, D:/Git/openalpha):
//   bun quant-daemon.ts                # run forever until a stop marker
//   bun quant-daemon.ts --one-shot     # exactly one iteration
//   bun quant-daemon.ts --dry-run      # print the iteration prompt, run nothing
//   PARAMS: QUANT_LAB, FORK, QUANT_RUNNER, QUANT_PAUSE_MS, QUANT_MAX_RUNS

import { $ } from "bun"
import { existsSync, readFileSync, appendFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const FORK = process.env.FORK ?? "D:/Git/openalpha"
const QUANT = process.env.QUANT_LAB ?? "D:/Git/quant_lab"
const RUNNER = process.env.QUANT_RUNNER ?? "bun"
const MODEL = process.env.QUANT_MODEL ?? "opencode/big-pickle"
const PAUSE_MS = Number(process.env.QUANT_PAUSE_MS ?? 120_000)
const MAX_RUNS = Number(process.env.QUANT_MAX_RUNS ?? 1000)

const STATE = join(QUANT, ".opencode", "autopilot.state")
const DONE = join(QUANT, ".opencode", "autopilot.done")
const STALE = join(QUANT, ".opencode", "autopilot.stale")
const LOG = join(QUANT, "ledger", "autopilot.log")

let iteration = Number(readFileSafe(STATE).match(/^iteration:\s*(\d+)$/m)?.[1] ?? 0)
const wins = Number(readFileSafe(STATE).match(/^wins:\s*(\d+)$/m)?.[1] ?? 0)

function readFileSafe(p: string): string {
  try {
    return readFileSync(p, "utf8")
  } catch {
    return ""
  }
}

function prompt(): string {
  iteration++
  const budget = wins >= 20 ? "You have already reached the 20-WIN goal. Skip further triage; just write the DONE marker and summarize."
    : "Run one full autonomous cycle now: skim, triage, implement, backtest, archive — then update the loop log and state. Do not ask questions. Keep going across cycles until a stop marker exists."
  return `You are the quant-autopilot. Workspace: ${QUANT}. State file: ${STATE}. ${budget}`
}

async function spawnIteration(): Promise<number> {
  const msg = prompt()
  if (process.argv.includes("--dry-run")) {
    console.log(msg)
    return 0
  }
  writeFileSync(STATE, `iteration: ${iteration}\nwins: ${wins}\nlast_run: ${new Date().toISOString()}\n`)
  appendFileSync(LOG, `\n[${new Date().toISOString()}] ---- iteration ${iteration} ----\n`)
  const res = await $`${RUNNER} run --conditions=browser ./packages/opencode/src/index.ts run -m ${MODEL} --agent quant-autopilot --dir ${FORK} --auto ${msg}`.cwd(FORK).env({ ...process.env }).quiet().nothrow()
  appendFileSync(LOG, res.stdout.toString())
  if (res.exitCode) appendFileSync(LOG, `[exit ${res.exitCode}]\n` + res.stderr.toString() + "\n")
  return res.exitCode
}

async function main() {
  if (process.argv.includes("--dry-run")) return spawnIteration()
  const oneShot = process.argv.includes("--one-shot")
  console.log(`quant-daemon: driver for ${QUANT} (fork ${FORK}), iteration start ${iteration}, wins ${wins}, pause ${PAUSE_MS}ms`)
  for (let run = 0; run < MAX_RUNS; run++) {
    if (existsSync(DONE)) return console.log("STOP: autopilot.done marker present.")
    if (existsSync(STALE)) return console.log("STOP: autopilot.stale marker present.")
    const code = await spawnIteration()
    if (code !== 0) console.log(`iteration ${iteration} exited ${code}; continuing`)
    if (oneShot) return
    await Bun.sleep(PAUSE_MS)
  }
  console.log(`STOP: max runs (${MAX_RUNS}) reached without a stop marker.`)
}

const saveOrig = console.log
console.log = (...args) => {
  saveOrig(...args)
  appendFileSync(LOG, args.join(" ") + "\n")
}

main().then(() => process.exit(0))