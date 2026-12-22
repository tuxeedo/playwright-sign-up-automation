import { Page, expect } from '@playwright/test';
import { Inbox, waitForOtp } from './tempInbox';

export async function completeOtpStep(page: Page, inbox: Inbox) {
  await expect(page.getByText(/Email Verification/i).first()).toBeVisible({ timeout: 30_000 });

  // Works with six separate boxes, or one input drawn to look like six.
  const inputs = page.locator('input:visible');
  await expect(async () => {
    expect([1, 6]).toContain(await inputs.count());
  }).toPass({ timeout: 10_000 });

  let code: string;
  try {
    code = await waitForOtp(inbox, 75_000);
  } catch {
    console.warn('No code yet, clicking Resend');
    await page.getByText(/Resend/i).last().click({ timeout: 70_000 });
    code = await waitForOtp(inbox, 75_000);
  }

  if (await inputs.count() === 1) {
    await inputs.fill(code);
  } else {
    await inputs.first().click();
    await page.keyboard.type(code, { delay: 60 });
    const typed = await inputs.evaluateAll(els => els.map(e => (e as HTMLInputElement).value).join(''));
    if (typed !== code) {
      for (let i = 0; i < code.length; i++) await inputs.nth(i).fill(code[i]);
    }
  }

  await page.getByRole('button', { name: /Verify/i }).click();
}
