// Copies what the report needs from a trial's work item and result into plain data. vally may free a trial's
// trajectory once the run is summarised, so the reporter calls this as each trial finishes.

const parse = (v) => {
  if (typeof v !== "string") return v ?? {};
  try { return JSON.parse(v); } catch { return { value: v }; }
};

// A tool_result event's output: its result, as text or { content, detailedContent }, or its error
function toolOutput(res) {
  const v = res?.result;
  if (typeof v === "string") return v;
  return v ? v.detailedContent || v.content || "" : res?.error?.message ?? "";
}

// The agent session in order, as { kind: "user" | "thinking" | "assistant" | "context", text, name? } items and
// tool calls { kind: "tool", name, args, output, success }
export function conversation(events = []) {
  const results = new Map(events.filter((e) => e.type === "tool_result").map((e) => [e.data?.toolCallId, e.data]));
  return events.flatMap((e) => {
    const d = e.data ?? {};
    switch (e.type) {
      case "user_message": return [{ kind: "user", text: d.content ?? "" }];
      case "skill_activation": return [{ kind: "context", name: d.name, text: d.content ?? d.path ?? "" }];
      case "reasoning": return d.content ? [{ kind: "thinking", text: d.content }] : [];
      case "assistant_message": return d.content ? [{ kind: "assistant", text: d.content }] : [];
      case "error": return [{ kind: "assistant", text: `Error: ${d.message}` }];
      case "tool_call": {
        const res = results.get(d.toolCallId);
        return [{ kind: "tool", name: d.toolName, args: parse(d.arguments), output: toolOutput(res), success: res?.success }];
      }
      default: return [];
    }
  });
}

// A trial passes when it ran to completion and its graders, if any, passed
function trialStatus(result) {
  if (result.status !== "success") return result.status;
  return result.grade?.passed === false ? "failed" : "passed";
}

// Grader names are unique across an eval, so each starts with its stimulus's name, which the report leaves out
function graderName(stimulus, g) {
  const name = g.configuredName ?? g.name;
  return name.startsWith(`${stimulus}-`) ? name.slice(stimulus.length + 1) : name;
}

const SCALE_MAX = { binary: 1, scale_1_5: 5, scale_1_10: 10 };

// A grader's result. An LLM judge's also has its score, from 0 to 1, and each rubric criterion's score and reasoning.
// Program graders explain a failure on stderr.
export function toGrader(stimulus, g) {
  const grader = { name: graderName(stimulus, g), passed: g.passed, feedback: g.metadata?.stderr?.trim() || g.evidence };
  if (g.kind !== "llm") return grader;
  const max = SCALE_MAX[g.metadata?.scoring];
  return {
    ...grader,
    score: g.score,
    criteria: (g.metadata?.rubric_scores ?? []).map((c) => ({
      text: c.criterion,
      score: max ? `${c.score}/${max}` : String(c.score),
      reasoning: c.reasoning,
    })),
  };
}

export function toTrial(item, result) {
  const t = result.trajectory;
  const metrics = t?.metrics ?? {};
  const tokens = metrics.tokenUsage ?? {};
  const stimulus = item.stimulus.name;
  return {
    evalName: item.evalName,
    evalFilePath: item.evalFilePath,
    stimulus,
    model: item.model,
    trialIndex: item.trialIndex ?? 0,
    status: trialStatus(result),
    error: result.error ?? result.skipReason,
    durationMs: result.durationMs,
    startedAt: t?.metadata?.startedAt,
    workDir: t?.workDir,
    // The workspace's diff from just before the agent started, as vally writes to workspace.patch
    diff: t?.workspacePatch ?? t?.diff ?? null,
    graders: (result.grade?.details ?? []).map((g) => toGrader(stimulus, g)),
    conversation: conversation(t?.events),
    usage: {
      turns: metrics.turnCount,
      toolCalls: metrics.toolCallCount,
      inputTokens: tokens.inputTokens,
      outputTokens: tokens.outputTokens,
      // vally reports Copilot's cost in billionths of an AI Credit; a trial without a cost leaves it unavailable
      aiCredits: tokens.cost?.unit === "nano-aiu" ? tokens.cost.amount / 1e9 : undefined,
    },
  };
}

// A trial-result record from results.jsonl as the work item and result vally passes to onTrialResult. The record
// leaves the workspace's diff in a file, so the caller reads it from the record's trajectory.diffPath.
export function fromRecord(record, diff) {
  return {
    item: {
      evalName: record.evalName,
      evalFilePath: record.evalFilePath,
      stimulus: { name: record.stimulus },
      model: record.model,
      trialIndex: Number(/::trial-(\d+)$/.exec(record.itemId ?? "")?.[1] ?? 0),
    },
    result: {
      status: record.status,
      error: record.error,
      skipReason: record.skipReason,
      durationMs: record.durationMs,
      grade: record.gradeResult,
      trajectory: record.trajectory && { ...record.trajectory, workspacePatch: diff },
    },
  };
}
