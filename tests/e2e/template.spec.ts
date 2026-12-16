/**
 * E2E Test Template
 *
 * How to use:
 *   1. Copy this file and rename it: <feature>.spec.ts
 *   2. Replace LoginPage with the Page Object(s) for your feature.
 *   3. Set BASE_URL before running:
 *        BASE_URL=https://staging.example.com npx playwright test
 *   4. View the HTML report:
 *        npx playwright show-report qa-artifacts/playwright-report
 */

import { test, expect, type Page } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';

// ---------------------------------------------------------------------------
// Shared setup — runs before every test in this file
// ---------------------------------------------------------------------------
let page: Page;

test.beforeEach(async ({ page: p }) => {
  page = p;
});

// ---------------------------------------------------------------------------
// Happy path
// ---------------------------------------------------------------------------
test.describe('Login — happy path', () => {
  test('valid credentials navigate to Calendar screen', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();

    await loginPage.login('valid-user@test.com', 'ValidPass@123');

    // Replace with the actual post-login element/URL
    await expect(page).toHaveURL(/calendar/);
    await expect(page.getByRole('heading', { name: 'カレンダー' })).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// Negative / validation paths
// ---------------------------------------------------------------------------
test.describe('Login — negative paths', () => {
  test('wrong password shows error banner', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();

    await loginPage.login('valid-user@test.com', 'WrongPass@999');

    await loginPage.expectErrorVisible('メールアドレスまたはパスワードが正しくありません');
  });

  test('empty email shows validation error', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();

    await loginPage.login('', 'ValidPass@123');

    await loginPage.expectErrorVisible();
  });

  test('unregistered email shows error', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();

    await loginPage.login('not-registered@test.com', 'ValidPass@123');

    await loginPage.expectErrorVisible();
  });
});

// ---------------------------------------------------------------------------
// Edge / boundary cases
// ---------------------------------------------------------------------------
test.describe('Login — edge cases', () => {
  test('password at minimum length boundary (12 chars) is accepted', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();

    // 12-char password meeting policy: upper + lower + digit
    await loginPage.login('valid-user@test.com', 'Abcdefghij1!');

    await expect(page).toHaveURL(/calendar/);
  });

  test('password one char below minimum (11 chars) is rejected', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();

    await loginPage.login('valid-user@test.com', 'Abcdefghi1!');

    await loginPage.expectErrorVisible();
  });
});
