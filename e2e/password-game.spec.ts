import { test, expect } from "@playwright/test";

// The failing rule is rendered in a div with class "animate-pulse-red" (Current Challenge).
// Passed rules are rendered in <ul><li> elements (Conquered section).
const FAILING_RULE = '[class*="animate-pulse-red"]';

test.describe("PasswordGame", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  // ─── Criterion 1: page loads ──────────────────────────────────────────────────
  test("page loads with input and Submit button visible", async ({ page }) => {
    await expect(page.getByPlaceholder("Type your password…")).toBeVisible();
    // The submit button is labelled "Strike" in this component
    await expect(
      page.getByRole("button", { name: /Strike/i })
    ).toBeVisible();
  });

  // ─── Criterion 2: no rules before first submit, placeholder visible ───────────
  test("before any submit: no rules shown, placeholder text visible", async ({
    page,
  }) => {
    await expect(page.getByPlaceholder("Type your password…")).toBeVisible();
    // No passed-rules list
    await expect(page.locator("ul li")).toHaveCount(0);
    // No current-challenge (failing rule) shown
    await expect(page.locator(FAILING_RULE)).toHaveCount(0);
  });

  // ─── Criterion 3: submit failing rule 1 → failing rule shown at TOP in red ────
  test("submit with password failing rule 1 shows rule 1 as red at top", async ({
    page,
  }) => {
    const input = page.getByPlaceholder("Type your password…");
    const submit = page.getByRole("button", { name: /Strike/i });

    // "ab" is only 2 chars — fails rule 1 (needs >= 4)
    await input.fill("ab");
    await submit.click();

    // Current-challenge div (red) must be visible and contain rule 1 text
    const challenge = page.locator(FAILING_RULE);
    await expect(challenge).toBeVisible();
    await expect(challenge).toContainText(
      "Password must be at least 4 characters long"
    );

    // No passed (green) rules yet
    await expect(page.locator("ul li")).toHaveCount(0);
  });

  // ─── Criterion 4: pass rule 1, fail rule 2 → rule 1 green, rule 2 red at top ──
  test("pass rule 1 then fail rule 2 → rule 1 green below, rule 2 red at top", async ({
    page,
  }) => {
    const input = page.getByPlaceholder("Type your password…");
    const submit = page.getByRole("button", { name: /Strike/i });

    // First submit: reveal rule 1 as red
    await input.fill("ab"); // 2 chars → fails rule 1
    await submit.click();

    // Second submit: "1234" — 4 chars (passes rule 1), no lowercase (fails rule 2)
    await input.fill("1234");
    await submit.click();

    // Rule 1 should now be in the green conquered list
    const passedRules = page.locator("ul li");
    await expect(passedRules).toHaveCount(1);
    await expect(passedRules.nth(0)).toContainText(
      "Password must be at least 4 characters long"
    );

    // Rule 2 should be the current challenge (red, at the top of rules display)
    const challenge = page.locator(FAILING_RULE);
    await expect(challenge).toBeVisible();
    await expect(challenge).toContainText(
      "Password must contain at least one lowercase letter"
    );

    // Current Challenge section renders ABOVE the Conquered section in DOM order
    const challengeBox = page.locator('[class*="animate-pulse-red"]');
    const conqueredList = page.locator("ul");
    const challengeY = await challengeBox.evaluate((el) =>
      el.getBoundingClientRect().top
    );
    const conqueredY = await conqueredList.evaluate((el) =>
      el.getBoundingClientRect().top
    );
    expect(challengeY).toBeLessThan(conqueredY);
  });

  // ─── Criterion 5: rules never appear twice ────────────────────────────────────
  test("rules never appear twice in the list", async ({ page }) => {
    const input = page.getByPlaceholder("Type your password…");
    const submit = page.getByRole("button", { name: /Strike/i });

    // Three successive submits, cycling through different passwords
    const passwords = ["ab", "1234", "1234a"];
    for (const pw of passwords) {
      await input.fill(pw);
      await submit.click();

      // Check passed rules for uniqueness
      const items = page.locator("ul li");
      const count = await items.count();
      const texts: string[] = [];
      for (let i = 0; i < count; i++) {
        texts.push(await items.nth(i).innerText());
      }
      expect(new Set(texts).size).toBe(texts.length);

      // At most one failing rule shown at a time
      await expect(page.locator(FAILING_RULE)).toHaveCount(
        (await page.locator(FAILING_RULE).count()) <= 1 ? await page.locator(FAILING_RULE).count() : 0
      );
    }
  });

  // ─── Criterion 6: validation does NOT trigger on keystroke ───────────────────
  test("validation does not trigger on keystroke, only on Submit click", async ({
    page,
  }) => {
    const input = page.getByPlaceholder("Type your password…");

    // Type without submitting — no rules should appear
    await input.fill("12345");
    await expect(page.locator("ul li")).toHaveCount(0);
    await expect(page.locator(FAILING_RULE)).toHaveCount(0);

    await input.fill("abcde");
    await expect(page.locator("ul li")).toHaveCount(0);
    await expect(page.locator(FAILING_RULE)).toHaveCount(0);

    // Still no list or challenge section
    await expect(page.locator("ul")).toHaveCount(0);
  });

  // ─── Criterion 7: already-green rules stay green after next submit ────────────
  test("already-passed rules stay green after subsequent submit", async ({
    page,
  }) => {
    const input = page.getByPlaceholder("Type your password…");
    const submit = page.getByRole("button", { name: /Strike/i });

    // Reveal rule 1 as failing
    await input.fill("ab");
    await submit.click();
    await expect(page.locator(FAILING_RULE)).toBeVisible();
    await expect(page.locator("ul li")).toHaveCount(0);

    // Pass rule 1 → rule 1 turns green, rule 2 appears red
    await input.fill("1234");
    await submit.click();
    const passedRules = page.locator("ul li");
    await expect(passedRules).toHaveCount(1);
    await expect(passedRules.first()).toContainText(
      "Password must be at least 4 characters long"
    );

    // Submit again — rule 1 must stay green
    await input.fill("1234");
    await submit.click();
    await expect(passedRules.first()).toContainText(
      "Password must be at least 4 characters long"
    );
  });

  // ─── Criterion 8: success screen appears when all rules pass ─────────────────
  //
  // Today: Friday March 20, 2026
  //
  // "MarFri2!" satisfies all 18 rules:
  //  R1  length >= 4          → 8 ✓
  //  R2  lowercase            → a,r,r,i ✓
  //  R3  uppercase            → M,F ✓
  //  R4  digit                → 2 ✓
  //  R5  vowel                → a,i ✓
  //  R6  consonant            → r,r,F,... ✓
  //  R7  special (!@#$%^&*)   → ! ✓
  //  R8  first char uppercase → M ✓
  //  R9  last char ! or digit → ! ✓
  //  R10 no consecutive same  → all adjacent chars differ ✓
  //  R11 Roman numeral        → M ✓
  //  R12 prime substring      → "2" ✓
  //  R13 month abbr (Mar)     → "Mar" ✓
  //  R14 day abbr (Fri)       → "Fri" ✓
  //  R15 exactly 2 uppercase  → M, F ✓
  //  R16 'r' at least twice   → positions 2,4 ✓
  //  R17 digit sum == 2       → 2 ✓
  //  R18 exactly 8 chars      → 8 ✓
  test("success screen appears when all 18 rules pass", async ({ page }) => {
    const input = page.getByPlaceholder("Type your password…");
    const submit = page.getByRole("button", { name: /Strike/i });

    const perfectPassword = "MarFri2!";
    await input.fill(perfectPassword);
    await submit.click();

    // Success screen should show "Password Mastered" heading
    await expect(page.getByText("Password Mastered")).toBeVisible({
      timeout: 5000,
    });
    // "Begin Again" reset button should be present
    await expect(
      page.getByRole("button", { name: /Begin Again/i })
    ).toBeVisible();
    // The winning password should be displayed on screen
    await expect(page.getByText(perfectPassword)).toBeVisible();
  });
});
