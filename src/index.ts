#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
import { JiraClient, readEnv } from "./client.js"
import type { AnyToolDefinition } from "./tools/types.js"
import { searchIssues, getIssue, getComments } from "./tools/issues.js"
import { listProjects } from "./tools/projects.js"
import { getIssueTypes, getMyself, getServerInfo } from "./tools/meta.js"
import { getTransitions } from "./tools/transitions.js"

const server = new McpServer({
  name: "jira-mcp",
  version: "1.0.0"
})

function shapeToZod(jsd: Record<string, unknown>): Record<string, any> {
  const out: Record<string, any> = {}
  if (!jsd || typeof jsd !== "object") return out
  const required = new Set<string>((jsd.required as string[]) ?? [])
  const props = (jsd.properties ?? {}) as Record<
    string,
    { type?: string; items?: { type?: string }; enum?: string[]; description?: string }
  >
  for (const [key, def] of Object.entries(props)) {
    let schema: any
    switch (def.type) {
      case "string":
        schema = def.enum ? z.enum(def.enum as [string, ...string[]]) : z.string()
        break
      case "number":
        schema = z.number()
        break
      case "boolean":
        schema = z.boolean()
        break
      case "array":
        schema = def.items?.type ? z.array(def.items.type === "string" ? z.string() : z.any()) : z.array(z.any())
        break
      case "object":
        schema = z.record(z.unknown())
        break
      default:
        schema = z.any()
    }
    if (def.description) schema = schema.describe(def.description)
    if (!required.has(key)) schema = schema.optional()
    out[key] = schema
  }
  return out
}

function register(tool: AnyToolDefinition): void {
  const shape = shapeToZod(tool.inputSchema)
  server.tool(
    tool.name,
    tool.description,
    shape,
    async (input: Record<string, unknown>) => {
      let client: JiraClient
      try {
        const env = readEnv(process.env)
        client = new JiraClient(env)
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        return { content: [{ type: "text" as const, text: `ERROR: ${msg}` }], isError: true }
      }
      try {
        return { content: await tool.run(client, input as Record<string, unknown>) }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        return { content: [{ type: "text" as const, text: `ERROR: ${msg}` }], isError: true }
      }
    }
  )
}

register(searchIssues)
register(getIssue)
register(getComments)
register(listProjects)
register(getIssueTypes)
register(getMyself)
register(getServerInfo)
register(getTransitions)

const transport = new StdioServerTransport()

server
  .connect(transport)
  .then(() => {
    process.stderr.write("jira-mcp started on stdio\n")
  })
  .catch((err) => {
    process.stderr.write(`Failed to start server: ${err}\n`)
    process.exit(1)
  })
