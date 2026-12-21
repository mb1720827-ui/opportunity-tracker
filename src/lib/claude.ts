// The one place the app calls Claude: Claude Code on the owner's laptop (their Claude plan, no API key).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

/** Claude Code: CLAUDE_BIN, then `claude` on PATH, then the newest copy bundled with the VS Code extension. */
export function findClaude(): string {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN;
  const exe = process.platform === "win32" ? "claude.exe" : "claude";
  for (const dir of (process.env.PATH ?? "").split(process.platform === "win32" ? ";" : ":")) {
    if (dir && existsSync(join(dir, exe))) return join(dir, exe);
  }
  const extensions = join(homedir(), ".vscode", "extensions");
  const bundled = existsSync(extensions)
    ? readdirSync(extensions)
        .filter((d) => d.startsWith("anthropic.claude-code-"))
        .map((d) => join(extensions, d, "resources", "native-binary", exe))
        .filter((p) => existsSync(p))
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
    : [];
  if (bundled[0]) return bundled[0];
  throw new Error("Claude Code isn't installed. Install it, or set CLAUDE_BIN.");
}

export const isUsageLimit = (message: string) => /usage limit|rate.limit|limit reached|(?:hit|reached) your .*limit|(?:5-hour|weekly|daily|session|opus|sonnet) limit|out of .*usage|API Error: 429/i.test(message);

/** The free models' settings (FreeLLMAPI gateway address and key) from a Claude Code profile, or null if they aren't there. */
export function freeEnv(settingsJson: string): Record<string, string> | null {
  try {
    const env = (JSON.parse(settingsJson) as { env?: Record<string, unknown> }).env ?? {};
    if (typeof env.ANTHROPIC_BASE_URL !== "string" || typeof env.ANTHROPIC_AUTH_TOKEN !== "string") return null;
    return Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => typeof e[1] === "string"));
  } catch {
    return null;
  }
}

/** Read fresh each time, so repairing the profile needs no worker restart. */
export function loadFreeEnv(path = join(homedir(), ".claude", "profiles", "free", "settings.json")): Record<string, string> | null {
  try {
    return freeEnv(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

/** Claude first. Only when Claude's usage limit is reached, the same job again on the free models. */
export async function withFallback<T>(attempt: (free?: Record<string, string>) => Promise<T>, loadFree = loadFreeEnv): Promise<{ value: T; free: boolean }> {
  try {
    return { value: await attempt(), free: false };
  } catch (err) {
    if (!isUsageLimit(String(err))) throw err;
    const env = loadFree();
    if (!env) throw new Error(`Claude's usage limit is reached, and the free models aren't set up (no FreeLLMAPI address in the free profile). ${String(err).slice(0, 200)}`);
    try {
      return { value: await attempt(env), free: true };
    } catch (freeErr) {
      throw new Error(`Claude's usage limit is reached, and the free models failed too: ${String(freeErr).slice(0, 300)}`);
    }
  }
}

/**
 * Runs Claude Code on `prompt` and returns its output, validated with `schema`. Isolated: an empty temporary folder, no
 * shell or file tools, no personal settings, hooks, plugins or MCP servers. WebSearch is the only tool.
 * ANTHROPIC_* variables are removed, so it is always Claude, except when withFallback() passes the free models' settings.
 */
export function runClaude<T>(prompt: string, schema: z.ZodType<T>): Promise<{ value: T; free: boolean }> {
  return withFallback((free) => runOnce(prompt, schema, free));
}

async function runOnce<T>(prompt: string, schema: z.ZodType<T>, free?: Record<string, string>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "opp-"));
  const base = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("ANTHROPIC_") && !/^OPP_|^VAPID_/.test(k)));
  // OPP_MODEL names a Claude model, so it only applies to Claude; the gateway picks the free model.
  const model = free ? [] : ["--model", process.env.OPP_MODEL || "sonnet"];
  const args = ["-p", "--output-format", "json", "--json-schema", JSON.stringify(z.toJSONSchema(schema, { target: "draft-7" })),
    ...model, "--allowedTools", "WebSearch", "--permission-mode", "dontAsk", "--restricted",
    "--setting-sources", "project", "--strict-mcp-config", "--no-session-persistence"];
  try {
    const stdout = await new Promise<string>((resolve, reject) => {
      const child = spawn(findClaude(), args, { cwd: dir, stdio: ["pipe", "pipe", "pipe"], env: { ...base, ...free } as NodeJS.ProcessEnv });
      let out = "";
      let err = "";
      const timer = setTimeout(() => child.kill(), 10 * 60_000);
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err += d));
      child.on("error", (e) => (clearTimeout(timer), reject(e)));
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0) resolve(out);
        else reject(new Error(`Claude Code exited with ${code}: ${(err || out).slice(0, 400)}`));
      });
      child.stdin.end(prompt);
    });
    const result = JSON.parse(stdout);
    if (result.is_error) throw new Error(`Claude Code: ${String(result.result).slice(0, 400)}`);
    return schema.parse(result.structured_output);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
