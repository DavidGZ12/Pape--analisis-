import { expect, test } from "@playwright/test";

test("dashboard identifies demonstration data", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText(/DEMOSTRACIÓN · cifras ilustrativas/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Nueva venta/ })).toBeVisible();
});
