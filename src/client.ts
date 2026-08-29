import type { TextContent } from "@modelcontextprotocol/sdk/types.js"

const API_BASE = "/rest/api/2"

export interface JiraClientOptions {
  baseUrl: string
  token: string
}

export interface SearchBody {
  jql?: string
  fields?: string[]
  startAt?: number
  maxResults?: number
  orderBy?: string
}

export class JiraClient {
  readonly baseUrl: string
  private readonly token: string

  constructor(opts: JiraClientOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, "")
    this.token = opts.token
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.token}`,
      Accept: "application/json"
    }
  }

  async get<T = unknown>(path: string, params: Record<string, unknown> = {}): Promise<T> {
    const url = new URL(this.baseUrl + API_BASE + path)
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === "") continue
      url.searchParams.set(key, String(value))
    }
    const res = await fetch(url, { method: "GET", headers: this.headers() })
    return this.parse<T>(res, `GET ${path}`)
  }

  async search<T = unknown>(body: SearchBody): Promise<T> {
    const url = new URL(this.baseUrl + API_BASE + "/search")
    const res = await fetch(url, {
      method: "POST",
      headers: { ...this.headers(), "Content-Type": "application/json" },
      body: JSON.stringify(body)
    })
    return this.parse<T>(res, "POST /search")
  }

  private async parse<T>(res: Response, label: string): Promise<T> {
    const text = await res.text()
    if (!res.ok) {
      let detail = text
      try {
        detail = JSON.stringify(JSON.parse(text), null, 2)
      } catch {
        // keep raw text
      }
      throw new Error(`Jira API ${res.status}: ${label}\n${detail}`)
    }
    if (!text) return undefined as T
    return JSON.parse(text) as T
  }
}

export interface ClientEnv {
  baseUrl: string
  token: string
}

export function readEnv(processEnv: NodeJS.ProcessEnv): ClientEnv {
  const baseUrl = processEnv.JIRA_URL ?? "https://jira.tiddev.com"
  const token = processEnv.JIRA_TOKEN
  if (!token) {
    throw new Error(
      "Missing credentials: set JIRA_TOKEN (your personal Jira token). Optionally set JIRA_URL (default https://jira.tiddev.com)."
    )
  }
  return { baseUrl, token }
}

export function json(value: unknown): TextContent[] {
  return [
    {
      type: "text",
      text: typeof value === "string" ? value : JSON.stringify(value, null, 2)
    }
  ]
}
