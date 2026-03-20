import { query } from "@anthropic-ai/claude-agent-sdk";

// --- Types ---
interface Rule {
  id: number;
  text: string;
  check: string;
}

interface AgentResult {
  status: "approved" | "needs_changes" | "done" | "failed";
  summary: string;
  comments?: string[];
}

interface IterationLog {
  iteration: number;
  developer: AgentResult;
  designer?: AgentResult;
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
- last char is "!" or a digit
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
      const raw = message.result;
      // Try to extract JSON — handle markdown code blocks and bare JSON
      const stripped = raw.replace(/```(?:json)?\s*/g, "").replace(/```/g, "");
      // Find the outermost { ... } by scanning for balanced braces
      const start = stripped.indexOf("{");
      if (start !== -1) {
        let depth = 0;
        let end = -1;
        for (let i = start; i < stripped.length; i++) {
          if (stripped[i] === "{") depth++;
          else if (stripped[i] === "}") {
            depth--;
            if (depth === 0) { end = i; break; }
          }
        }
        if (end !== -1) {
          try {
            const parsed = JSON.parse(stripped.slice(start, end + 1));
            console.log(`   → Example password: "${parsed.examplePassword}"`);
            console.log(`   → Generated ${parsed.rules.length} rules`);
            return parsed.rules as Rule[];
          } catch (e) {
            console.log("   → JSON parse error:", (e as Error).message);
            console.log("   → Raw (first 500):", raw.slice(0, 500));
          }
        }
      } else {
        console.log("   → No JSON found in response");
        console.log("   → Raw (first 500):", raw.slice(0, 500));
      }
    }
  }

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
- shownRuleIds: Set<number> — rules the user has seen
- passedRuleIds: Set<number> — rules permanently passed (green)
- currentFailingId: number | null — the one red rule shown right now

## Key rules
- Validation ONLY on Submit click, never on keystroke
- Once a rule turns green it stays green forever
- Rules never appear twice
- A rule satisfied before being shown stays hidden forever
- Success only when ALL ${rules.length} rules pass simultaneously

## The rules (use these exactly):
${rulesJson}

## Implementation
- TypeScript + React hooks (useState)
- Minimal Tailwind CSS — designer will polish it
- Input field + "Submit" button
- Rules list below the button
- Focus on correct logic, not visual polish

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

