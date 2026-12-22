import { Page, Locator } from '@playwright/test';

// The site's dropdowns (Radix popover) open a dialog holding a search box and plain <div> rows.
const POPUP = '[data-radix-popper-content-wrapper], [role="dialog"], [role="listbox"], [role="menu"]';
const ROLE_OPTIONS = '[role="option"], [cmdk-item], [role="menuitem"]';
const LEAF_ROWS = 'div:not(:has(*)), li:not(:has(*)), span:not(:has(*)), p:not(:has(*))';

const visible = (l: Locator) => l.filter({ visible: true });
const count = (l: Locator) => visible(l).count().catch(() => 0);

/**
 * Picks one option from a dropdown showing `placeholder`.
 * Native <select>, or a custom popup whose rows may or may not have ARIA roles.
 * Checks that the placeholder disappeared, and throws with the popup HTML if not.
 */
export async function pickFromDropdown(page: Page, placeholder: string, optionText?: string) {
  const native = page.locator('select:visible').filter({ hasText: placeholder });
  if (await native.count()) {
    await native.first().selectOption(optionText ? { label: optionText } : { index: 1 });
    return;
  }

  const label = page.getByText(placeholder, { exact: true }).first();
  const wanted = optionText ?? 'Nepal';
  const popup = () => visible(page.locator(POPUP)).last();
  const search = () => popup().locator('input').first();

  const rows = async () => {
    const byRole = popup().locator(ROLE_OPTIONS);
    if (await count(byRole)) return visible(byRole);
    return visible(popup().locator(LEAF_ROWS)).filter({ hasText: /\S/ }).filter({ hasNotText: placeholder });
  };

  const trigger = async () => {
    for (const t of [
      page.getByRole('combobox').filter({ hasText: placeholder }).first(),
      page.getByRole('button').filter({ hasText: placeholder }).first(),
      label,
    ]) {
      if (await count(t)) return t;
    }
    return label;
  };
  const open = async () => {
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(300);
    const t = await trigger();
    await t.scrollIntoViewIfNeeded().catch(() => {});
    await t.click({ timeout: 5_000 });
    for (let i = 0; i < 20 && !(await count(popup())); i++) await page.waitForTimeout(250);
  };
  const close = async () => {
    for (let i = 0; i < 3 && (await count(popup())); i++) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
  };
  const clickRow = async (preferred?: string) => {
    const all = await rows();
    const match = preferred ? all.filter({ hasText: preferred }) : all;
    const target = (await match.count()) ? match.first() : all.first();
    await target.click({ timeout: 5_000 });
  };

  const methods: [string, () => Promise<void>][] = [
    ['click row', () => clickRow(wanted)],
    ['search then click row', async () => {
      if (await count(search())) { await search().fill(wanted); await page.waitForTimeout(500); }
      await clickRow();
    }],
    ['arrow keys + Enter', async () => {
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
    }],
  ];

  for (const [name, run] of methods) {
    try {
      await open();
      await run();
      await page.waitForTimeout(400);
      await close();
      if (!(await count(label))) { console.log(`Dropdown "${placeholder}": selected via ${name}`); return; }
    } catch (e) {
      console.warn(`Dropdown "${placeholder}": ${name} failed: ${(e as Error).message.split('\n')[0]}`);
    }
  }

  await open().catch(() => {});
  const html = await page.locator(POPUP).last().evaluate(e => e.outerHTML.replace(/<svg[\s\S]*?<\/svg>|<style[\s\S]*?<\/style>/g, '').slice(0, 3000)).catch(() => 'popup not found');
  throw new Error(`Could not select "${placeholder}". Send this HTML to the developer of the script:\n${html}`);
}
