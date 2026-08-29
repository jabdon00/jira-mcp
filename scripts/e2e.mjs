#!/usr/bin/env node
// End-to-end MCP protocol test: speak JSON-RPC over stdio to the real server
// (dist/index.js), list tools, then call jira_get_myself and jira_search_issues.

import { spawn } from "node:child_process"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const env = {
  ...process.env,
  JIRA_URL: process.env.JIRA_URL ?? "https://jira.tiddev.com",
  JIRA_TOKEN: process.env.JIRA_TOKEN ?? "",
  NODE_TLS_REJECT_UNAUTHORIZED: "0"
}

const child = spawn(process.execPath, [join(root, "dist", "index.js")], {
  env, stdio: ["pipe", "pipe", "pipe"]
})
let stderr = ""
child.stderr.on("data", (d) => (stderr += d.toString()))

const reqs = []
child.stdout.on("data", (d) => {
  for (const line of d.toString().split("\n")) {
    const t = line.trim()
    if (!t) continue
    try { reqs.push(JSON.parse(t)) } catch { /* partial - ignore */ }
  }
})

let id = 0
const outbox = []
function rpc(method, params) {
  id += 1
  const msg = { jsonrpc: "2.0", id, method, params }
  child.stdin.write(JSON.stringify(msg) + "\n")
  return new Promise((resolve) => {
    outbox.push({ expect: id, resolve })
  })
}
const nc = reqs.length
child.stdout.on("data", () => {
  for (let i = nc; i < reqs.length; i++) {
    const r = reqs[i]
    if (r.id != null) {
      const p = outbox.find((o) => o.expect === r.id)
      if (p) { p.resolve(r.result ?? r); outbox.splice(outbox.indexOf(p), 1) }
    }
  }
})

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const started = await rpc("initialize", {
  protocolVersion: "2024-11-05",
  capabilities: {},
  clientInfo: { name: "e2e-test", version: "0.0.0" }
})
console.log("initialize ->", JSON.stringify({ serverInfo: started.serverInfo, received: Object.keys(started).length }))
const initialized = await new Promise((r) => setTimeout(r, 300))

const tools = await rpc("tools/list", {})
const toolNames = (tools.tools ?? []).map((t) => t.name)
console.log("tools/list ->", toolNames.length, "tools:")
for (const t of toolNames) console.log("   -", t)

const myself = await rpc("tools/call", { name: "jira_get_myself", arguments: {} })
const myselfText = myself.content?.[0]?.text
try {
  const u = JSON.parse(myselfText)
  console.log("jira_get_myself ->", u.displayName, "<" + u.email + ">", "| name:", u.name)
} catch { console.log("jira_get_myself raw:", myselfText) }

const search = await rpc("tools/call", {
  name: "jira_search_issues",
  arguments: { jql: "project = OPS ORDER BY updated DESC", maxResults: 3 }
})
const searchText = search.content?.[0]?.text
try {
  const s = JSON.parse(searchText)
  console.log(`jira_search_issues -> total=${s.total}, returned=${s.returned}, first keys:`,
    s.issues.map((i) => i.key + " [" + i.status + "]").join(", "))
} catch { console.log("jira_search_issues raw:", searchText) }

const issue = await rpc("tools/call", { name: "jira_get_issue", arguments: { key: "PRD-195770" } })
const issueText = issue.content?.[0]?.text
try {
  const i = JSON.parse(issueText)
  console.log(`jira_get_issue PRD-195770 -> status=${i.status?.name}, type=${i.issuetype?.name}, project=${i.project?.key}, assignee=${i.assignee?.name || "null"}`)
} catch { console.log("jira_get_issue raw:", issueText) }

// cleanup
try { child.kill() } catch {}
await wait(200)
console.log("\nstderr (server):", stderr.trim() || "(none)")
console.log("\n=== e2e MCP test: DONE ===")
