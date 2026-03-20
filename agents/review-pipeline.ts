import { query } from "@anthropic-ai/claude-agent-sdk";

// --- Types ---
interface AgentResult {
  status: "approved" | "needs_changes" | "done" | "failed";
  summary: string;
  comments?: string[];
}

interface IterationLog {
  iteration: number;
  developer: AgentResult;
  reviewer: AgentResult;
  tester?: AgentResult;
}

// --- Config ---
const MAX_ITERATIONS = 3;
const PROJECT_CWD = "/Users/jigsaw/Projects/AI/multi-agent-demo";

// --- Agents ---

async function runDeveloper(task: string, feedback?: string[]): Promise<AgentResult> {
  const prompt = feedback
    ? `The file components/Button.tsx already exists. Fix these specific issues in it — do NOT rewrite from scratch, only apply the fixes listed below:

${feedback.map((f, i) => `${i + 1}. ${f}`).join("\n")}

After fixing, respond with ONLY this JSON (no markdown, no extra text):
{"status":"done","summary":"<one sentence describing what you fixed>","files_changed":["components/Button.tsx"]}`
    : `Task: ${task}

Respond with ONLY this JSON when done (no markdown, no extra text):
{"status":"done","summary":"<one sentence describing what you built>","files_changed":["components/Button.tsx"]}`;

  for await (const message of query({
    prompt,
    options: {
      cwd: PROJECT_CWD,
      allowedTools: ["Read", "Edit", "Write", "Glob", "Grep"],
    },
  })) {
    if ("result" in message) {
      return parseResult(message.result);
    }
  }

  return { status: "failed", summary: "No result" };
}

async function runReviewer(): Promise<AgentResult> {
  for await (const message of query({
    prompt: `Read the file components/Button.tsx and review it.

Evaluate against these 5 criteria (score 1-5 each):
1. Correctness — does it actually work?
2. TypeScript strictness — proper types, no "any"?
3. Accessibility — aria attributes, screen reader support?
4. Next.js conventions — imports, JSX transform, etc?
5. Robustness — edge cases, prop ordering, defaults?

Approve ONLY if ALL scores are 4 or above.

Respond with ONLY this JSON (no markdown, no code blocks, no extra text):
{"status":"approved","summary":"...","comments":[]}
OR
{"status":"needs_changes","summary":"...","comments":["issue 1","issue 2","issue 3"]}

The "comments" array must contain short, actionable fix instructions (not descriptions).`,
    options: {
      cwd: PROJECT_CWD,
      allowedTools: ["Read", "Glob", "Grep"],
    },
  })) {
    if ("result" in message) {
      return parseResult(message.result);
    }
  }

  return { status: "failed", summary: "No result" };
}

async function runTester(context: string): Promise<AgentResult> {
  for await (const message of query({
    prompt: `Write and run tests for this code:\n\n${context}`,
    options: {
      cwd: PROJECT_CWD,
      allowedTools: ["Read", "Edit", "Write", "Bash", "Glob", "Grep"],
      agents: {
        tester: {
          description: "QA engineer. Writes and runs tests.",
          prompt: `You are a QA engineer.
Write Jest/Vitest tests, run them, report results.
Respond with JSON: { "status": "done" | "failed", "summary": "...", "comments": [...] }`,
          tools: ["Read", "Edit", "Write", "Bash", "Glob", "Grep"],
        },
      },
    },
  })) {
    if ("result" in message) {
      return parseResult(message.result);
    }
  }

  return { status: "failed", summary: "No result" };
}

// --- Orchestrator ---

async function runPipeline(task: string) {
  const logs: IterationLog[] = [];
  let feedback: string[] | undefined;

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    console.log(`\n=== Iteration ${i + 1}/${MAX_ITERATIONS} ===`);

    // 1. Developer writes/fixes
    console.log("🔨 Developer...");
    const devResult = await runDeveloper(task, feedback);
    console.log(`   → ${devResult.summary}`);

    // 2. Reviewer checks
    console.log("👁  Reviewer...");
    const reviewResult = await runReviewer();
    console.log(`   → ${reviewResult.status}: ${reviewResult.summary}`);

    const log: IterationLog = {
      iteration: i + 1,
      developer: devResult,
      reviewer: reviewResult,
    };

    if (reviewResult.status === "approved") {
      // 3. Tester writes and runs tests
      console.log("🧪 Tester...");
      const testResult = await runTester(devResult.summary);
      console.log(`   → ${testResult.status}: ${testResult.summary}`);

      log.tester = testResult;
      logs.push(log);

      if (testResult.status === "done") {
        console.log("\n✅ Pipeline complete!");
        break;
      }

      // tests failed — back to Developer
      feedback = testResult.comments;
    } else {
      // reviewer not happy — back to Developer with comments
      feedback = reviewResult.comments;
      logs.push(log);
    }

    if (i === MAX_ITERATIONS - 1) {
      console.log("\n❌ Max iterations reached.");
    }
  }

  // --- Full log ---
  console.log("\n=== Full Log ===");
  console.log(JSON.stringify(logs, null, 2));
}

// --- Helper ---

function parseResult(text: string): AgentResult {
  try {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
  } catch {}
  return { status: "done", summary: text };
}

// --- Run ---

runPipeline("Create a simple Button component in Next.js with TypeScript");
