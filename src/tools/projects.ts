import type { AnyToolDefinition } from "./types.js"
import { json } from "../client.js"

export const listProjects: AnyToolDefinition = {
  name: "jira_list_projects",
  title: "List projects",
  description:
    "List Jira projects visible to the authenticated user. Returns key (use in JQL, e.g. 'project in (PRD)'), name, projectTypeKey (software/normal/service_desk), id and lead. " +
    "Use the returned project keys in JQL: project in (PRD, SUP, OPS).",
  inputSchema: {
    type: "object",
    properties: {
      maxResults: { type: "number", minimum: 1, maximum: 100, description: "Max projects per call (default 50, max 100)" },
      startAt: { type: "number", minimum: 0, description: "Zero-based offset (default 0)" }
    }
  },
  async run(client, input) {
    const r = await client.get<any>("/project", {
      maxResults: Math.min(Number(input.maxResults ?? 50), 100),
      startAt: Number(input.startAt ?? 0)
    })
    const projects = (Array.isArray(r) ? r : r.values ?? []).map((p: any) => ({
      key: p.key,
      name: p.name,
      id: p.id,
      projectTypeKey: p.projectTypeKey,
      lead: p.lead ? (p.lead.displayName || p.lead.name) : null,
      description: p.description
    }))
    return json({
      returned: projects.length,
      projects
    })
  }
}
