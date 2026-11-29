export type PromptTag = { tag: string; chinese: string; category: number; match: string; score: number };
export type PromptRow = { en: string; zh: string };
export type PromptResult = { prompt: string; rows: PromptRow[]; tags: PromptTag[]; warnings?: string; model: string };
export type PromptHistoryEntry = {
  id: string;
  createdAt: number;
  mode: string;
  request: string;
  manualTags: string[];
  result: PromptResult;
};
export type PromptTarget = { tabId: string; mode: string };
export type PromptUndo = PromptTarget & { before: string; after: string };
export const PROMPT_HISTORY_LIMIT = 20;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function readPromptResult(value: unknown): PromptResult | null {
  if (!record(value) || typeof value.prompt !== "string" || !value.prompt.trim() || !Array.isArray(value.rows)) return null;
  const rows = value.rows.filter((row): row is PromptRow =>
    record(row) && typeof row.en === "string" && typeof row.zh === "string");
  const tags = Array.isArray(value.tags) ? value.tags.filter((tag): tag is PromptTag =>
    record(tag) && typeof tag.tag === "string" && typeof tag.chinese === "string" &&
    typeof tag.category === "number" && typeof tag.match === "string" && typeof tag.score === "number") : [];
  return {
    prompt: value.prompt,
    rows,
    tags,
    model: typeof value.model === "string" ? value.model : "",
    ...(typeof value.warnings === "string" ? { warnings: value.warnings } : {}),
  };
}

export function readPromptHistory(value: unknown): PromptHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: PromptHistoryEntry[] = [];
  const ids = new Set<string>();
  for (const item of value) {
    if (!record(item) || typeof item.id !== "string" || !item.id || ids.has(item.id) ||
        typeof item.createdAt !== "number" || !Number.isFinite(item.createdAt) ||
        typeof item.mode !== "string" || typeof item.request !== "string") continue;
    const result = readPromptResult(item.result);
    if (!result) continue;
    entries.push({
      id: item.id,
      createdAt: item.createdAt,
      mode: item.mode,
      request: item.request,
      manualTags: Array.isArray(item.manualTags)
        ? item.manualTags.filter((tag): tag is string => typeof tag === "string") : [],
      result,
    });
    ids.add(item.id);
    if (entries.length === PROMPT_HISTORY_LIMIT) break;
  }
  return entries;
}

export function rememberPrompt(history: PromptHistoryEntry[], entry: PromptHistoryEntry): PromptHistoryEntry[] {
  return [entry, ...history.filter((item) =>
    item.id !== entry.id &&
    !(item.mode === entry.mode && item.request === entry.request &&
      item.result.prompt === entry.result.prompt && item.result.model === entry.result.model &&
      JSON.stringify(item.manualTags) === JSON.stringify(entry.manualTags))
  )].slice(0, PROMPT_HISTORY_LIMIT);
}

export function composePrompt(before: string, generated: string, action: "replace" | "append"): string {
  const incoming = generated.trim();
  if (!incoming) return before;
  if (action === "replace" || !before.trim()) return incoming;
  // Avoid a duplicate tail on a rapid second click, without rewriting tags or weights.
  if (before.trim() === incoming || before.trimEnd().endsWith("\n" + incoming)) return before;
  return before + (before.endsWith("\n") ? "" : "\n") + incoming;
}

export function readPromptUndo(value: unknown): PromptUndo | null {
  if (!record(value) || typeof value.tabId !== "string" || typeof value.mode !== "string" ||
      typeof value.before !== "string" || typeof value.after !== "string") return null;
  return { tabId: value.tabId, mode: value.mode, before: value.before, after: value.after };
}

export function canUndoPrompt(undo: PromptUndo | null, target: PromptTarget, current: string): boolean {
  return undo !== null && undo.tabId === target.tabId && undo.mode === target.mode && current === undo.after;
}
