import { Page, expect } from '@playwright/test';
import { Inbox, waitForOtp } from './tempInbox';

export async function completeOtpStep(page: Page, inbox: Inbox | undefined, preferredCode?: string) {
  await expect(page.getByText('Email Verification code').first())
    .toBeVisible({ timeout: 20_000 });

  const boxes = page.locator('input:visible'); // exactly 6 segmented boxes on this screen
  await expect(boxes).toHaveCount(6);

  let code = preferredCode ?? (inbox ? await waitForOtp(inbox, 50_000).catch(() => null) : null);

  if (!code) {
    if (!inbox) throw new Error('No OTP sniffed from API and no inbox available.');
    const resend = page.getByRole('button', { name: /Resend Code/ })
      .or(page.getByRole('link', { name: /Resend Code/ })).first();
    await expect(resend).toBeEnabled({ timeout: 70_000 });
    await resend.click();
    code = await waitForOtp(inbox, 60_000);
  }

  await boxes.first().click();
  await page.keyboard.type(code, { delay: 60 }); // boxes auto-advance focus

  // Safety net: fill box-by-box if focus didn't advance
  const joined = await boxes.evaluateAll(els => els.map(e => (e as HTMLInputElement).value).join(''));
  if (joined !== code) for (let i = 0; i < code.length; i++) await boxes.nth(i).fill(code[i]);

  await page.getByRole('button', { name: 'Verify Code' }).click();
  console.log('✅ OTP verified');
}