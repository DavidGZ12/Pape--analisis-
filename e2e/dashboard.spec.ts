import { expect, test } from "@playwright/test";

test("complete demo purchase, sale, expense, price change, and persistence flow", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => document.documentElement.dataset.demoHydrated === "true");
  await expect(page.getByRole("heading", { name: "Resumen de operaciones" })).toBeVisible();
  await page.getByRole("button", { name: "Inventario" }).click();
  await expect(page.getByRole("heading", { name: "Alta de producto" })).toBeVisible();
  await page.getByTestId("new-product-name").fill("Lápiz HB");
  await page.getByLabel("Costo unitario").fill("10");
  await page.getByLabel("Precio de venta").fill("15");
  await page.getByLabel("Stock mínimo").fill("5");
  await page.getByRole("button", { name: "Agregar producto" }).click();

  await page.getByRole("button", { name: "Caja" }).click();
  await page.getByLabel("Fondo inicial").fill("2000");
  await page.getByRole("button", { name: "Abrir sesión de caja" }).click();

  await page.getByRole("button", { name: "Compras y precios" }).click();
  await expect(page.getByRole("heading", { name: "Registrar compra de mercancía" })).toBeVisible();
  await page.getByTestId("purchase-product").selectOption({ index: 1 });
  await page.getByLabel("Cantidad").fill("100");
  await page.getByLabel("Costo unitario").fill("10");
  await page.getByRole("button", { name: "Registrar compra" }).click();
  await expect(page.getByText("Costo prom. $10.00")).toBeVisible();
  await expect(page.getByText("Precio: $15.00")).toBeVisible();

  await page.getByRole("button", { name: "Aplicar precio a SKU" }).click();
  await page.getByRole("button", { name: "Punto de venta" }).click();
  const product = page.getByRole("button", { name: /Lápiz HB/ });
  for (let i = 0; i < 10; i++) await product.click();
  await page.getByLabel("Efectivo recibido").fill("150");
  await page.getByRole("button", { name: "Confirmar cobro" }).click();

  await page.getByRole("button", { name: "Ingresos y gastos" }).click();
  await page.getByLabel("Concepto").fill("Gasto de prueba");
  await page.getByLabel("Importe MXN").fill("20");
  await page.getByRole("button", { name: "Guardar movimiento" }).click();
  await page.getByRole("button", { name: "Caja" }).click();
  await page.getByLabel("Efectivo contado").fill("1130");
  await page.getByRole("button", { name: "Cerrar caja e imprimir corte" }).click();
  await expect(page.getByText("$0.00").first()).toBeVisible();
  await page.getByRole("button", { name: "Dashboard" }).click();
  await expect(page.getByText("$150.00").first()).toBeVisible();
  await expect(page.getByText("$100.00").first()).toBeVisible();
  await expect(page.getByText("$50.00").first()).toBeVisible();
  await expect(page.getByText("$30.00").first()).toBeVisible();

  await page.getByRole("button", { name: "Compras y precios" }).click();
  const manual = page.getByLabel("Precio manual");
  await page.getByLabel("Método de precio").selectOption("manual");
  await manual.fill("18");
  await page.getByRole("button", { name: "Aplicar precio a SKU" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Punto de venta" }).click();
  await expect(page.getByText("$18.00").first()).toBeVisible();
  await expect(page.getByText("$15.00").first()).toBeVisible();
  await page.getByRole("button", { name: "Inventario" }).click();
  await expect(page.getByText("90", { exact: true })).toBeVisible();
  await expect(page.getByText("Venta · Lápiz HB", { exact: false })).toBeVisible();
});
