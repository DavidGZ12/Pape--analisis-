import { expect, test } from "@playwright/test";

test("Supabase browser purchase, sale, cancellation and stock sync @supabase", async ({ page }) => {
  const email = process.env.PLB_E2E_OWNER_EMAIL;
  const password = process.env.PLB_E2E_OWNER_PASSWORD;
  expect(email, "CI must provide an ephemeral local Supabase owner").toBeTruthy();
  expect(password, "CI must provide an ephemeral local Supabase password").toBeTruthy();

  await page.goto("/database/login");
  await page.getByLabel("Correo").fill(email!);
  await page.getByLabel("Contraseña").fill(password!);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page).toHaveURL(/\/database$/);
  await expect(page.getByRole("heading", { name: "Operación" })).toBeVisible();

  await page.goto("/database");
  await page.getByLabel(/Fondo inicial MXN/).fill("100");
  await page.getByRole("button", { name: "Abrir caja" }).click();
  const cashSuccess = page.getByText("Caja abierta en Supabase.", { exact: true });
  const cashAlert = page.getByRole("alert");
  await expect.poll(async () => {
    if (await cashSuccess.isVisible().catch(() => false)) return "success";
    const alerts = (await cashAlert.allTextContents()).map((text) => text.trim()).filter(Boolean);
    return alerts[0] || "";
  }, { message: "Supabase cash must return a success or a visible error" }).not.toBe("");
  await expect(cashSuccess).toBeVisible();

  await page.goto("/database/purchases");
  await page.getByLabel("Proveedor").selectOption({ label: "Proveedor ficticio CI" });
  await page.getByLabel("Producto").selectOption({ label: "Cuaderno ficticio CI · TEST-PURCHASE" });
  await page.getByLabel("Presentación", { exact: true }).fill("Paquete");
  await page.getByLabel("Unidades por presentación").fill("2");
  await page.getByLabel("Cantidad de paquetes").fill("1");
  await page.getByLabel("Costo por presentación MXN").fill("20");
  await page.getByRole("button", { name: "Confirmar compra" }).click();
  await expect(page.getByText(/Compra recibida y existencias\/costo promedio actualizados/)).toBeVisible();

  await page.goto("/database/services");
  await page.getByLabel("Clave interna").fill("SERVICE-COPY");
  await page.getByPlaceholder("Impresión blanco y negro").fill("Fotocopia demo");
  await page.getByLabel("Precio MXN").fill("2.00");
  await page.getByRole("button", { name: "Crear servicio" }).click();
  await expect(page.getByText("Servicio guardado en Supabase.", { exact: true })).toBeVisible();

  await page.goto("/database/sales");
  await page.getByLabel("Cantidad Cuaderno ficticio CI").fill("1");
  await page.getByRole("button", { name: "Confirmar venta" }).click();
  await expect(page.getByText(/Venta confirmada en Supabase/)).toBeVisible();

  await page.getByLabel("Motivo de cancelación").fill("Prueba de cancelación ficticia");
  await page.getByRole("button", { name: "Cancelar y reembolsar" }).click();
  await expect(page.getByText(/Venta cancelada y auditada/)).toBeVisible();

  await page.goto("/database/sales");
  await page.getByLabel("Servicio").selectOption({ label: "Fotocopia demo · SERVICE-COPY" });
  await page.getByRole("button", { name: "Cobrar servicio" }).click();
  await expect(page.getByText(/Servicio cobrado en Supabase/)).toBeVisible();
  await page.getByLabel("Motivo de cancelación").fill("Cancelación de servicio de prueba");
  await page.getByRole("button", { name: "Cancelar y reembolsar" }).click();
  await expect(page.getByText(/Venta cancelada y auditada/)).toBeVisible();

  await page.goto("/database/catalog");
  await expect(page.getByText(/2 disponibles/)).toBeVisible();
});
