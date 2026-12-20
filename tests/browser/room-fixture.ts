import { expect, test as base, type BrowserContext, type Page } from "@playwright/test";

export const test = base.extend<{ roomPage: (mobile?: boolean) => Promise<Page> }>({
  roomPage: async ({ browser, browserName, baseURL }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async mobile => {
      const context = await browser.newContext({
        baseURL,
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        ...(mobile && browserName !== "firefox" ? { isMobile: true, hasTouch: true } : {}),
      });
      contexts.push(context);
      return await context.newPage();
    });
    await Promise.all(contexts.map(context => context.close()));
  },
});

export async function createRoom(page: Page, { group = false, name = "Rook", spectators = false, hidePositions = false } = {}) {
  await page.goto("/");
  await page.getByRole("textbox", { name: /Name/ }).fill(name);
  await page.getByRole("button", { name: "Create room", exact: true }).click();
  await page.getByRole("radio", { name: group ? /Group/ : /1v1/ }).check();
  if (spectators) await page.getByRole("checkbox", { name: "Allow spectators during a match" }).check();
  if (hidePositions) await page.getByRole("checkbox", { name: "Hide opponent positions until the volley" }).check();
  await page.getByRole("button", { name: "Create room", exact: true }).click();
  const code = page.locator(".invite-code output");
  await expect(code).toHaveText(/^[A-Z2-9]{8}$/);
  return (await code.textContent())!;
}

export async function joinRoom(page: Page, code: string, name: string, invite = true) {
  await page.goto(invite ? `/?room=${code}` : "/");
  const join = page.getByRole("button", { name: "Join room", exact: true });
  if (!invite) {
    await join.click();
    await page.getByRole("textbox", { name: /Room code or invite link/ }).fill(code);
  }
  await expect(page.getByRole("textbox", { name: /Room code or invite link/ })).toHaveValue(code);
  await page.getByRole("textbox", { name: /Name/ }).fill(name);
  await join.click();
}

export async function startDuel(host: Page, guest: Page) {
  const code = await createRoom(host);
  await joinRoom(guest, code, "Mica");
  const ready = guest.getByRole("button", { name: "Ready", exact: true });
  await expect(ready).toBeEnabled();
  await ready.click();
  await host.getByRole("button", { name: "Start match" }).click();
  await Promise.all([host, guest].map(page => expect(page.getByRole("heading", { name: "Round 1" })).toBeVisible()));
}