async function runDesigner(feedback?: string[]): Promise<AgentResult> {
  const prompt = feedback
    ? `Improve the visual design of components/PasswordGame.tsx based on this feedback.
Do NOT touch any logic or state management — only className, layout, CSS, and structure.

${feedback.map((f, i) => `${i + 1}. ${f}`).join("\n")}

After updating, respond with ONLY this JSON (no markdown, no extra text):
{"status":"done","summary":"<one sentence describing what you improved>","files_changed":["components/PasswordGame.tsx"]}`
    : `The PasswordGame component at components/PasswordGame.tsx is functionally complete.
Make it visually stunning with a Japanese samurai aesthetic AND great UX.
Do NOT touch any logic or state management.

## Aesthetic — Feudal Japan
- Background: very dark #0a0a0f with bamboo stalks (absolute positioned divs, bg-green-900/20)
- Falling cherry blossom petals — CSS keyframe animation in app/globals.css:
  small pink circles drifting down slowly, 8-10 petals, varying speeds
- Color palette: crimson red #dc2626 accents, gold #d97706, off-white #f5f0e8 text
- Title: "⚔️ Password Dojo" in large gold text
- Submit button: "⚔️ Strike" — deep red gradient, hover:scale-105
- Progress bar: "X / N mastered" with crimson fill
- Add keyframes to app/globals.css:
  @keyframes fall (petals), @keyframes slide-in-right (rule reveal), @keyframes pulse-red (failing rule)

## UX — make it easy to play
This is the most important part. The current list is hard to scan. Fix it:

**Failing rule — make it unmissable**
- Show the current failing rule at the TOP of the list, not buried at the bottom
- Large red card with clear icon ❌ and bold text
- Pulsing red glow animation so the eye goes there immediately
- Label it "Current Challenge:" above it

**Passed rules — show below, collapsed**
- Green rules go BELOW the failing rule in a "Completed:" section
- Smaller text, muted — they are done, not important anymore
- Each with ✅ and slight strikethrough

**Visual hierarchy:**
  [ ⚔️ Password Dojo          ]
  [ input field               ]
  [ ⚔️ Strike button          ]
  [ progress bar: X/N mastered]
  [ ─── Current Challenge ─── ]
  [ ❌ Big red failing rule   ] ← eye goes here first
  [ ─── Completed ─────────── ]
  [ ✅ passed rule 1 (small)  ]
  [ ✅ passed rule 2 (small)  ]

**Empty state:** before first submit, show "Enter a password and strike to begin" in muted italic

**Success screen:**
- Full dark screen, animated petals intensified
- "⚔️ Password Mastered" in gold gradient
- "You have achieved enlightenment, warrior." italic
- Final password in monospace red-bordered box

After styling, respond with ONLY this JSON (no markdown, no extra text):
{"status":"done","summary":"<one sentence describing the design>","files_changed":["components/PasswordGame.tsx","app/globals.css"]}`;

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

Trace this scenario before scoring:
User submits a password passing rules 1-3 but failing rule 4.
Expected: rule 4 shown as red at TOP, rules 1-3 green below.

First 3 rules:
${exampleChecks}

Evaluate (score 1-5 each):
1. Reveal logic: only first failing unshown rule shown per submit
2. Skip logic: rules already passing when first seen are silently skipped
3. Green rules stay green permanently
4. Validation ONLY on Submit click
5. UX: failing rule shown prominently at top, passed rules below
6. Japanese samurai aesthetic present (dark theme, red accents, animations)
7. TypeScript: no implicit "any"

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
- Before any submit: no rules shown, placeholder text visible
- Submit failing rule 1 → failing rule shown at TOP in red
- Submit passing rule 1, failing rule 2 → rule 1 green below, rule 2 red at top
- Rules never appear twice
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
  let devFeedback: string[] | undefined;
  let designFeedback: string[] | undefined;
  let designDone = false;

  console.log("🚀 Password Game Pipeline (with Designer) started");
  console.log(`   Max iterations: ${MAX_ITERATIONS}`);
  console.log("   Make sure 'npm run dev' is running on localhost:3000");

  // Step 0 — Rule Designer
  const rules = await runRuleDesigner();
  if (!rules.length) {
    console.log("❌ Rule Designer failed.");
    return;
  }
  console.log(`   ✓ ${rules.length} rules ready\n`);

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    console.log(`\n${"=".repeat(50)}`);
    console.log(`  Iteration ${i + 1}/${MAX_ITERATIONS}`);
    console.log("=".repeat(50));

    // 1. Developer builds/fixes logic
    console.log("\n🔨 Developer working...");
    const devResult = await runDeveloper(rules, devFeedback);
    console.log(`   → ${devResult.summary}`);
    devFeedback = undefined;

    // 2. Designer polishes (once, then only if design feedback)
    let designResult: AgentResult | undefined;
    if (!designDone || designFeedback) {
      console.log("\n🎨 Designer polishing...");
      designResult = await runDesigner(designFeedback);
      console.log(`   → ${designResult.summary}`);
      designFeedback = undefined;
      designDone = true;
    }

    // 3. Reviewer checks both
    console.log("\n👁  Reviewer checking...");
    const reviewResult = await runReviewer(rules);
    console.log(`   → ${reviewResult.status}: ${reviewResult.summary}`);

    const log: IterationLog = {
      iteration: i + 1,
      developer: devResult,
      designer: designResult,
      reviewer: reviewResult,
    };

    if (reviewResult.status === "approved") {
      // 4. Tester
      console.log("\n🧪 Tester running e2e tests...");
      const testResult = await runTester(rules);
      console.log(`   → ${testResult.status}: ${testResult.summary}`);

      log.tester = testResult;
      logs.push(log);

      if (testResult.status === "done") {
        console.log("\n✅ Pipeline complete!");
        break;
      }

      devFeedback = testResult.comments;
      console.log(`\n   Tests failed, sending back to Developer...`);
    } else {
      logs.push(log);

      const allComments = reviewResult.comments ?? [];
      devFeedback = allComments.filter((c) =>
        /logic|rule|validation|typescript|type|state|bug|submit|reveal|skip/i.test(c)
      );
      designFeedback = allComments.filter((c) =>
        /design|style|color|animation|layout|ui|visual|css|tailwind|ux|position|top|bottom/i.test(c)
      );

      if (devFeedback.length === 0 && designFeedback.length === 0) {
        devFeedback = allComments;
      }

      console.log(`\n   Review failed:`);
      if (devFeedback.length) console.log(`   → ${devFeedback.length} logic issues → Developer`);
      if (designFeedback.length) console.log(`   → ${designFeedback.length} design issues → Designer`);
    }

    if (i === MAX_ITERATIONS - 1) {
      logs.push(log);
      console.log("\n❌ Max iterations reached.");
    }
  }

  const fs = await import("fs");
  const logPath = "agents/pipeline-log-design.json";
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
