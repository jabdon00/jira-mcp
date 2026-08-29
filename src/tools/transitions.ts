import type { AnyToolDefinition } from "./types.js"
import { json } from "../client.js"

export const getTransitions: AnyToolDefinition = {
  name: "jira_get_transitions",
  title: "Issue status transitions",
  description:
    "Returns the list of status transitions available for an issue (read-only view of which statuses it can move from the current one to). Each item: transition id, 'to' status name (with id), and available transitions context. " +
    "This is read-only; the MCP does not perform any transition.",
  inputSchema: {
    type: "object",
    required: ["key"],
    properties: {
      key: { type: "string", description: "Issue key, e.g. 'PRD-195770'" }
    }
  },
  async run(client, input) {
    const r = await client.get<any>(`/issue/${encodeURIComponent(input.key as string)}/transitions`)
    const from = r.transitions?.map((t: any) => t.id)
    const transitions = (r.transitions ?? []).map((t: any) => ({
      id: t.id,
      name: t.name,
      to: t.to ? { name: t.to.name, id: t.to.id, statusCategory: t.to.statusCategory?.name } : null
    }))
    return json({
      key: input.key,
      fromTransitionIds: from,
      count: transitions.length,
      transitions
    })
  }
}
