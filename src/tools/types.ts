import type { TextContent } from "@modelcontextprotocol/sdk/types.js"
import type { JiraClient } from "../client.js"

export type ToolInput = Record<string, unknown>

export interface AnyToolDefinition {
  name: string
  title?: string
  description: string
  inputSchema: Record<string, unknown>
  run: (client: JiraClient, input: ToolInput) => Promise<TextContent[]>
}
