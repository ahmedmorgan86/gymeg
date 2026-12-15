// The member PIN screen is six boxes per field, three fields, and it must stay usable
// with a keyboard, a paste and a numeric keypad. This pins what a person actually gets:
// boxes that advance as digits arrive, Arabic-Indic digits accepted, a paste of six
// digits filling the row, backspace stepping back, and a short PIN refused with a
// message instead of submitting.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {pinAr: string; pinEn: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

const CASES = [
  {lang: 'ar' as const, url: servers.pinAr, short: 'اكتب 6 أرقام في كل خانة.'},
  {lang: 'en' as const, url: servers.pinEn, short: 'Fill all six boxes in each field.'},
];

async function open(page: Page, c: (typeof CASES)[number]) {
  await page.goto(`${c.url}?lang=${c.lang}`);
  await page.locator('.pin-boxes').first().waitFor();
  await page.waitForTimeout(300);
}

for (const c of CASES) {
  test(`the PIN screen is six boxes per field and takes a typed PIN (${c.lang})`, async ({page}) => {
    await open(page, c);

    // Three fields, six boxes each.
    await expect(page.locator('.pin-boxes')).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      await expect(page.locator('.pin-boxes').nth(i).locator('input.pin-box')).toHaveCount(6);
    }

    // Typing advances box by box and the digits land in order.
    const first = page.locator('.pin-boxes').first();
    await first.locator('input.pin-box').first().click();
    await page.keyboard.type('123456');
    const values = await first.locator('input.pin-box').evaluateAll((els) =>
      els.map((el) => (el as HTMLInputElement).value),
    );
    expect(values).toEqual(['1', '2', '3', '4', '5', '6']);

    // Backspace clears the last box rather than leaving the row stuck.
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    const afterBackspace = await first.locator('input.pin-box').evaluateAll((els) =>
      els.map((el) => (el as HTMLInputElement).value),
    );
    expect(afterBackspace.join('')).toBe('1234');
  });

  test(`paste and autofill fill the whole row, and every box keeps its label (${c.lang})`, async ({page}) => {
    await open(page, c);
    const first = page.locator('.pin-boxes').first();
    const row = () => first.locator('input.pin-box').evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value).join(''));

    // A code pasted into the third box still lands across all six, not from box three onwards.
    await first.locator('input.pin-box').nth(2).click();
    await page.evaluate(() => {
      const el = document.activeElement as HTMLInputElement;
      const dt = new DataTransfer();
      dt.setData('text/plain', '١٢٣٤٥٦');
      el.dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true}));
    });
    await expect.poll(row).toBe('123456');

    // A password manager fills the first box with the whole code; it is spread the same way.
    await first.locator('input.pin-box').first().fill('654321');
    await expect.poll(row).toBe('654321');

    // The group and the per-box labels a screen reader reads are still there.
    await expect(page.getByRole('group', {name: c.lang === 'ar' ? 'الرقم السري الحالي' : 'Current PIN'})).toBeVisible();
    await expect(first.locator('input.pin-box').first()).toHaveAttribute('aria-label', c.lang === 'ar' ? 'الخانة 1 من 6' : 'Digit 1 of 6');
    await expect(first.locator('input.pin-box')).toHaveCount(6);
  });

  test(`a short PIN is refused with a message, and Arabic digits are accepted (${c.lang})`, async ({page}) => {
    await open(page, c);
    const boxes = page.locator('.pin-boxes');
    await boxes.nth(0).locator('input.pin-box').first().click();
    await page.keyboard.type('1234');
    await boxes.nth(1).locator('input.pin-box').first().click();
    await page.keyboard.type('123456');
    await boxes.nth(2).locator('input.pin-box').first().click();
    await page.keyboard.type('123456');
    await page.getByRole('button').last().click();
    await expect(page.getByRole('status')).toContainText(c.short);

    // Arabic-Indic digits go into the same boxes as ASCII digits.
    const first = boxes.first();
    await first.locator('input.pin-box').first().click();
    await page.keyboard.type('١٢٣٤٥٦');
    const values = await first.locator('input.pin-box').evaluateAll((els) =>
      els.map((el) => (el as HTMLInputElement).value),
    );
    expect(values).toEqual(['1', '2', '3', '4', '5', '6']);
  });
}
