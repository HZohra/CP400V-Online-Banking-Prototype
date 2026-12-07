import { test, expect } from "@playwright/test";
test("demo banking lifecycle on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/transfer");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const login = async (email: string, password: string) => {
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await button("Sign in").click();
  };
  await login("alex@example.test", "wrong");
  await expect(page.getByRole("alert")).toContainText("incorrect");
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByLabel("First name").fill("Taylor");
  await page.getByLabel("Last name").fill("Park");
  await page.getByLabel("Email address").fill("taylor@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Temporary123");
  await page.getByLabel("Confirm password").fill("Temporary123");
  await button("Create account").click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Taylor." }),
  ).toBeVisible();
  await expect(page.locator(".big")).toContainText("$0.00");
  async function nav(name: string) {
    await button("Toggle navigation").click();
    await page
      .getByRole("navigation")
      .getByRole("link", { name, exact: true })
      .click();
  }
  await nav("Deposit");
  const amount = page.getByLabel("Amount (CAD)");
  await amount.fill("0");
  await button("Review transaction").click();
  await expect(page.getByRole("alert")).toContainText("positive");
  async function pay(value: string) {
    await amount.fill(value);
    await button("Review transaction").click();
    await button("Confirm transaction").evaluate((el: HTMLButtonElement) => {
      el.click();
      el.click();
    });
    await expect(page.getByRole("status")).toHaveText("Transaction confirmed");
  }
  await pay("100.50");
  await nav("Withdraw");
  await amount.fill("101");
  await button("Review transaction").click();
  await expect(page.getByRole("alert")).toContainText("Insufficient");
  await pay("20");
  await nav("Transfer");
  await page.getByLabel("Recipient email").fill("jamie@example.test");
  await pay("5");
  await nav("Transactions");
  await expect(page.locator(".rows li")).toHaveCount(3);
  await nav("Overview");
  await expect(page.locator(".big")).toContainText("$75.50");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await nav("Account");
  await button("Log out").click();
  await login("jamie@example.test", "FormaDemo!24");
  await expect(page.locator(".big")).toContainText("$5.00");
  await nav("Account");
  await button("Log out").click();
  await login("taylor@example.test", "Temporary123");
  await expect(page.locator(".big")).toContainText("$75.50");
});
test("real adapter handles an unavailable backend and expired session", async ({
  page,
}) => {
  await page.route("**/api/auth/me", (r) => r.abort());
  await page.goto("http://127.0.0.1:5185/");
  await expect(page.getByRole("alert")).toContainText("Connection failed");
  await page.route("**/api/auth/login", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "a",
          firstName: "Test",
          lastName: "User",
          email: "test@example.test",
        },
      },
    }),
  );
  await page.route("**/api/accounts", (r) =>
    r.fulfill({ status: 401, json: {} }),
  );
  await page.route("**/api/transactions", (r) => r.fulfill({ json: [] }));
  await page.getByLabel("Email address").fill("test@example.test");
  await page.getByLabel("Password", { exact: true }).fill("temporary");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("Please sign in");
});
test("seeded desktop overview and transaction filters", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Email address").fill("alex@example.test");
  await page.getByLabel("Password", { exact: true }).fill("FormaDemo!24");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByText("Balance history", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "1Y", exact: true }).click();
  await expect(page.locator(".rows li")).toHaveCount(5);
  await page.screenshot({ path: test.info().outputPath("overview.png") });
  await page.getByRole("link", { name: "View all" }).click();
  await page.getByLabel("Type", { exact: true }).selectOption("deposit");
  await page.getByLabel("Search", { exact: true }).fill("Payroll");
  await expect(page.locator(".rows li")).toHaveCount(10);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator(".rows li")).toHaveCount(3);
});
