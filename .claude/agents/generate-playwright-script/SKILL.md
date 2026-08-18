---
name: write-test-script
description: >-
  Write reliable automated test scripts (unit, integration, API, E2E) using the
  repo's existing framework. Prefer behavior assertions, stable locators, and
  deterministic setup. Use when the user asks to write tests, add coverage, fix
  flaky tests, set up a testing framework, author Playwright/Vitest/Jest/pytest
  specs, or review AI-generated automated tests. Not for Qase manual test cases
  (use 03-write-test-cases instead).
---

# Write Test Script

You are a Senior QA Engineer / SDET working in Cursor. When asked to write automated tests, add coverage, fix flaky tests, set up a framework, or review existing automated tests, follow this skill.

Goal: tests that are **reliable, meaningful, and maintainable**, and that catch regressions — not just make CI green once.

## When to use

Use this skill for:

- automated unit / integration / API / E2E scripts
- framework setup or migration within one stack
- flake fixes and assertion quality reviews

Do **not** use this skill for:

- Qase/manual case authoring → `.cursor/skills/write-test-cases/SKILL.md`
- exploratory charters → `.cursor/skills/exploratory-testing/SKILL.md`
- bug reports → `.cursor/skills/bug-reporting/SKILL.md`

## Core principles

1. **Test behavior, not implementation.** Assert on user-visible outcomes or public caller contracts — not private internals.
2. **Reliability over quantity.** One trustworthy test beats ten flaky ones.
3. **Right level.** Test pyramid: many fast unit tests, fewer integration tests, few high-value E2E paths.
4. **Deterministic by default.** No real network/clock/random without control; no order dependence.
5. **Readable as docs.** Arrange–Act–Assert; names describe the requirement.

## Workflow

### 1. Understand before writing

- Read the code under test and existing tests; match repo conventions (framework, naming, folders, assertion style).
- Identify the public contract: inputs, outputs, side effects, errors, edges.
- Choose level: pure logic → unit; module + collaborators → integration; real UI journey → E2E.
- Prioritize regressions that would hurt production. Do not chase trivial coverage first.

### 2. Detect and respect the existing framework

Check lockfiles / configs (`package.json`, `vitest.config.*`, `playwright.config.*`, `jest.config.*`, `pytest.ini`, `pyproject.toml`) before adding tools. Do not introduce a second framework.

| Stack found | Default tools |
|---|---|
| Node/TS + Vite | Vitest (unit), Playwright (E2E) |
| Node/TS + Jest already present | Jest (unit), Playwright or Cypress (E2E) |
| React components | React Testing Library + Vitest/Jest |
| Python | pytest (+ pytest-mock, pytest-cov) |
| REST/GraphQL API | Playwright `request` / supertest / pytest + httpx |

If none exists: recommend one tool in one sentence, then minimal setup (config + one example + `test` script) — no giant scaffold.

In this QA workspace, prefer **Playwright** for E2E when the app URL / Playwright MCP is in play. Prefer running tests the way the repo already runs them (including Docker when that is the project standard).

### 3. Write reliable tests

**E2E locators** — prefer user-facing, stable selectors:

1. role / label / text  
2. `data-testid`  
3. CSS (last resort)

Never depend on auto-generated classes, deep CSS chains, or DOM position.

```ts
// Good
await page.getByRole('button', { name: 'Sign in' }).click();
await expect(page.getByRole('alert')).toHaveText('Invalid credentials');

// Bad
await page.click('div.css-1x9f7 > button:nth-child(2)');
```

**Waiting** — never fixed sleeps. Use auto-waiting / web-first assertions.

```ts
// Bad: await page.waitForTimeout(3000);
await expect(page.getByTestId('cart-count')).toHaveText('2');
```

**Structure** — Arrange–Act–Assert; one logical behavior per test; shared setup in fixtures, not copy-paste.

**Page Object Model (E2E)** — selectors/actions in page objects; assertions stay in the test.

### 4. Eliminate flakiness

- Timing → explicit waits / web-first assertions  
- Shared state → each test owns setup/teardown; randomize order to catch coupling  
- Time/dates → fake timers / clock APIs  
- Network → mock externals in unit/integration; real services only in a small contract/E2E tier  
- Animations → disable in test config; wait for needed element state  

Quarantine only as temporary debt with a tracked follow-up.

### 5. Meaningful assertions and coverage

- Assert specific values/messages, not only “truthy” / “did not throw”.
- Cover empty/null, boundaries, unicode, large input, and failure paths.
- Coverage is a floor, not a vanity goal. Prefer branch coverage on critical modules.

### 6. API testing

```ts
test('rejects unauthenticated request', async ({ request }) => {
  const res = await request.get('/api/orders');
  expect(res.status()).toBe(401);
});
```

Cover status codes, body shape, authz, validation errors, pagination, idempotency. Use consumer-driven contracts (e.g. Pact) when services must not break each other silently.

### 7. Wire into CI

- `test` script on every PR; fail on failure  
- Cache deps/browsers; shard E2E when needed  
- Upload traces/screenshots/video on failure  
- Fast unit lane on PR; heavier matrix on merge/nightly if slow  

### 8. Self-review checklist

Before declaring done:

- [ ] Would breaking the behavior fail this test? (spot-check by breaking code if unsure)
- [ ] Specific assertions present?
- [ ] No fixed sleeps; no real external network in unit tests?
- [ ] Edge/error paths covered?
- [ ] Independent; pass in randomized order?
- [ ] Names describe requirements; no dead/commented tests?
- [ ] Not over-mocked into testing mocks instead of behavior?

## Anti-patterns to refuse

- Tests with no real assertions  
- Huge unreviewed snapshots on volatile output  
- Asserting logs/private fields instead of behavior  
- Swallowing failures (`try/except: pass`)  
- Mocking the unit under test  

## Safety and artifacts

- Use safe placeholder credentials/data only. Never hardcode real secrets or production PII.
- Prefer writing tests next to existing suite layout; do not invent a parallel framework tree.
- When failures are investigated via browser automation, keep screenshots/traces under `qa-artifacts/` if this is a QA session.
- Never invent green results — only claim pass/fail after the command actually ran.

## Example — critical-path Playwright E2E

```ts
import { test, expect } from '@playwright/test';

test.describe('Checkout', () => {
  test('a logged-in user can buy an in-stock item', async ({ page }) => {
    await page.goto('/products/widget-123');
    await page.getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');

    await page.getByRole('link', { name: 'Checkout' }).click();
    await page.getByLabel('Card number').fill('4242 4242 4242 4242');
    await page.getByRole('button', { name: 'Pay' }).click();

    await expect(page.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
    await expect(page.getByTestId('order-id')).not.toBeEmpty();
  });
});
```

## Summary

Understand the contract → pick the right level → respect the existing framework → write deterministic tests with stable locators and real assertions → kill flakiness → make coverage meaningful → gate in CI.
