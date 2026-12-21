import { Page } from '@playwright/test';

export async function pickFromDropdown(page: Page, placeholder: string, optionText?: string) {
  const native = page.locator('select').filter({ hasText: placeholder });
  if (await native.count()) {
    const sel = native.first();
    if (optionText) { await sel.selectOption({ label: optionText }); return; }
    const opts: { v: string; t: string }[] = await sel.locator('option').evaluateAll(
      os => os.map(o => ({ v: (o as HTMLOptionElement).value, t: o.textContent ?? '' })));
    const valid = opts.find(o => o.v && !/select|choose|placeholder/i.test(o.t));
    await sel.selectOption(valid ? valid.v : { index: 1 });
    return;
  }
  await page.getByText(placeholder).first().click();
  const option = optionText
    ? page.getByRole('option', { name: optionText })
    : page.getByRole('option').first();
  await option.click();
}
