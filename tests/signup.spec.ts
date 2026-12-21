import { test, expect, Page } from '@playwright/test';
import * as fs from 'fs';
import { faker } from '@faker-js/faker';
import { generateTestData } from '../utils/testData';
import { completeOtpStep } from '../utils/otp';
import { pickFromDropdown } from '../utils/dropdown';

const SAMPLE_PNG = 'submission/sample-upload.png';

async function tick(page: Page, name: string) {
  const byRole = page.getByRole('checkbox', { name });
  if (await byRole.first().isVisible().catch(() => false)) await byRole.first().click();
  else await page.getByText(name, { exact: true }).first().click();
}

test('Complete 4-step agency signup with zero manual intervention', async ({ page }) => {
  fs.mkdirSync('submission', { recursive: true });
  fs.writeFileSync(SAMPLE_PNG, Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'));

  const data = await generateTestData();
  const shot = (n: string) => page.screenshot({ path: `submission/${n}.png`, fullPage: true });

  let sniffedOtp: string | undefined;
  page.on('response', async (res) => {
    if (!/otp|verify|register|signup|send/i.test(res.url())) return;
    if (!res.headers()['content-type']?.includes('json')) return;
    try {
      const m = JSON.stringify(await res.json())
        .match(/"(?:otp|code|verificationCode|verifyCode)"\s*:\s*"?(\d{6})"?/i);
      if (m) { sniffedOtp = m[1]; console.log('🕵️ OTP sniffed from API:', m[1]); }
    } catch { /* ignore */ }
  });

  // STEP 1: Landing -> entry
  await page.goto('/');
  const joinNow = page.getByRole('button', { name: 'Join Us Now' })
    .or(page.getByRole('link', { name: 'Join Us Now' })).first();
  if (await joinNow.isVisible().catch(() => false)) await joinNow.click();
  else {
    await page.getByRole('button', { name: /menu|navigation/i }).click();
    await page.getByRole('button', { name: 'Get Started' })
      .or(page.getByRole('link', { name: 'Get Started' })).first().click();
  }
  await page.waitForTimeout(1500);

  // STEP 2: Login -> Sign Up
  const signUp = page.getByRole('link', { name: 'Sign Up' })
    .or(page.getByRole('button', { name: 'Sign Up' })).first();
  if (await signUp.isVisible().catch(() => false)) { await signUp.click(); await page.waitForTimeout(1000); }

  // STEP 3: Terms gate
  await expect(page.getByText('Register Your Agency').first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole('checkbox').first().click();
  const continueBtn = page.getByRole('button', { name: 'Continue' });
  await expect(continueBtn).toBeEnabled();
  await continueBtn.click();

  // STEP 4: 1. Set up your Account
  await expect(page.getByText('1. Set up your Account').first()).toBeVisible({ timeout: 15_000 });
  await page.getByPlaceholder('Enter Your First Name').fill(data.firstName);
  await page.getByPlaceholder('Enter Your Last Name').fill(data.lastName);
  await page.getByPlaceholder('Enter Your Email Address').fill(data.email);
  
  // FIXED PHONE INPUT: Handles type=tel, inputmode, or generic text mask
  let phone = page.locator(
    'input[type="tel"], input[inputmode="tel"], input[inputmode="numeric"], ' +
    'input[name*="phone" i], input[id*="phone" i], input[placeholder*="0000"]'
  ).first();
  if (!(await phone.count())) phone = page.locator('input:visible').nth(3); // 4th visible input = phone
  await phone.click();
  await phone.pressSequentially(data.npMobile);
  
  await page.locator('input[type="password"]').nth(0).fill(data.password);
  await page.locator('input[type="password"]').nth(1).fill(data.password);
  await shot('step4_account');
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  // FIXED STEP 5: OTP (waits for API sniff if inbox failed)
  if (!data.inbox && !sniffedOtp) {
    console.log('⏳ Waiting up to 15s to see if OTP leaks in API response...');
    for (let i = 0; i < 15 && !sniffedOtp; i++) await page.waitForTimeout(1000);
  }
  if (!data.inbox && !sniffedOtp) {
    throw new Error('No inbox available and no OTP sniffed from API response — cannot verify email automatically.');
  }
  await completeOtpStep(page, data.inbox, sniffedOtp);

  // STEP 6: 2. Agency Details
  await expect(page.getByText('2. Agency Details').first()).toBeVisible({ timeout: 15_000 });
  await page.getByPlaceholder('Enter Agency Name').fill(data.company);
  await page.getByPlaceholder('Enter Your Role in Agency').fill('Director');
  await page.getByPlaceholder('Enter Your Agency Email Address').fill(data.email);
  await page.getByPlaceholder('Enter Your Agency Website').fill(faker.internet.domainName());
  await page.getByPlaceholder('Enter Your Agency Address').fill(data.address);
  await pickFromDropdown(page, 'Select Your Region of Operation');
  await shot('step6_agency');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText('Agency Details Added Successfully')).toBeVisible({ timeout: 10_000 });

  // STEP 7: 3. Professional Experience
  await expect(page.getByText('3. Professional Experience').first()).toBeVisible({ timeout: 15_000 });
  await pickFromDropdown(page, 'Select Your Experience Level');
  await page.getByPlaceholder(/approximate number/).fill('120');
  await page.getByPlaceholder(/Undergraduate admissions/).fill('Undergraduate admissions to Canada');
  await page.getByPlaceholder('E.g., 90%').fill('90');
  await tick(page, 'Career Counseling');
  await tick(page, 'Admission Applications');
  await shot('step7_experience');
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  // STEP 8: 4. Verification and Preferences
  await expect(page.getByText('4. Verification and Preferences').first()).toBeVisible({ timeout: 15_000 });
  await page.getByPlaceholder('Enter your registration number').fill('REG' + faker.string.numeric(9));
  await pickFromDropdown(page, 'Select Your Preferred Countries');
  await page.keyboard.press('Escape');
  await tick(page, 'Universities');
  await page.getByPlaceholder(/ICEF Certified/).fill('ICEF Certified Education Agent');
  const fileInputs = page.locator('input[type="file"]');
  for (let i = 0; i < await fileInputs.count(); i++) await fileInputs.nth(i).setInputFiles(SAMPLE_PNG);
  await shot('step8_verification');
  await page.getByRole('button', { name: 'Submit', exact: true }).click();

  // FINAL: success confirmation
  await expect(page.getByText(/successfully|submitted|completed|congratulations|thank you/i).first())
    .toBeVisible({ timeout: 20_000 });
  await shot('final_screen');

  const { inbox, ...safeData } = data;
  fs.writeFileSync('submission/test_data_used.json', JSON.stringify(safeData, null, 2));
  await test.info().attach('test-data', { body: JSON.stringify(safeData, null, 2), contentType: 'application/json' });
  console.log(`✅ SIGNUP COMPLETE → ${page.url()}`);
});