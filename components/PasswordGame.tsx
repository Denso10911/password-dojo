"use client";

import { useState } from "react";

// ── Types ────────────────────────────────────────────────────────────────────

interface Rule {
  id: number;
  text: string;
  check: (p: string) => boolean;
}

// ── Rules ────────────────────────────────────────────────────────────────────

const MONTH_ABBRS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"] as const;
const DAY_ABBRS   = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"] as const;

const RULES: Rule[] = [
  { id: 1,  text: "Password must be at least 4 characters long", check: (p) => p.length >= 4 },
  { id: 2,  text: "Password must contain at least one lowercase letter", check: (p) => /[a-z]/.test(p) },
  { id: 3,  text: "Password must contain at least one uppercase letter", check: (p) => /[A-Z]/.test(p) },
  { id: 4,  text: "Password must contain at least one digit (0–9)", check: (p) => /\d/.test(p) },
  { id: 5,  text: "Password must contain at least one vowel (a e i o u — any case)", check: (p) => /[aeiouAEIOU]/.test(p) },
  { id: 6,  text: "Password must contain at least one consonant", check: (p) => /[bcdfghjklmnpqrstvwxyz]/i.test(p) },
  { id: 7,  text: "Password must contain at least one special character: ! @ # $ % ^ & *", check: (p) => /[!@#$%^&*]/.test(p) },
  { id: 8,  text: "The first character must be an uppercase letter", check: (p) => /^[A-Z]/.test(p) },
  { id: 9,  text: "The last character must be '!' or a digit", check: (p) => /[!0-9]$/.test(p) },
  { id: 10, text: "No two identical characters may appear consecutively", check: (p) => !/(.)\\1/.test(p) },
  { id: 11, text: "Password must contain at least one Roman numeral character: I V X L C D M", check: (p) => /[IVXLCDM]/.test(p) },
  { id: 12, text: "Password must contain a prime number as a substring (2 3 5 7 11 13)", check: (p) => /13|11|2|3|5|7/.test(p) },
  { id: 13, text: `Password must contain the current month abbreviation (${MONTH_ABBRS[new Date().getMonth()]})`, check: (p) => p.includes(MONTH_ABBRS[new Date().getMonth()]) },
  { id: 14, text: `Password must contain today's day abbreviation (${DAY_ABBRS[new Date().getDay()]})`, check: (p) => p.includes(DAY_ABBRS[new Date().getDay()]) },
  { id: 15, text: "Password must contain exactly 2 uppercase letters", check: (p) => p.split("").filter((c) => /[A-Z]/.test(c)).length === 2 },
  { id: 16, text: "The letter 'r' must appear at least twice", check: (p) => p.split("").filter((c) => c === "r").length >= 2 },
  { id: 17, text: "The sum of all digits must equal exactly 2", check: (p) => p.split("").filter((c) => /\d/.test(c)).reduce((s, c) => s + parseInt(c), 0) === 2 },
  { id: 18, text: "Password must be exactly 8 characters long", check: (p) => p.length === 8 },
];

// ── Game logic ───────────────────────────────────────────────────────────────
// Rules have 4 possible states for a given password:
//   "hidden"  — never shown to user
//   "passing" — shown, currently passes (green)
//   "failing" — shown, currently fails (red)
//   "current" — the one active challenge (red, shown at top)
//
// shownRuleIds  = rules the user has ever seen (passing + failing + current)
// passedRuleIds = rules that were explicitly beaten as "current" challenge
//                 AND still pass right now (re-validated each submit)
// currentFailingId = the active challenge rule id

function computeNextState(
  p: string,
  shownRuleIds: Set<number>,
  passedRuleIds: Set<number>,
  currentFailingId: number | null,
) {
  const passes = (id: number) => RULES.find((r) => r.id === id)!.check(p);

  // All pass → success
  if (RULES.every((r) => r.check(p))) return { success: true } as const;

  const newShown = new Set(shownRuleIds);

  // Re-validate passed: remove any that no longer pass
  const newPassed = new Set<number>();
  for (const id of passedRuleIds) {
    if (passes(id)) newPassed.add(id);
  }

  // Promote currentFailingId to passed if it now passes
  if (currentFailingId !== null && passes(currentFailingId)) {
    newPassed.add(currentFailingId);
  }

  // Decide next current challenge
  const currentBeaten = currentFailingId === null || passes(currentFailingId);

  let newCurrentFailing: number | null = null;

  if (currentBeaten) {
    // Advance: find next unshown failing rule
    const next = RULES.find((r) => !newShown.has(r.id) && !r.check(p));
    if (next) {
      // Only reveal the next failing rule — skipped passing rules stay hidden
      newShown.add(next.id);
      newCurrentFailing = next.id;
    } else {
      // All unshown rules pass — find first shown rule that is still failing
      const stillFailing = RULES.find((r) => newShown.has(r.id) && !newPassed.has(r.id) && !passes(r.id));
      newCurrentFailing = stillFailing?.id ?? null;
    }
  } else {
    // Current challenge not beaten yet — keep it
    newCurrentFailing = currentFailingId;
  }

  return { success: false, newShown, newPassed, newCurrentFailing } as const;
}

// ── Decoration data ──────────────────────────────────────────────────────────

const BAMBOO = [
  { left: "3%",  top: "0",    height: "70vh", width: "3px" },
  { left: "6%",  top: "18%",  height: "82vh", width: "2px" },
  { left: "11%", top: "-4%",  height: "58vh", width: "4px" },
  { left: "87%", top: "8%",   height: "76vh", width: "3px" },
  { left: "92%", top: "0",    height: "62vh", width: "2px" },
  { left: "96%", top: "22%",  height: "80vh", width: "4px" },
];

const PETALS = [
  { left: "9%",  duration: "8s",   delay: "0s",   size: 8  },
  { left: "19%", duration: "11s",  delay: "2.1s", size: 6  },
  { left: "34%", duration: "9.5s", delay: "4.3s", size: 10 },
  { left: "49%", duration: "13s",  delay: "1.2s", size: 7  },
  { left: "61%", duration: "10s",  delay: "3.4s", size: 9  },
  { left: "74%", duration: "12s",  delay: "5.1s", size: 6  },
  { left: "84%", duration: "8.5s", delay: "0.7s", size: 8  },
  { left: "43%", duration: "14s",  delay: "6.2s", size: 7  },
  { left: "57%", duration: "9.2s", delay: "2.8s", size: 10 },
];

// ── Decoration components ────────────────────────────────────────────────────

function BambooStalks() {
  return (
    <>
      {BAMBOO.map((b, i) => (
        <div key={i} style={{ position: "absolute", left: b.left, top: b.top, width: b.width, height: b.height, background: "linear-gradient(to bottom, transparent 0%, rgba(20,83,45,0.22) 15%, rgba(20,83,45,0.18) 80%, transparent 100%)", borderRadius: "2px", pointerEvents: "none" }} />
      ))}
    </>
  );
}

function CherryPetals() {
  return (
    <>
      {PETALS.map((p, i) => (
        <div key={i} className="animate-fall" style={{ position: "absolute", left: p.left, top: "-20px", width: `${p.size}px`, height: `${p.size}px`, borderRadius: "50% 0 50% 0", backgroundColor: "rgba(251,182,206,0.65)", animationDuration: p.duration, animationDelay: p.delay, pointerEvents: "none" }} />
      ))}
    </>
  );
}

function SectionDivider({ label, color, icon }: { label: string; color: string; icon?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
      <div style={{ flex: 1, height: "1px", background: `linear-gradient(to right, transparent, ${color}50)` }} />
      <span style={{ color, fontSize: "0.65rem", fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", display: "flex", alignItems: "center", gap: "5px", padding: "4px 12px", borderRadius: "20px", border: `1px solid ${color}30`, backgroundColor: `${color}10` }}>
        {icon && <span style={{ fontSize: "0.75rem" }}>{icon}</span>}
        {label}
      </span>
      <div style={{ flex: 1, height: "1px", background: `linear-gradient(to left, transparent, ${color}50)` }} />
    </div>
  );
}

// ── Rule card components ─────────────────────────────────────────────────────

function CurrentChallengeCard({ rule }: { rule: Rule }) {
  return (
    <div
      key={rule.id}
      className="animate-pulse-red animate-slide-in-right"
      style={{ backgroundColor: "rgba(220,38,38,0.08)", border: "1px solid rgba(220,38,38,0.55)", borderLeft: "5px solid #dc2626", borderRadius: "14px", padding: "22px 24px", display: "flex", alignItems: "flex-start", gap: "16px", boxShadow: "0 6px 32px rgba(220,38,38,0.16)", position: "relative", overflow: "hidden" }}
    >
      <div style={{ position: "absolute", right: "14px", bottom: "-6px", fontSize: "5rem", fontWeight: 900, color: "rgba(220,38,38,0.07)", lineHeight: 1, userSelect: "none", pointerEvents: "none" }}>{rule.id}</div>
      <span style={{ fontSize: "1.5rem", flexShrink: 0, marginTop: "2px", filter: "drop-shadow(0 0 10px rgba(220,38,38,0.6))" }}>❌</span>
      <div style={{ flex: 1, position: "relative", zIndex: 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
          <span style={{ fontSize: "0.62rem", fontWeight: 700, letterSpacing: "0.2em", textTransform: "uppercase", color: "#ef4444" }}>Failing</span>
          <span style={{ fontSize: "0.6rem", fontWeight: 700, color: "#f87171", backgroundColor: "rgba(220,38,38,0.18)", border: "1px solid rgba(220,38,38,0.38)", borderRadius: "5px", padding: "3px 9px" }}>RULE #{rule.id}</span>
        </div>
        <p style={{ color: "#f7f2ec", fontWeight: 600, fontSize: "1rem", lineHeight: 1.7, margin: 0 }}>{rule.text}</p>
      </div>
    </div>
  );
}

function PassedRuleItem({ rule }: { rule: Rule }) {
  return (
    <li style={{ backgroundColor: "rgba(20,83,45,0.11)", border: "1px solid rgba(20,83,45,0.22)", borderLeft: "3px solid rgba(45,107,58,0.7)", borderRadius: "10px", padding: "9px 15px", display: "flex", alignItems: "center", gap: "11px" }}>
      <span style={{ fontSize: "0.75rem", flexShrink: 0, opacity: 0.55 }}>✅</span>
      <span style={{ fontSize: "0.56rem", fontWeight: 700, color: "#3d6845", backgroundColor: "rgba(20,83,45,0.25)", borderRadius: "4px", padding: "2px 6px", flexShrink: 0 }}>#{rule.id}</span>
      <p style={{ color: "#5a8c68", fontSize: "0.79rem", lineHeight: 1.5, margin: 0, textDecoration: "line-through", textDecorationColor: "rgba(78,122,88,0.55)" }}>{rule.text}</p>
    </li>
  );
}

function BrokenRuleItem({ rule }: { rule: Rule }) {
  return (
    <li style={{ backgroundColor: "rgba(220,38,38,0.07)", border: "1px solid rgba(220,38,38,0.3)", borderLeft: "3px solid rgba(220,38,38,0.6)", borderRadius: "10px", padding: "9px 15px", display: "flex", alignItems: "center", gap: "11px" }}>
      <span style={{ fontSize: "0.75rem", flexShrink: 0, opacity: 0.7 }}>❌</span>
      <span style={{ fontSize: "0.56rem", fontWeight: 700, color: "#ef4444", backgroundColor: "rgba(220,38,38,0.18)", borderRadius: "4px", padding: "2px 6px", flexShrink: 0 }}>#{rule.id}</span>
      <p style={{ color: "#f87171", fontSize: "0.79rem", lineHeight: 1.5, margin: 0 }}>{rule.text}</p>
    </li>
  );
}

// ── Success screen ───────────────────────────────────────────────────────────

function SuccessScreen({ password, onReset }: { password: string; onReset: () => void }) {
  return (
    <div style={{ background: "radial-gradient(ellipse at 50% 30%, #1a0a00 0%, #0a0a0f 65%)", minHeight: "100vh", position: "relative", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px 16px" }}>
      <BambooStalks />
      <CherryPetals />
      <div style={{ textAlign: "center", maxWidth: "540px", width: "100%", position: "relative", zIndex: 10 }}>
        <div style={{ fontSize: "4.5rem", filter: "drop-shadow(0 0 32px rgba(251,191,36,0.75))", marginBottom: "16px" }}>⚔️</div>
        <h1 style={{ fontSize: "3.25rem", fontWeight: 900, background: "linear-gradient(135deg, #b45309 0%, #d97706 30%, #fbbf24 55%, #d97706 80%, #b45309 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text", marginBottom: "14px", lineHeight: 1.1 }}>
          Password Mastered
        </h1>
        <p style={{ color: "#9a8c7a", fontStyle: "italic", fontSize: "1.05rem", marginBottom: "8px" }}>You have achieved enlightenment, warrior.</p>
        <p style={{ color: "#7d7060", fontSize: "0.8rem", marginBottom: "40px" }}>All {RULES.length} trials conquered</p>
        <div style={{ fontFamily: "monospace", border: "1px solid rgba(217,119,6,0.45)", borderTop: "3px solid rgba(217,119,6,0.8)", borderRadius: "14px", padding: "26px 32px", color: "#f7f2e8", backgroundColor: "rgba(217,119,6,0.07)", fontSize: "1.3rem", letterSpacing: "0.14em", marginBottom: "40px" }}>
          {password}
        </div>
        <button onClick={onReset} style={{ background: "linear-gradient(160deg, #e02424 0%, #b91c1c 55%, #881515 100%)", color: "#fef3e8", fontWeight: 800, fontSize: "1.1rem", padding: "16px 56px", borderRadius: "12px", border: "1px solid rgba(220,38,38,0.5)", cursor: "pointer", letterSpacing: "0.1em" }}>
          ⚔️ Begin Again
        </button>
      </div>
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export default function PasswordGame() {
  const [password, setPassword]             = useState("");
  const [shownRuleIds, setShownRuleIds]     = useState<Set<number>>(new Set());
  const [passedRuleIds, setPassedRuleIds]   = useState<Set<number>>(new Set());
  const [currentFailingId, setCurrentFailingId] = useState<number | null>(null);
  const [success, setSuccess]               = useState(false);

  function handleSubmit() {
    const result = computeNextState(password, shownRuleIds, passedRuleIds, currentFailingId);
    if (result.success) {
      setSuccess(true);
      return;
    }
    setShownRuleIds(result.newShown);
    setPassedRuleIds(result.newPassed);
    setCurrentFailingId(result.newCurrentFailing);
  }

  function handleReset() {
    setPassword("");
    setShownRuleIds(new Set());
    setPassedRuleIds(new Set());
    setCurrentFailingId(null);
    setSuccess(false);
  }

  if (success) return <SuccessScreen password={password} onReset={handleReset} />;

  // Derive display state
  // Only rules that have been explicitly shown are visible
  const visibleRules   = RULES.filter((r) => shownRuleIds.has(r.id));
  const failingRule    = visibleRules.find((r) => r.id === currentFailingId) ?? null;
  // passed = shown + in passedRuleIds (re-validated) + not the current challenge
  const passedRules    = visibleRules.filter((r) => passedRuleIds.has(r.id) && r.id !== currentFailingId);
  // broken = shown + NOT passed + not current challenge (was passing before, now broken)
  const brokenRules    = visibleRules.filter((r) => !passedRuleIds.has(r.id) && r.id !== currentFailingId);
  const passedCount    = passedRuleIds.size;
  const progressPct    = (passedCount / RULES.length) * 100;

  return (
    <div style={{ background: "radial-gradient(ellipse at 50% 0%, #110a00 0%, #0a0a0f 60%)", minHeight: "100vh", position: "relative", overflow: "hidden", display: "flex", flexDirection: "column", alignItems: "center", paddingTop: "72px", paddingBottom: "96px", paddingLeft: "16px", paddingRight: "16px" }}>
      <BambooStalks />
      <CherryPetals />

      <div style={{ width: "100%", maxWidth: "560px", position: "relative", zIndex: 10 }}>

        {/* Title */}
        <div style={{ textAlign: "center", marginBottom: "44px" }}>
          <div style={{ fontSize: "3.5rem", filter: "drop-shadow(0 0 28px rgba(217,119,6,0.65))", marginBottom: "12px" }}>⚔️</div>
          <h1 style={{ fontSize: "2.85rem", fontWeight: 900, background: "linear-gradient(140deg, #92400e 0%, #d97706 35%, #fbbf24 55%, #f59e0b 75%, #b45309 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text", marginBottom: "16px", letterSpacing: "0.03em", lineHeight: 1.1 }}>
            Password Dojo
          </h1>
          <p style={{ color: "#9a8d7e", fontStyle: "italic", fontSize: "0.95rem" }}>Forge a password worthy of the samurai</p>
        </div>

        {/* Input card */}
        <div style={{ backgroundColor: "rgba(255,255,255,0.03)", border: "1px solid rgba(217,119,6,0.25)", borderTop: "3px solid rgba(217,119,6,0.75)", borderRadius: "20px", padding: "32px 36px", boxShadow: "0 16px 56px rgba(0,0,0,0.65)", backdropFilter: "blur(12px)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
            <label htmlFor="password-input" style={{ fontSize: "0.7rem", fontWeight: 700, color: "#8a7e72", letterSpacing: "0.16em", textTransform: "uppercase" }}>Your Password</label>
            <span style={{ fontSize: "0.68rem", color: "#6b5f52", backgroundColor: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: "6px", padding: "2px 8px" }}>{password.length} chars</span>
          </div>
          <input
            id="password-input"
            type="text"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            placeholder="Type your password…"
            autoComplete="off"
            spellCheck={false}
            style={{ width: "100%", backgroundColor: "rgba(0,0,0,0.45)", border: "1.5px solid rgba(217,119,6,0.3)", borderRadius: "11px", padding: "14px 18px", color: "#f5f0e8", fontSize: "1.125rem", fontFamily: "monospace", outline: "none", boxSizing: "border-box", letterSpacing: "0.06em" }}
            onFocus={(e) => { e.currentTarget.style.borderColor = "#d97706"; e.currentTarget.style.boxShadow = "0 0 0 3px rgba(217,119,6,0.18)"; }}
            onBlur={(e) =>  { e.currentTarget.style.borderColor = "rgba(217,119,6,0.3)"; e.currentTarget.style.boxShadow = "none"; }}
          />
          <button
            onClick={handleSubmit}
            style={{ marginTop: "18px", width: "100%", background: "linear-gradient(160deg, #e02424 0%, #b91c1c 55%, #881515 100%)", color: "#fef3e8", fontWeight: 800, fontSize: "1.05rem", padding: "15px", borderRadius: "11px", border: "1px solid rgba(220,38,38,0.5)", cursor: "pointer", letterSpacing: "0.14em", display: "flex", alignItems: "center", justifyContent: "center", gap: "10px" }}
            onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-2px)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; }}
          >
            <span>⚔️</span><span>Strike</span>
          </button>
        </div>

        {/* Progress bar */}
        {passedCount > 0 && (
          <div style={{ marginTop: "26px", backgroundColor: "rgba(255,255,255,0.025)", border: "1px solid rgba(217,119,6,0.18)", borderTop: "2px solid rgba(217,119,6,0.35)", borderRadius: "14px", padding: "18px 22px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px" }}>
              <span style={{ color: "#7a6e62", fontSize: "0.67rem", letterSpacing: "0.18em", textTransform: "uppercase", fontWeight: 700 }}>Mastery</span>
              <span style={{ color: "#e6a830", fontSize: "0.88rem", fontWeight: 800 }}>{passedCount} <span style={{ color: "#7a6040" }}>/ {RULES.length}</span></span>
            </div>
            <div style={{ height: "10px", backgroundColor: "rgba(255,255,255,0.05)", borderRadius: "8px", overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${progressPct}%`, background: "linear-gradient(to right, #7f1d1d, #dc2626, #f87171)", borderRadius: "8px", transition: "width 0.55s ease", boxShadow: "0 0 16px rgba(220,38,38,0.7)" }} />
            </div>
          </div>
        )}

        {/* Current Challenge */}
        {failingRule && (
          <div style={{ marginTop: "32px" }}>
            <SectionDivider label="Current Challenge" color="#dc2626" icon="🎯" />
            <CurrentChallengeCard rule={failingRule} />
          </div>
        )}

        {/* Conquered / Broken rules */}
        {(passedRules.length > 0 || brokenRules.length > 0) && (
          <div style={{ marginTop: "32px" }}>
            <SectionDivider label={`Conquered (${passedRules.length})`} color="#2d6b3a" icon="✅" />
            <ul style={{ display: "flex", flexDirection: "column", gap: "5px", listStyle: "none", margin: 0, padding: 0 }}>
              {brokenRules.map((rule) => <BrokenRuleItem key={rule.id} rule={rule} />)}
              {passedRules.map((rule) => <PassedRuleItem key={rule.id} rule={rule} />)}
            </ul>
          </div>
        )}

        {/* Empty state */}
        {visibleRules.length === 0 && (
          <div style={{ marginTop: "64px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "14px" }}>
            <div className="animate-float" style={{ fontSize: "2.75rem", opacity: 0.28, filter: "grayscale(0.8)" }}>⛩️</div>
            <p style={{ color: "#6b5f52", fontStyle: "italic", fontSize: "0.92rem", margin: 0 }}>Enter a password and strike to begin</p>
            <p style={{ color: "#3d3530", fontSize: "0.74rem", margin: 0 }}>{RULES.length} trials await</p>
          </div>
        )}

      </div>
    </div>
  );
}
