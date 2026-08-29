#!/usr/bin/env node
// Self-contained smoke test for jira-mcp.
// 1) Confirms the built entrypoint exists and its registered tool names look right.
// 2) If JIRA_TOKEN is set, exercises each read-only tool live (raw REST v2 calls).

import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, "..")

// 1) Build presence
const entry = join(root, "dist", "index.js")
let built = false
try {
  readFileSync(entry)
  built = true
} catch {
  built = false
}
console.log(`\nbuild presence: dist/index.js -> ${built ? "OK" : "MISSING (run: npm run build)"}`)
if (!built) process.exit(1)

// 2) Registered tool names (scan the source index for register(...))
const src = readFileSync(entry, "utf8")
const names = [...src.matchAll(/register\(\s*([A-Za-z0-9_]+)\s*\)/g)].map((m) => m[1])
const expected = [
  "searchIssues", "getIssue", "getComments",
  "listProjects", "getIssueTypes", "getMyself", "getServerInfo", "getTransitions"
]
const missing = expected.filter((n) => !names.includes(n))
console.log(`registered tools (${names.length}): ${names.join(", ")}`)
console.log(`expected tools present: ${missing.length ? `MISSING -> ${missing.join(", ")}` : "OK"}`)

if (!process.env.JIRA_TOKEN) {
  console.log(`\nNo JIRA_TOKEN set — skipping live checks.`)
  process.exit(missing.length ? 1 : 0)
}

const base = (process.env.JIRA_URL ?? "https://jira.tiddev.com").replace(/\/+$/, "")
const H = { Authorization: `Bearer ${process.env.JIRA_TOKEN}`, Accept: "application/json" }
const get = async (p) => {
  const r = await fetch(base + "/rest/api/2" + p, { headers: H })
  return { status: r.status, ok: r.ok, text: (await r.text()) }
}
const post = async (p, body) => {
  const r = await fetch(base + "/rest/api/2" + p, {
    method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify(body)
  })
  return { status: r.status, ok: r.ok, text: (await r.text()) }
}
const firstKey = (t) => { try { return JSON.parse(t).issues?.[0]?.key ?? null } catch { return null } }

console.log(`\n=== live read-only checks @ ${base} ===`)
async function check(label, fn) {
  try {
    const res = await fn()
    const bad = !res.ok ? "\n      " + res.text.slice(0, 400) : ""
    console.log(`  ${res.ok ? "PASS" : "FAIL"} [${res.status}] ${label}${bad}`)
    return res.ok
  } catch (e) {
    console.log(`  FAIL [err] ${label}\n      ${e.message}`)
    return false
  }
}

let ok = true
ok &&= await check("serverInfo", () => get("/serverInfo"))
ok &&= await check("myself", () => get("/myself"))
ok &&= await check("project?maxResults=5", () => get("/project?maxResults=5"))
ok &&= await check("issuetype", () => get("/issuetype"))
const search = await post("/search", { jql: "ORDER BY updated DESC", maxResults: 2, fields: ["key","summary","status"] })
if (search.ok) console.log(`  PASS [200] search (first key: ${firstKey(search.text)})`)
else { console.log(`  FAIL [${search.status}] search\n      ${search.text.slice(0, 400)}`); ok = false }
ok &&= await check("issue:PRD-195770", () => get("/issue/PRD-195770"))
ok &&= await check("issue:PRD-195770/comment", () => get("/issue/PRD-195770/comment"))
ok &&= await check("issue:PRD-195770/transitions", () => get("/issue/PRD-195770/transitions"))

console.log(`\n=== smoke result: ${ok ? "ALL PASS" : "FAILURES ABOVE"} ===`)
process.exit(ok && missing.length === 0 ? 0 : 1)
