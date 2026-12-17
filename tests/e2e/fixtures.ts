import { test as base, expect } from '@playwright/test';

/**
 * Every test automatically fails if the page logs an uncaught error or a
 * console.error. This is the "zero errors" gate for the canvas tests.
 */
export const test = base.extend<{ errorLog: string[] }>({
  errorLog: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => {
        errors.push(`pageerror: ${error.message}`);
      });
      page.on('console', (message) => {
        if (message.type() === 'error') {
          errors.push(`console.error: ${message.text()}`);
        }
      });
      await use(errors);
      expect(errors, `Browser errors were logged:\n${errors.join('\n')}`).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
