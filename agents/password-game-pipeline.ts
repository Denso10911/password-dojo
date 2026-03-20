import { query } from "@anthropic-ai/claude-agent-sdk";

// --- Types ---
interface Rule {
  id: number;
  text: string;
  check: string; // JS expression as string, e.g. "password.length >= 8"
}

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
const MAX_ITERATIONS = 20;
const PROJECT_CWD = "/Users/jigsaw/Projects/AI/multi-agent-demo";

// --- Rule Designer ---

async function runRuleDesigner(): Promise<Rule[]> {
  console.log("\n🎲 Rule Designer thinking...");

  for await (const message of query({
    prompt: `You are a game designer creating rules for a "Password Game".

## Hard constraint
The password must be AT MOST 8 characters long. This is non-negotiable.

## Your job
Find the LARGEST possible set of creative, fun validation rules that:
- Are all satisfiable simultaneously by some password of max 8 chars
- Have zero conflicts with each other
- Are progressively harder (rule 1 easiest, last hardest)

## Be creative — use these categories for inspiration
Mix rules from different categories to maximize count without conflicts:

**Length & structure**
- min/max length (consistent with 8 char limit)
- starts with uppercase, ends with specific char type

**Character presence**
- contains digit, uppercase, lowercase, special char
- contains a vowel, contains a consonant

**Time & calendar** (evaluated at runtime using JS Date)
- must contain the current day of week name (e.g. "Mon")
- must contain the current month abbreviated (e.g. "Mar")
- must contain a number equal to current day of month (e.g. "20")
- must contain the last digit of the current year (e.g. "6" for 2026)

**Math & counts**
- sum of all digits equals X
- number of uppercase letters equals X
- total special chars >= X

**Position rules**
- first char is a letter
- last char is "!"  or a digit
- second char is uppercase

**Fun/creative**
- must contain a roman numeral character (I V X L C D M)
- must contain a chess piece symbol or card suit (♠♥♦♣)
- must contain a currency symbol ($€£¥)
- must not contain the same character twice in a row
- must contain a palindrome of length 3 (e.g. "aba")
- must contain a prime number as a substring ("2","3","5","7","11","13")

## How to think
1. List candidate rules from the categories above
2. For each pair — check: can both be true for the same 8-char string?
3. Discard conflicting ones
4. Build the largest compatible set
5. Construct ONE example password that passes all rules

## Technical rules
- No rule may require more than 8 characters total
- Each rule checkable with simple JS only (no external libs)
- For date-based rules use: new Date() in the check expression

In the "check" field use "p" as the variable name.
Use only: p.length, p.includes(), /regex/.test(p), p.match(), p.split(), .filter(), .reduce(), new Date()

Respond with ONLY this JSON (no markdown, no extra text):
{
  "examplePassword": "max 8 char password that passes ALL rules",
  "rules": [
    { "id": 1, "text": "human readable description", "check": "p.length >= 4" },
    ...
  ]
}`,
    options: {
      cwd: PROJECT_CWD,
      allowedTools: [],
    },
  })) {
    if ("result" in message) {
      try {
        const match = message.result.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          console.log(`   → Example password: "${parsed.examplePassword}"`);
          console.log(`   → Generated ${parsed.rules.length} rules`);
          return parsed.rules as Rule[];
        }
      } catch {
        console.log("   → Failed to parse rules, will retry");
      }
    }
  }

  // fallback — never reached in practice
  return [];
}

// --- Agents ---

