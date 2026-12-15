import { expect, test } from "@playwright/test";

const PUBLIC_ROUTES = [
  { path: "/", heading: /Clearer hearing starts with a conversation/i },
  { path: "/hearing-aids", heading: /Start with your hearing/i },
  { path: "/products", heading: /hearing-aid product catalogue/i },
  { path: "/brands", heading: /Major brands/i },
  { path: "/blog", heading: /Hearing aid guides/i },
  { path: "/hearing-aid-prices", heading: /[Pp]rice/ },
  { path: "/privacy-policy", heading: /Privacy Notice/i },
  { path: "/book-callback", heading: /Request a callback/i },
] as const;

test.describe("public website smoke", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`renders ${route.path}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));

      const response = await page.goto(route.path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: route.heading }).first()).toBeVisible();
      expect(errors).toEqual([]);
    });
  }

  test("has no horizontal overflow on a mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(homeOverflow).toBeLessThanOrEqual(1);

    await page.goto("/book-callback");
    const callbackOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(callbackOverflow).toBeLessThanOrEqual(1);
    await expect(page.getByRole("button", { name: /request callback/i })).toBeVisible();
  });
});
