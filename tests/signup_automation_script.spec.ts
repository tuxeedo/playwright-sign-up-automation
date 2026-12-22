import { test, expect, Page } from '@playwright/test';
import * as fs from 'fs';
import { faker } from '@faker-js/faker';
import { generateTestData } from '../utils/testData';
import { completeOtpStep } from '../utils/otp';
import { pickFromDropdown } from '../utils/dropdown';

const SAMPLE_PNG = 'submission/sample-upload.png';

async function tick(page: Page, name: string) {
  const box = page.getByRole('checkbox', { name, exact: true });
  if (await box.count()) await box.first().check();
  else await page.getByText(name, { exact: true }).first().click();
}

test('Complete 4-step agency signup with zero manual intervention', async ({ page }) => {
  // Playwright's default is 30s, which is shorter than the wait for an OTP email.
  test.setTimeout(300_000);

  fs.mkdirSync('submission', { recursive: true });
  fs.writeFileSync(SAMPLE_PNG, Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'));

  const data = await generateTestData();
  const shot = (n: string) => page.screenshot({ path: `submission/${n}.png`, fullPage: true });
  const next = () => page.getByRole('button', { name: 'Next', exact: true }).click();
  const onStep = (title: string) =>
    expect(page.getByText(title).first()).toBeVisible({ timeout: 20_000 });

  // Print the server's reply to every form submission, to show why a step is refused.
  page.on('response', async (res) => {
    if (res.request().method() !== 'POST') return;
    const body = await res.text().catch(() => '');
    console.log(`SERVER ${res.status()} ${res.url()} ${body.slice(0, 500)}`);
  });

  // Landing page -> entry. isVisible() does not wait, so wait for a target first.
  await page.goto('/');
  const joinNow = page.getByRole('button', { name: 'Join Us Now' })
    .or(page.getByRole('link', { name: 'Join Us Now' }));
  const menu = page.getByRole('button', { name: /menu|navigation/i });
  await expect(joinNow.or(menu).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });

  if (await joinNow.filter({ visible: true }).count()) {
    await joinNow.filter({ visible: true }).first().click();
  } else {
    await menu.first().click();
    await page.getByRole('button', { name: 'Get Started' })
      .or(page.getByRole('link', { name: 'Get Started' }))
      .filter({ visible: true }).first().click();
  }

  // Login page (if shown) -> Sign Up
  const signUp = page.getByRole('link', { name: 'Sign Up' })
    .or(page.getByRole('button', { name: 'Sign Up' }));
  const registerHeading = page.getByText('Register Your Agency').first();
  await expect(signUp.or(registerHeading).filter({ visible: true }).first())
    .toBeVisible({ timeout: 20_000 });
  if (!(await registerHeading.isVisible())) await signUp.first().click();
  await expect(registerHeading).toBeVisible({ timeout: 20_000 });

  // Terms gate. Tick the box, then confirm the next page really opened.
  // The grey Continue button may not be marked disabled, so do not rely on that.
  const agree = page.getByRole('checkbox').first();
  const accountStep = page.getByText('1. Set up your Account').first();
  await expect(async () => {
    if (await accountStep.isVisible()) return;
    if (!(await agree.isChecked())) await agree.click();
    await expect(agree).toBeChecked({ timeout: 2_000 });
    await page.getByRole('button', { name: 'Continue' }).click({ timeout: 3_000 });
    await expect(accountStep).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 45_000 });

  // 1. Account
  await onStep('1. Set up your Account');
  await page.getByPlaceholder('Enter Your First Name').fill(data.firstName);
  await page.getByPlaceholder('Enter Your Last Name').fill(data.lastName);
  await page.getByPlaceholder('Enter Your Email Address').fill(data.email);
  await page.getByPlaceholder('00-00000000').pressSequentially(data.npMobile);
  await page.locator('input[type="password"]').nth(0).fill(data.password);
  await page.locator('input[type="password"]').nth(1).fill(data.password);
  await shot('step1_account');
  await next();

  // Email OTP
  await completeOtpStep(page, data.inbox);

  // 2. Agency details
  await onStep('About your Agency');
  await page.getByPlaceholder('Enter Agency Name').fill(data.company);
  await page.getByPlaceholder('Enter Your Role in Agency').fill('Director');
  await page.getByPlaceholder('Enter Your Agency Email Address').fill(data.email);
  await page.getByPlaceholder('Enter Your Agency Website').fill(faker.internet.domainName());
  await page.getByPlaceholder('Enter Your Agency Address').fill(data.address);
  await pickFromDropdown(page, 'Select Your Region of Operation');
  await shot('step2_agency');
  await next();

  // 3. Experience
  await onStep('Experience and Performance Metrics');
  await pickFromDropdown(page, 'Select Your Experience Level');
  await page.getByPlaceholder(/approximate number/).fill('120');
  await page.getByPlaceholder(/Undergraduate admissions/).fill('Undergraduate admissions to Canada');
  await page.getByPlaceholder('E.g., 90%').fill('90');
  await tick(page, 'Career Counseling');
  await tick(page, 'Admission Applications');
  await shot('step3_experience');
  await next();

  // 4. Verification and preferences
  await onStep('Provide Business Details and Set Preferences');
  await page.getByPlaceholder('Enter your registration number').fill('REG' + faker.string.numeric(9));
  await pickFromDropdown(page, 'Select Your Preferred Countries');
  await page.keyboard.press('Escape');
  await tick(page, 'Universities');
  await page.getByPlaceholder(/ICEF Certified/).fill('ICEF Certified Education Agent');
  const fileInputs = page.locator('input[type="file"]');
  await expect(fileInputs.first()).toBeAttached();
  for (let i = 0; i < await fileInputs.count(); i++) await fileInputs.nth(i).setInputFiles(SAMPLE_PNG);
  await shot('step4_verification');
  const submit = page.getByRole('button', { name: 'Submit', exact: true });
  await submit.click();

  // The form must be gone; an old "added successfully" toast alone is not proof.
  await expect(submit).toBeHidden({ timeout: 30_000 });
  await shot('final_screen');

  const { inbox, ...safeData } = data;
  const json = JSON.stringify(safeData, null, 2);
  fs.writeFileSync('submission/test_data_used.json', json);
  await test.info().attach('test-data', { body: json, contentType: 'application/json' });
  console.log(`SIGNUP COMPLETE -> ${page.url()}`);
});
