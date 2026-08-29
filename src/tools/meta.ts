import type { AnyToolDefinition } from "./types.js"
import { json } from "../client.js"

export const getIssueTypes: AnyToolDefinition = {
  name: "jira_get_issue_types",
  title: "List issue types",
  description:
    "List all Jira issue types (Bug, Story, Task, Epic, Sub-task, etc.) with their id, name and subtask flag. Use the 'name' in JQL ('type = Bug') or 'issuetype' field.",
  inputSchema: { type: "object", properties: {} },
  async run(client) {
    const r = await client.get<any>("/issuetype")
    const types = (r ?? []).map((t: any) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      subtask: t.subtask,
      iconUrl: t.iconUrl
    }))
    return json({ total: types.length, issueTypes: types })
  }
}

export const getMyself: AnyToolDefinition = {
  name: "jira_get_myself",
  title: "Current authenticated user",
  description:
    "Returns the authenticated user (name, displayName, email, key). Use this to verify your token is valid, or to know 'currentuser()' resolves to in JQL (JQL 'currentuser()' maps to this account).",
  inputSchema: { type: "object", properties: {} },
  async run(client) {
    const r = await client.get<any>("/myself")
    return json({
      name: r.name,
      displayName: r.displayName,
      email: r.emailAddress,
      key: r.key,
      active: r.active,
      timeZone: r.timeZone
    })
  }
}

export const getServerInfo: AnyToolDefinition = {
  name: "jira_get_server_info",
  title: "Jira server info",
  description:
    "Returns the Jira server's version, build, deployment type (Server/Cloud/Data Center), baseUrl and serverTime. Useful to confirm the MCP is wired to the right instance.",
  inputSchema: { type: "object", properties: {} },
  async run(client) {
    const r = await client.get<any>("/serverInfo")
    return json({
      baseUrl: r.baseUrl,
      version: r.version,
      buildNumber: r.buildNumber,
      buildDate: r.buildDate,
      deploymentType: r.deploymentType,
      serverTime: r.serverTime,
      serverTitle: r.serverTitle
    })
  }
}
