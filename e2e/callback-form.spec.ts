import { expect, test } from "@playwright/test";

test.describe("callback form", () => {
  test("shows validation errors for an empty form", async ({ page }) => {
    await page.goto("/book-callback");

    await page.getByRole("button", { name: /request callback/i }).click();

    await expect(page.getByText("Please enter your name")).toBeVisible();
    await expect(page.getByText("Please enter your mobile number")).toBeVisible();
    await expect(page.getByText("Please accept the consent notice")).toBeVisible();
  });

  test("shows the consent notice and privacy link", async ({ page }) => {
    await page.goto("/book-callback");
    await expect(page.getByText(/I agree to be contacted by HearLead AI/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Privacy Notice" }).first()).toHaveAttribute("href", "/privacy-policy");
  });

  test("rejects an invalid mobile number before submission", async ({ page }) => {
    await page.route("**/api/leads", async (route) => {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ ok: false, message: "must not be called" }),
      });
    });

    await page.goto("/book-callback");
    await page.getByLabel("Your name").fill("Asha Rao");
    await page.getByLabel("Mobile number").fill("12345");
    await page.getByRole("checkbox").focus();
    await page.keyboard.press("Space");
    await expect(page.getByRole("checkbox")).toBeChecked();
    await page.getByRole("button", { name: /request callback/i }).click();

    await expect(page.getByText("Enter a valid 10-digit Indian mobile number")).toBeVisible();
    await expect(page).toHaveURL(/\/book-callback$/);
  });

  test("shows a safe error when the enquiry service is unavailable", async ({ page }) => {
    await page.route("**/api/leads", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          ok: false,
          message: "We could not submit your request right now. Please try again in a few minutes.",
        }),
      });
    });

    await page.goto("/book-callback");
    await page.getByLabel("Your name").fill("Asha Rao");
    await page.getByLabel("Mobile number").fill("+91 98765 43210");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: /request callback/i }).click();

    await expect(page.getByText(/could not submit your request right now/i)).toBeVisible();
  });

  test("redirects unauthenticated admin access to sign-in", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
  });

  test("submits a valid request and redirects to thank-you", async ({ page }) => {
    let payload: Record<string, unknown> | undefined;

    await page.route("**/api/leads", async (route) => {
      payload = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          message: "Thank you. Our team will contact you shortly.",
        }),
      });
    });

    await page.goto("/book-callback");
    await page.getByLabel("Your name").fill("Asha Rao");
    await page.getByLabel("Mobile number").fill("+91 98765 43210");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: /request callback/i }).click();

    await expect(page).toHaveURL(/\/thank-you$/);

    expect(payload).toBeDefined();
    expect(payload?.name).toBe("Asha Rao");
    expect(payload?.mobile).toBe("9876543210");
    expect(payload?.consent).toBe(true);
    expect(payload?.honeypot).toBe("");
    expect(String(payload?.submissionId)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });
});