async function runDeveloper(rules: Rule[], feedback?: string[]): Promise<AgentResult> {
  const rulesJson = JSON.stringify(rules, null, 2);

  const prompt = feedback
    ? `Fix these specific issues in components/PasswordGame.tsx — do NOT rewrite from scratch:

${feedback.map((f, i) => `${i + 1}. ${f}`).join("\n")}

After fixing, respond with ONLY this JSON (no markdown, no extra text):
{"status":"done","summary":"<one sentence describing what you fixed>","files_changed":["components/PasswordGame.tsx"]}`
    : `Create a React component at components/PasswordGame.tsx and add it to app/page.tsx.

## The Game
A password input that reveals validation rules one by one as the user plays.

## Exact reveal logic (CRITICAL — implement exactly as described)
Each rule has an id, text, and a check expression (use variable "p" for the password string).

On Submit click:
1. Evaluate ALL rules against the current password (in order by id)
2. Find the first rule that FAILS
3. If no rule has been shown yet → show that first failing rule as red
4. If rules are already shown:
   - All previously shown rules that now PASS → mark green permanently
   - Find the next unshown rule in order that FAILS → show it as red
   - If a previously unshown rule already PASSES → skip it silently (never show it)
5. If ALL rules pass → show success screen

## State to track
- shownRuleIds: Set<number> — rules the user has seen (green or red)
- passedRuleIds: Set<number> — rules permanently passed (green)
- currentFailingId: number | null — the one red rule shown right now

## Key rules
- Validation ONLY on Submit click, never on keystroke
- Once a rule turns green it stays green forever
- Rules never appear twice
- A rule that was never shown (because user skipped it by satisfying it early) stays hidden forever
- Show success screen only when ALL ${rules.length} rules pass simultaneously

## The rules (use these exactly — do not invent your own):
${rulesJson}

## Implementation
- TypeScript + React hooks (useState)
- Tailwind CSS for styling
- Input field + "Submit" button
- Rules list below the button
- Success screen with 🎉 when all rules pass

After building, respond with ONLY this JSON (no markdown, no extra text):
{"status":"done","summary":"<one sentence>","files_changed":["components/PasswordGame.tsx","app/page.tsx"]}`;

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

async function runReviewer(rules: Rule[]): Promise<AgentResult> {
  const exampleChecks = rules.slice(0, 3).map(r =>
    `- rule ${r.id}: "${r.text}" (check: ${r.check})`
  ).join("\n");

  for await (const message of query({
    prompt: `Read components/PasswordGame.tsx and review the implementation.

Trace this exact scenario before scoring:
User submits a password that satisfies rules 1-3 but fails rule 4.
Expected: rules 1-3 shown as green, rule 4 shown as red, rules 5+ hidden.

First 3 rules for reference:
${exampleChecks}

Evaluate (score 1-5 each):
1. Reveal logic: only first failing unshown rule is revealed per submit
2. Skip logic: rules already passing when first seen are silently skipped
3. Green rules stay green permanently after passing
4. Validation triggers ONLY on Submit click, not on keystroke
5. TypeScript: no implicit "any", correct types
6. Success screen shown when ALL rules pass simultaneously

Approve ONLY if ALL scores >= 4.

Respond with ONLY this JSON (no markdown, no code blocks):
{"status":"approved","summary":"...","comments":[]}
OR
{"status":"needs_changes","summary":"...","comments":["fix 1","fix 2"]}`,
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

async function runTester(rules: Rule[]): Promise<AgentResult> {
  const rule1 = rules[0];
  const rule2 = rules[1];

  for await (const message of query({
    prompt: `Write and run Playwright e2e tests for the PasswordGame component.
The dev server is already running at http://localhost:3000.

Steps:
1. Install playwright if needed: npx playwright install --with-deps chromium
2. Write tests in e2e/password-game.spec.ts
3. Run: npx playwright test e2e/password-game.spec.ts --reporter=line

The first two rules are:
- Rule 1: "${rule1.text}" (check: ${rule1.check})
- Rule 2: "${rule2.text}" (check: ${rule2.check})

Acceptance criteria:
- Page loads with input and Submit button visible
- Before any submit: no rules shown
- Submit with a password failing rule 1 → rule 1 shown as red
- Submit with a password passing rule 1 but failing rule 2 → rule 1 green, rule 2 red
- Submit with a password passing rules 1 AND 2 AND skipping rule 2 if already satisfied → correct state
- Rules never appear twice in the list
- Validation does NOT trigger on keystroke
- Already-green rules stay green after next submit
- Success screen appears when all rules pass

Respond with ONLY this JSON (no markdown, no extra text):
{"status":"done","summary":"<X/Y tests passed>","comments":[]}
OR
{"status":"failed","summary":"<what failed>","comments":["fix 1","fix 2"]}`,
    options: {
      cwd: PROJECT_CWD,
      allowedTools: ["Read", "Edit", "Write", "Bash", "Glob", "Grep"],
    },
  })) {
    if ("result" in message) {
      return parseResult(message.result);
    }
  }

  return { status: "failed", summary: "No result" };
}

// --- Orchestrator ---

async function runPipeline() {
  const logs: IterationLog[] = [];
  let feedback: string[] | undefined;

  console.log("🚀 Password Game Pipeline started");
  console.log(`   Max iterations: ${MAX_ITERATIONS}`);
  console.log("   Make sure 'npm run dev' is running on localhost:3000");

  // Step 0 — Rule Designer generates rules once
  const rules = await runRuleDesigner();
  if (!rules.length) {
    console.log("❌ Rule Designer failed to generate rules.");
    return;
  }
  console.log(`   ✓ ${rules.length} rules ready\n`);

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    console.log(`\n${"=".repeat(50)}`);
    console.log(`  Iteration ${i + 1}/${MAX_ITERATIONS}`);
    console.log("=".repeat(50));

    // 1. Developer builds/fixes
    console.log("\n🔨 Developer working...");
    const devResult = await runDeveloper(rules, feedback);
    console.log(`   → ${devResult.summary}`);

    // 2. Reviewer checks
    console.log("\n👁  Reviewer checking...");
    const reviewResult = await runReviewer(rules);
    console.log(`   → ${reviewResult.status}: ${reviewResult.summary}`);

    const log: IterationLog = {
      iteration: i + 1,
      developer: devResult,
      reviewer: reviewResult,
    };

    if (reviewResult.status === "approved") {
      // 3. Tester runs e2e
      console.log("\n🧪 Tester running e2e tests...");
      const testResult = await runTester(rules);
      console.log(`   → ${testResult.status}: ${testResult.summary}`);

      log.tester = testResult;
      logs.push(log);

      if (testResult.status === "done") {
        console.log("\n✅ Pipeline complete! All tests passed.");
        break;
      }

      feedback = testResult.comments;
      console.log(`\n   Tests failed, sending back to Developer...`);
    } else {
      feedback = reviewResult.comments;
      logs.push(log);
      console.log(`\n   Review failed, sending back to Developer...`);
      if (feedback?.length) {
        console.log("   Issues to fix:");
        feedback.forEach((f, idx) => console.log(`   ${idx + 1}. ${f}`));
      }
    }

    if (i === MAX_ITERATIONS - 1) {
      logs.push(log);
      console.log("\n❌ Max iterations reached without passing all tests.");
    }
  }

  // --- Save logs ---
  const fs = await import("fs");
  const logPath = "agents/pipeline-log.json";
  fs.writeFileSync(logPath, JSON.stringify({ rules, iterations: logs }, null, 2));
  console.log(`\n📋 Full log saved to ${logPath}`);
}

// --- Helper ---

function parseResult(text: string): AgentResult {
  try {
    const match = text.match(/\{[\s\S]*?\}/);
    if (match) return JSON.parse(match[0]);
  } catch {}
  return { status: "done", summary: text.slice(0, 200) };
}

// --- Run ---
runPipeline();
