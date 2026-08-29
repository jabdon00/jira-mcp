import type { AnyToolDefinition } from "./types.js"
import { json } from "../client.js"

const DEFAULT_FIELDS = ["summary", "status", "assignee", "priority", "issuetype", "project", "updated", "labels", "description"]

export const searchIssues: AnyToolDefinition = {
  name: "jira_search_issues",
  title: "Search issues (JQL)",
  description:
    "Search Jira issues with a JQL query. Returns key, summary, status, assignee, priority, project, updated, labels and a truncated description per issue, plus total count and pagination (startAt/maxResults/total). " +
    "Examples: jql='project in (PRD) AND status = Done ORDER BY updated DESC', " +
    "jql='assignee = currentuser() AND type = Bug AND resolution is empty', " +
    "jql='text ~ \"firewall\" AND fixVersion in (v1.2, v1.3)'. " +
    "Use 'fields' to override which issue fields are returned (csv, or pass an array).",
  inputSchema: {
    type: "object",
    required: ["jql"],
    properties: {
      jql: {
        type: "string",
        description:
          "JQL query. Examples: 'project in (PRD) ORDER BY updated DESC', 'type = Bug AND assignee = donyavi.j', 'text ~ \"login\"'"
      },
      fields: {
        type: "array",
        items: { type: "string" },
        description:
          "Optional explicit list of issue fields to return (overrides default set). Use 'summary,status,assignee,updated' for a light response. Pass '*all' as the single value to fetch every field."
      },
      startAt: {
        type: "number",
        minimum: 0,
        description: "Zero-based result offset for pagination (default 0)"
      },
      maxResults: {
        type: "number",
        minimum: 1,
        maximum: 50,
        description: "Max issues per page (default 10, max 50 on this server)"
      }
    }
  },
  async run(client, input) {
    const fields =
      Array.isArray(input.fields) && (input.fields as unknown[]).length
        ? (input.fields as string[])
        : undefined
    const result = await client.search<any>({
      jql: input.jql as string,
      fields: fields ?? DEFAULT_FIELDS,
      startAt: Number(input.startAt ?? 0),
      maxResults: Math.min(Number(input.maxResults ?? 10), 50)
    })
    const issues = (result.issues ?? []).map((i: any) => {
      const f = i.fields ?? {}
      return {
        key: i.key,
        id: i.id,
        summary: f.summary ?? null,
        status: f.status?.name ?? null,
        issuetype: f.issuetype?.name ?? null,
        project: f.project?.key ?? null,
        assignee: f.assignee ? (f.assignee.displayName || f.assignee.name) : null,
        priority: f.priority?.name ?? null,
        updated: f.updated ?? null,
        labels: f.labels ?? [],
        description: f.description
          ? String(f.description).slice(0, 300) + (String(f.description).length > 300 ? "…" : "")
          : null,
        url: (client.baseUrl + "/browse/" + i.key) as string
      }
    })
    return json({
      total: result.total,
      startAt: result.startAt,
      maxResults: result.maxResults,
      returned: issues.length,
      nextStartAt: result.startAt + issues.length < result.total ? result.startAt + issues.length : null,
      issues
    })
  }
}

export const getIssue: AnyToolDefinition = {
  name: "jira_get_issue",
  title: "Get a single issue",
  description:
    "Get the full details of one issue by its key (format PROJECT-NUMBER, e.g. PRD-195770). Returns id, key, summary, description, status, type, assignee, reporter, priority, labels, created/updated timestamps, project, versions and a compact set of common fields. " +
    "Pass 'fields' to select a subset (csv), e.g. 'summary,status,assignee,description,comment' — some Jira fields may require the expander to resolve.",
  inputSchema: {
    type: "object",
    required: ["key"],
    properties: {
      key: {
        type: "string",
        description: "Issue key, e.g. 'PRD-195770' (project key + '-' + number, case-insensitive)"
      },
      fields: {
        type: "string",
        description: "Optional csv of fields to return (e.g. 'summary,status,assignee,description,comment'). Omit for a sensible default set."
      }
    }
  },
  async run(client, input) {
    const fields = input.fields as string | undefined
    const r = await client.get<any>(`/issue/${encodeURIComponent(input.key as string)}`, {
      fields
    })
    const f = r.fields ?? {}
    return json({
      key: r.key,
      id: r.id,
      webUrl: client.baseUrl + "/browse/" + r.key,
      summary: f.summary ?? null,
      description: f.description ?? null,
      status: f.status ? { name: f.status.name, category: f.status.statusCategory?.name } : null,
      issuetype: f.issuetype ? { name: f.issuetype.name, subtask: f.issuetype.subtask } : null,
      project: f.project ? { key: f.project.key, name: f.project.name } : null,
      assignee: f.assignee ? { name: f.assignee.name, displayName: f.assignee.displayName } : null,
      reporter: f.reporter ? { name: f.reporter.name, displayName: f.reporter.displayName } : null,
      priority: f.priority ? f.priority.name : null,
      labels: f.labels ?? [],
      components: (f.components ?? []).map((c: any) => ({ name: c.name, id: c.id })),
      fixVersions: (f.fixVersions ?? []).map((v: any) => ({ name: v.name, id: v.id })),
      created: f.created ?? null,
      updated: f.updated ?? null,
      commentCount: f.comment?.comments?.length ?? 0
    })
  }
}

export const getComments: AnyToolDefinition = {
  name: "jira_get_comments",
  title: "Get comments on an issue",
  description:
    "Get the read-only list of comments on an issue. Returns author (name/displayName), created/updated timestamps and the comment body (truncated to 500 chars). Pass 'expand=body' on fields if you need the full rendered body.",
  inputSchema: {
    type: "object",
    required: ["key"],
    properties: {
      key: { type: "string", description: "Issue key, e.g. 'PRD-195770'" },
      startAt: { type: "number", minimum: 0, description: "Zero-based offset (default 0)" },
      maxResults: { type: "number", minimum: 1, maximum: 500, description: "Max comments per page (default 50)" }
    }
  },
  async run(client, input) {
    const r = await client.get<any>(`/issue/${encodeURIComponent(input.key as string)}/comment`, {
      startAt: Number(input.startAt ?? 0),
      maxResults: Math.min(Number(input.maxResults ?? 50), 500)
    })
    const comments = (r.comments ?? []).map((c: any) => ({
      id: c.id,
      author: c.author ? (c.author.displayName || c.author.name) : null,
      created: c.created,
      updated: c.updated,
      visibility: c.visibility?.type ?? null,
      body: c.body ? String(c.body).slice(0, 500) : ""
    }))
    return json({
      key: input.key,
      total: comments.length,
      returned: comments.length,
      comments
    })
  }
}
