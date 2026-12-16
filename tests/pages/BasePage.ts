import { type Page, type Locator, expect } from '@playwright/test';

/**
 * Base class for all Page Objects.
 * Each screen gets its own subclass that declares locators and actions.
 */
export class BasePage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async navigate(path: string) {
    await this.page.goto(path);
  }

  async waitForPageLoad() {
    await this.page.waitForLoadState('networkidle');
  }

  async getToastMessage(): Promise<string> {
    const toast = this.page.getByRole('alert').first();
    await expect(toast).toBeVisible();
    return toast.textContent() ?? '';
  }

  async takeScreenshot(name: string) {
    await this.page.screenshot({
      path: `qa-artifacts/screenshots/${name}-${Date.now()}.png`,
      fullPage: true,
    });
  }
}
