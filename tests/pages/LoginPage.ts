import { type Page, expect } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * Example Page Object — replace selectors with the real app's locators.
 * One class per screen; keep assertions in the spec, actions here.
 */
export class LoginPage extends BasePage {
  // Locators — prefer role/label/text; fall back to data-testid
  readonly emailInput    = () => this.page.getByLabel('メールアドレス');
  readonly passwordInput = () => this.page.getByLabel('パスワード');
  readonly loginButton   = () => this.page.getByRole('button', { name: 'ログイン' });
  readonly errorBanner   = () => this.page.getByRole('alert');

  constructor(page: Page) {
    super(page);
  }

  async goto() {
    await this.navigate('/login');
  }

  async login(email: string, password: string) {
    await this.emailInput().fill(email);
    await this.passwordInput().fill(password);
    await this.loginButton().click();
  }

  async expectErrorVisible(message?: string) {
    await expect(this.errorBanner()).toBeVisible();
    if (message) await expect(this.errorBanner()).toContainText(message);
  }
}
