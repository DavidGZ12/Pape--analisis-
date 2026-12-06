import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const jwtSecret = process.env.SUPABASE_TEST_JWT_SECRET;
const pencilId = "30000000-0000-4000-8000-000000000001";
const purchaseProductId = "30000000-0000-4000-8000-000000000002";
const supplierId = "10000000-0000-4000-8000-000000000001";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertExpectedFailure(error, message, { codes = [], statuses = [], messagePatterns = [] } = {}) {
  const expected =
    Boolean(error) &&
    (codes.includes(error.code) ||
      statuses.includes(error.status) ||
      messagePatterns.some((pattern) => pattern.test(error.message || "")));
  assert(
    expected,
    message + (error ? " Respuesta: " + sanitizedError(error) : " No hubo error.")
  );
}

function assertNoRowsOrPermissionDenied(result, message) {
  if (result?.error) {
    assertExpectedFailure(result.error, message, {
      codes: ["42501"],
      statuses: [401, 403],
      messagePatterns: [/permission denied/i]
    });
    return;
  }
  assert(Array.isArray(result?.data) && result.data.length === 0, message);
}

function hasValidClosedSnapshot(snapshot, expectedActor) {
  const requiredFields = [
    "opening_amount",
    "cash_inflows",
    "cash_outflows",
    "expected_amount",
    "counted_amount",
    "difference",
    "closed_at",
    "closed_by"
  ];
  return (
    snapshot !== null &&
    typeof snapshot === "object" &&
    requiredFields.every((field) => Object.hasOwn(snapshot, field)) &&
    Number(snapshot.opening_amount) === 100 &&
    Number(snapshot.cash_inflows) === 105 &&
    Number(snapshot.cash_outflows) === 0 &&
    Number(snapshot.expected_amount) === 205 &&
    Number(snapshot.counted_amount) === 205 &&
    Number(snapshot.difference) === 0 &&
    typeof snapshot.closed_at === "string" &&
    Number.isFinite(Date.parse(snapshot.closed_at)) &&
    snapshot.closed_by === expectedActor
  );
}

function sanitizedError(error) {
  const fields = Object.fromEntries(
    ["code", "message", "details", "hint"]
      .filter((field) => typeof error?.[field] === "string" && error[field].length > 0)
      .map((field) => [
        field,
        error[field]
          .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted-jwt]")
          .replace(/\b(?:sb_secret_|sb_publishable_)?[A-Za-z0-9_-]{40,}\b/g, "[redacted-secret]")
      ])
  );
  return JSON.stringify(fields);
}

function client(key, auth = {}) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, ...auth }
  });
}

function expiredJwt(userId) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      aud: "authenticated",
      exp: now - 60,
      iat: now - 3600,
      iss: "supabase",
      role: "authenticated",
      sub: userId
    })
  ).toString("base64url");
  const input = header + "." + payload;
  const signature = createHmac("sha256", jwtSecret).update(input).digest("base64url");
  return input + "." + signature;
}

async function createTestUser(admin, label) {
  const isBrowserOwner = label === "owner" && process.env.PLB_E2E_OWNER_EMAIL && process.env.PLB_E2E_OWNER_PASSWORD;
  const email = isBrowserOwner ? process.env.PLB_E2E_OWNER_EMAIL : label + "-" + randomUUID() + "@example.test";
  const password = isBrowserOwner ? process.env.PLB_E2E_OWNER_PASSWORD : "PLB-Test-Only-" + randomUUID() + "!";
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: "Usuario ficticio " + label }
  });
  assert(!error && data.user, "No se pudo crear usuario de prueba: " + label);
  return { id: data.user.id, email, password };
}

async function signIn(user) {
  const result = client(anonKey);
  const { data, error } = await result.auth.signInWithPassword({
    email: user.email,
    password: user.password
  });
  if (error) {
    process.stderr.write("Auth sign-in failure (sanitized): " + sanitizedError(error) + "\n");
  }
  assert(!error && data.user, "No se pudo iniciar sesión con JWT real.");
  return result;
}

async function run() {
  assert(url && anonKey && serviceRoleKey && jwtSecret, "Faltan variables del Supabase local aislado.");
  const root = client(serviceRoleKey);
  const ownerUser = await createTestUser(root, "owner");
  const adminUser = await createTestUser(root, "admin");
  const sellerAUser = await createTestUser(root, "seller-a");
  const sellerBUser = await createTestUser(root, "seller-b");

  const anonymousBootstrap = await client(anonKey).rpc("bootstrap_first_owner", {
    target_user: ownerUser.id
  });
  assertExpectedFailure(anonymousBootstrap.error, "El acceso anónimo al bootstrap no se rechazó por permisos.", {
    codes: ["42501"],
    statuses: [401, 403],
    messagePatterns: [/permission denied.*bootstrap_first_owner/i]
  });

  const { error: bootstrapError } = await root.rpc("bootstrap_first_owner", {
    target_user: ownerUser.id
  });
  if (bootstrapError) {
    process.stderr.write("Bootstrap failure (sanitized): " + sanitizedError(bootstrapError) + "\n");
  }
  assert(!bootstrapError, "El bootstrap seguro del primer propietario falló.");
  const { error: secondOwnerError } = await root.rpc("bootstrap_first_owner", {
    target_user: adminUser.id
  });
  assertExpectedFailure(secondOwnerError, "El segundo bootstrap no se rechazó por propietario existente.", {
    codes: ["P0001"],
    messagePatterns: [/an owner is already configured/i]
  });

  const owner = await signIn(ownerUser);
  const { error: roleError } = await owner.rpc("rpc_set_profile_role", {
    p_profile_id: adminUser.id,
    p_role: "admin",
    p_idempotency_key: randomUUID()
  });
  assert(!roleError, "El propietario no pudo asignar el rol administrador.");
  const admin = await signIn(adminUser);
  const { error: escalationError } = await admin.rpc("rpc_set_profile_role", {
    p_profile_id: sellerBUser.id,
    p_role: "owner",
    p_idempotency_key: randomUUID()
  });
  assertExpectedFailure(escalationError, "El administrador no fue rechazado al intentar elevar privilegios.", {
    codes: ["P0001"],
    messagePatterns: [/only the owner may manage roles/i]
  });
  const adminBootstrap = await admin.rpc("bootstrap_first_owner", {
    target_user: adminUser.id
  });
  assertExpectedFailure(adminBootstrap.error, "El administrador no fue rechazado al invocar el bootstrap.", {
    codes: ["42501"],
    statuses: [401, 403],
    messagePatterns: [/permission denied.*bootstrap_first_owner/i]
  });

  const { data: signupData, error: signupError } = await client(anonKey).auth.signUp({
    email: "public-signup-" + randomUUID() + "@example.test",
    password: "PLB-Test-Only-Disabled!"
  });
  assertExpectedFailure(signupError, "El registro público no fue rechazado por la política de Auth.", {
    codes: ["signup_disabled"],
    messagePatterns: [/signups? (are )?not allowed|signups? (are )?disabled/i]
  });
  assert(!signupData.user, "Auth devolvió un usuario para un registro público deshabilitado.");

  // Admin registers package quantities. The wrapper converts and preserves the package facts atomically.
  const packagePurchaseKey = randomUUID();
  const packagePurchaseArgs = {
    p_supplier_id: supplierId,
    p_items: [{
      product_id: purchaseProductId,
      purchase_unit: "Caja",
      package_quantity: "50",
      units_per_purchase: "2",
      package_cost: "20"
    }],
    p_payment_method: "transfer",
    p_idempotency_key: packagePurchaseKey
  };
  const { data: purchaseId, error: purchaseError } = await admin.rpc("rpc_receive_purchase_packages", packagePurchaseArgs);
  assert(!purchaseError && purchaseId, "La compra de paquetes del administrador no se completó.");
  const packageRetry = await admin.rpc("rpc_receive_purchase_packages", packagePurchaseArgs);
  assert(!packageRetry.error && packageRetry.data === purchaseId, "El reintento de compra duplicó la operación.");
  const { data: purchaseItem } = await admin.from("purchase_items").select("id,quantity,unit_cost").eq("purchase_id", purchaseId).single();
  const { data: packaging } = await admin.from("purchase_item_packaging").select("purchase_unit,package_quantity,units_per_purchase,package_cost").eq("purchase_item_id", purchaseItem?.id).single();
  assert(
    Number(purchaseItem?.quantity) === 100 && Number(purchaseItem?.unit_cost) === 10 &&
      packaging?.purchase_unit === "Caja" && Number(packaging?.package_quantity) === 50 &&
      Number(packaging?.units_per_purchase) === 2 && Number(packaging?.package_cost) === 20,
    "La compra no conservó la presentación, equivalencia y costo originales."
  );
  const { data: purchasedStock } = await admin
    .from("products")
    .select("stock")
    .eq("id", purchaseProductId)
    .single();
  const { data: purchasedCost } = await admin
    .from("product_costs")
    .select("average_cost")
    .eq("product_id", purchaseProductId)
    .single();
  assert(Number(purchasedStock?.stock) === 100, "La compra no actualizó existencias.");
  assert(Number(purchasedCost?.average_cost) === 10, "La compra no actualizó el costo promedio.");

  const sellerA = await signIn(sellerAUser);
  const sellerB = await signIn(sellerBUser);
  const sellerBootstrap = await sellerA.rpc("bootstrap_first_owner", {
    target_user: sellerAUser.id
  });
  assertExpectedFailure(sellerBootstrap.error, "El vendedor no fue rechazado al invocar el bootstrap.", {
    codes: ["42501"],
    statuses: [401, 403],
    messagePatterns: [/permission denied.*bootstrap_first_owner/i]
  });
  for (const seller of [sellerA, sellerB]) {
    const costRows = await seller
      .from("product_costs")
      .select("average_cost")
      .eq("product_id", pencilId);
    const financeRows = await seller.from("financial_entries").select("id");
    const saleItemRows = await seller.from("sale_items").select("unit_cost");
    assert(
      !costRows.error && costRows.data.length === 0,
      "El vendedor pudo consultar costo promedio."
    );
    assert(
      !financeRows.error && financeRows.data.length === 0,
      "El vendedor pudo consultar movimientos financieros."
    );
    assert(
      !saleItemRows.error && saleItemRows.data.length === 0,
      "El vendedor pudo consultar partidas con costo."
    );
  }
  const { error: sellerEscalationError } = await sellerA.rpc("rpc_set_profile_role", {
    p_profile_id: sellerAUser.id,
    p_role: "admin",
    p_idempotency_key: randomUUID()
  });
  assertExpectedFailure(sellerEscalationError, "El vendedor no fue rechazado al intentar cambiar su rol.", {
    codes: ["P0001"],
    messagePatterns: [/only the owner may manage roles/i]
  });

  const unauthenticated = await client(anonKey).from("products").select("id").eq("id", pencilId);
  assertNoRowsOrPermissionDenied(unauthenticated, "El acceso anónimo obtuvo productos.");
  const unauthenticatedRpc = await client(anonKey).rpc("rpc_create_sale", {
    p_items: [{ product_id: pencilId, quantity: "1" }],
    p_payment_method: "cash",
    p_idempotency_key: randomUUID()
  });
  assertExpectedFailure(unauthenticatedRpc.error, "El RPC de venta no rechazó al usuario anónimo por permisos.", {
    codes: ["42501"],
    statuses: [401, 403],
    messagePatterns: [/permission denied.*rpc_create_sale/i]
  });

  const openAKey = randomUUID();
  const openBKey = randomUUID();
  const [openA, openB] = await Promise.all([
    sellerA.rpc("rpc_open_cash", { p_opening_amount: "100", p_idempotency_key: openAKey }),
    sellerB.rpc("rpc_open_cash", { p_opening_amount: "100", p_idempotency_key: openBKey })
  ]);
  assert(!openA.error && !openB.error, "Los vendedores no pudieron abrir cajas independientes.");
  const sessionBySeller = { [sellerAUser.id]: openA.data, [sellerBUser.id]: openB.data };

  const serviceSku = "SERVICE-COPY-" + randomUUID().slice(0, 8);
  const { data: serviceId, error: serviceSaveError } = await owner.rpc("rpc_save_service", {
    p_id: null, p_sku: serviceSku, p_name: "Fotocopia de prueba", p_sale_price: "2.00", p_is_active: true,
    p_unit_cost: "0.50", p_cost_notes: "Costo directo de prueba", p_idempotency_key: randomUUID()
  });
  assert(!serviceSaveError && serviceId, "La administración no pudo configurar un servicio.");
  const serviceVisibleToSeller = await sellerA.from("services").select("id,name,sale_price").eq("id", serviceId).single();
  assert(!serviceVisibleToSeller.error && serviceVisibleToSeller.data?.name === "Fotocopia de prueba",
    "El vendedor no pudo consultar el servicio activo.");
  const sellerServiceWrite = await sellerA.rpc("rpc_save_service", {
    p_id: serviceId, p_sku: serviceSku, p_name: "Servicio alterado", p_sale_price: "1.00", p_is_active: true,
    p_unit_cost: "0.50", p_cost_notes: "Intento de cambio no autorizado", p_idempotency_key: randomUUID()
  });
  assertExpectedFailure(sellerServiceWrite.error, "El vendedor pudo modificar el catálogo de servicios.", {
    codes: ["P0001"],
    messagePatterns: [/only an owner or administrator may manage services/i]
  });
  const { data: stockBeforeService } = await sellerA.from("products").select("stock").eq("id", pencilId).single();
  const serviceSaleKey = randomUUID();
  const serviceSaleArgs = {
    p_items: [{ service_id: serviceId, quantity: "3" }],
    p_payment_method: "card",
    p_idempotency_key: serviceSaleKey
  };
  const serviceSale = await sellerA.rpc("rpc_create_service_sale", serviceSaleArgs);
  const serviceSaleRetry = await sellerA.rpc("rpc_create_service_sale", serviceSaleArgs);
  assert(!serviceSale.error && !serviceSaleRetry.error && serviceSale.data === serviceSaleRetry.data,
    "El cobro de servicio no fue idempotente.");
  const { data: stockAfterService } = await sellerA.from("products").select("stock").eq("id", pencilId).single();
  const serviceDetails = await sellerA.rpc("rpc_sale_items_for_current_user", { p_sale_id: serviceSale.data });
  assert(Number(stockAfterService?.stock) === Number(stockBeforeService?.stock),
    "El cobro de servicio modificó las existencias.");
  assert(!serviceDetails.error && serviceDetails.data?.length === 1 &&
    serviceDetails.data[0].product_id === null && serviceDetails.data[0].product_name === "Fotocopia de prueba",
    "El servicio no se conservó como partida sin inventario.");
  const serviceMovements = await sellerA.from("stock_movements").select("id").eq("reference_id", serviceSale.data);
  assert(!serviceMovements.error && serviceMovements.data.length === 0,
    "El cobro de servicio generó un movimiento de inventario.");
  const historicalServiceLine = await admin.from("sale_items").select("unit_price,unit_cost,service_cost_known").eq("sale_id", serviceSale.data).single();
  assert(!historicalServiceLine.error && Number(historicalServiceLine.data?.unit_price) === 2 &&
    Number(historicalServiceLine.data?.unit_cost) === 0.5 && historicalServiceLine.data?.service_cost_known === true,
    "La partida histórica de servicio no conservó precio y costo directo conocido.");
  const { error: servicePriceError } = await owner.rpc("rpc_save_service", {
    p_id: serviceId, p_sku: serviceSku, p_name: "Fotocopia de prueba", p_sale_price: "3.00", p_is_active: true,
    p_unit_cost: "0.50", p_cost_notes: "Costo histórico preservado", p_idempotency_key: randomUUID()
  });
  assert(!servicePriceError, "No se pudo actualizar el precio vigente del servicio.");
  const unchangedServiceLine = await admin.from("sale_items").select("unit_price").eq("sale_id", serviceSale.data).single();
  assert(Number(unchangedServiceLine.data?.unit_price) === 2, "Cambiar el precio del servicio alteró la venta histórica.");
  const serviceCancelKey = randomUUID();
  const serviceCancelArgs = { p_sale_id: serviceSale.data, p_reason: "Cancelación de servicio ficticia", p_idempotency_key: serviceCancelKey };
  const cancelledService = await sellerA.rpc("rpc_cancel_sale", serviceCancelArgs);
  const cancelledServiceRetry = await sellerA.rpc("rpc_cancel_sale", serviceCancelArgs);
  assert(!cancelledService.error && !cancelledServiceRetry.error && cancelledService.data === cancelledServiceRetry.data,
    "La cancelación idempotente del servicio falló.");
  const serviceMovementsAfterCancel = await sellerA.from("stock_movements").select("id").eq("reference_id", serviceSale.data);
  assert(!serviceMovementsAfterCancel.error && serviceMovementsAfterCancel.data.length === 0,
    "Cancelar un servicio alteró el inventario.");

  // Two independent Auth sessions race on the same stock of 10 units.
  const raceKeys = [randomUUID(), randomUUID()];
  const attempts = await Promise.all([
    sellerA.rpc("rpc_create_sale", {
      p_items: [{ product_id: pencilId, quantity: "7" }],
      p_payment_method: "cash",
      p_idempotency_key: raceKeys[0]
    }),
    sellerB.rpc("rpc_create_sale", {
      p_items: [{ product_id: pencilId, quantity: "7" }],
      p_payment_method: "cash",
      p_idempotency_key: raceKeys[1]
    })
  ]);
  assert(
    attempts.filter((attempt) => !attempt.error).length === 1,
    "La concurrencia no produjo exactamente una venta."
  );
  assert(
    attempts.filter((attempt) => attempt.error).length === 1,
    "La segunda venta concurrente no fue rechazada."
  );
  const winningIndex = attempts.findIndex((attempt) => !attempt.error);
  const winner = winningIndex === 0 ? sellerA : sellerB;
  const winningUser = winningIndex === 0 ? sellerAUser : sellerBUser;
  const saleId = attempts[winningIndex].data;
  const safeSaleDetails = await winner.rpc("rpc_sale_items_for_current_user", { p_sale_id: saleId });
  assert(
    !safeSaleDetails.error &&
      safeSaleDetails.data?.length === 1 &&
      !Object.hasOwn(safeSaleDetails.data[0], "unit_cost"),
    "El RPC de detalles de venta no entregó datos seguros sin costos."
  );
  const otherSeller = winningIndex === 0 ? sellerB : sellerA;
  const crossSellerDetails = await otherSeller.rpc("rpc_sale_items_for_current_user", { p_sale_id: saleId });
  assertExpectedFailure(crossSellerDetails.error, "Un vendedor pudo leer partidas ajenas.", {
    codes: ["P0001"],
    messagePatterns: [/sale not found or not authorized/i]
  });
  const { data: remoteStock } = await (winningIndex === 0 ? sellerB : sellerA)
    .from("products")
    .select("stock")
    .eq("id", pencilId)
    .single();
  assert(
    Number(remoteStock?.stock) === 3,
    "El segundo dispositivo no observó el stock sincronizado en 3."
  );

  // Retrying an uncertain request with the same key/payload returns one sale.
  const duplicate = await winner.rpc("rpc_create_sale", {
    p_items: [{ product_id: pencilId, quantity: "7" }],
    p_payment_method: "cash",
    p_idempotency_key: raceKeys[winningIndex]
  });
  assert(
    !duplicate.error && duplicate.data === saleId,
    "El reintento idempotente no devolvió el folio original."
  );
  const { data: afterDuplicate } = await winner
    .from("products")
    .select("stock")
    .eq("id", pencilId)
    .single();
  assert(Number(afterDuplicate?.stock) === 3, "El reintento duplicó la salida de inventario.");

  // Change current cost and price; historical sale line snapshots remain immutable.
  const { error: priceError } = await owner.rpc("rpc_set_product_price", {
    p_product_id: pencilId,
    p_sale_price: "18",
    p_idempotency_key: randomUUID()
  });
  assert(!priceError, "No se pudo actualizar el precio de lista.");
  const { error: secondPurchaseError } = await admin.rpc("rpc_receive_purchase", {
    p_supplier_id: supplierId,
    p_items: [{ product_id: pencilId, quantity: "1", unit_cost: "12" }],
    p_payment_method: "transfer",
    p_idempotency_key: randomUUID()
  });
  assert(!secondPurchaseError, "No se pudo registrar la compra de validación de costo.");
  const { data: historicalLine } = await admin
    .from("sale_items")
    .select("unit_price,unit_cost")
    .eq("sale_id", saleId)
    .single();
  const { data: currentProduct } = await admin
    .from("products")
    .select("sale_price,stock")
    .eq("id", pencilId)
    .single();
  const { data: currentCost } = await admin
    .from("product_costs")
    .select("average_cost")
    .eq("product_id", pencilId)
    .single();
  assert(
    Number(historicalLine?.unit_price) === 15 && Number(historicalLine?.unit_cost) === 10,
    "La venta histórica cambió con el costo/precio actual."
  );
  assert(
    Number(currentProduct?.sale_price) === 18 && Number(currentCost?.average_cost) === 10.5,
    "Los nuevos costo y precio no quedaron aplicados."
  );

  // Close the original session, then return one piece in a new session. The old
  // close snapshot must remain byte-for-byte equivalent.
  const originalSessionId = sessionBySeller[winningUser.id];
  const { error: closeError } = await winner.rpc("rpc_close_cash", {
    p_session_id: originalSessionId,
    p_counted_amount: "205",
    p_idempotency_key: randomUUID()
  });
  assert(!closeError, "El corte de caja no cerró.");
  const { data: snapshotBefore, error: snapshotBeforeError } = await admin
    .from("cash_sessions")
    .select("close_snapshot")
    .eq("id", originalSessionId)
    .single();
  assert(
    !snapshotBeforeError && hasValidClosedSnapshot(snapshotBefore?.close_snapshot, winningUser.id),
    "No se obtuvo un corte cerrado válido antes de la devolución."
  );
  const { data: line } = await admin.from("sale_items").select("id").eq("sale_id", saleId).single();
  const { data: newSessionId, error: reopenError } = await winner.rpc("rpc_open_cash", {
    p_opening_amount: "100",
    p_idempotency_key: randomUUID()
  });
  assert(!reopenError && newSessionId, "No se pudo abrir una caja para devolución posterior.");
  const returnKey = randomUUID();
  const returnArgs = {
    p_sale_id: saleId,
    p_items: [{ sale_item_id: line.id, quantity: "1" }],
    p_reason: "Prueba de integración ficticia",
    p_idempotency_key: returnKey
  };
  const firstReturn = await winner.rpc("rpc_process_return", returnArgs);
  const secondReturn = await winner.rpc("rpc_process_return", returnArgs);
  assert(
    !firstReturn.error && !secondReturn.error && firstReturn.data === secondReturn.data,
    "La devolución no fue idempotente."
  );
  const { data: snapshotAfter, error: snapshotAfterError } = await admin
    .from("cash_sessions")
    .select("close_snapshot")
    .eq("id", originalSessionId)
    .single();
  assert(
    !snapshotAfterError && hasValidClosedSnapshot(snapshotAfter?.close_snapshot, winningUser.id),
    "No se obtuvo un corte cerrado válido después de la devolución."
  );
  assert(
    JSON.stringify(snapshotBefore.close_snapshot) === JSON.stringify(snapshotAfter.close_snapshot),
    "La devolución modificó el snapshot de caja cerrado."
  );
  const { data: stockAfterReturn } = await admin
    .from("products")
    .select("stock")
    .eq("id", pencilId)
    .single();
  assert(
    Number(stockAfterReturn?.stock) === 5,
    "La devolución duplicada restituyó existencias más de una vez."
  );

  // PostgREST must reject expired JWTs; the application proxy calls auth.getUser.
  const expired = createClient(url, anonKey, {
    global: { headers: { Authorization: "Bearer " + expiredJwt(sellerAUser.id) } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const expiredRead = await expired.from("products").select("id").limit(1);
  assertExpectedFailure(expiredRead.error, "El JWT expirado no fue rechazado por autenticación.", {
    codes: ["PGRST301"],
    statuses: [401],
    messagePatterns: [/jwt.*expired|expired.*jwt/i]
  });

  // Disable an existing seller without touching their Auth token. Check the
  // database authorization boundary using the original real JWT.
  const inactiveResult = await owner.rpc("rpc_set_profile_active", {
    p_profile_id: winningUser.id, p_is_active: false, p_idempotency_key: randomUUID()
  });
  assert(!inactiveResult.error, "No se pudo desactivar el vendedor de prueba.");
  for (const table of ["profiles","products","categories","services","sales","cash_sessions","cash_movements","seller_sale_items","financial_entries_effective"]) {
    const result = await winner.from(table).select("*").limit(1);
    assert(!result.error && result.data.length === 0,
      "Cuenta inactiva conserva acceso a " + table + ".");
  }
  const blockedDetails = await winner.rpc("rpc_sale_items_for_current_user", {p_sale_id: saleId});
  assertExpectedFailure(blockedDetails.error, "Cuenta inactiva conserva acceso al detalle de venta propia.", {
    codes: ["42501"], messagePatterns: [/active commercial account required/i]
  });
  const blockedCash = await winner.rpc("rpc_open_cash", {p_opening_amount: "0",p_idempotency_key: randomUUID()});
  assertExpectedFailure(blockedCash.error, "Cuenta inactiva puede abrir caja.", {
    codes: ["P0001","42501"],messagePatterns: [/not authorized|active commercial account required/i]
  });
  const reactivated = await owner.rpc("rpc_set_profile_active", {
    p_profile_id: winningUser.id,p_is_active: true,p_idempotency_key: randomUUID()
  });
  assert(!reactivated.error, "No se pudo reactivar el vendedor.");
  const restored = await winner.from("products").select("id").eq("id",pencilId).single();
  assert(!restored.error && restored.data?.id === pencilId, "La reactivación no restableció el acceso autorizado.");
  // Financial aggregates are computed in PostgreSQL for an authorized admin;
  // a seller is denied even when calling PostgREST RPC directly.
  const reportToday = new Intl.DateTimeFormat("en-CA", {timeZone:"America/Mexico_City"}).format(new Date());
  const report = await admin.rpc("rpc_financial_summary", {p_from:reportToday,p_to:reportToday});
  assert(!report.error && report.data?.timezone === "America/Mexico_City" &&
    report.data.from_date === reportToday && report.data.to_date === reportToday &&
    Number.isFinite(Number(report.data.net_cash_flow)),
    "El reporte financiero agregado no devolvió el periodo y flujo esperados: " +
      (report.error ? sanitizedError(report.error) : JSON.stringify(report.data)));
  const sellerReport = await winner.rpc("rpc_financial_summary", {p_from:reportToday,p_to:reportToday});
  assertExpectedFailure(sellerReport.error, "La RPC permitió que vendedor consultara agregados financieros.", {
    codes:["42501"], messagePatterns:[/only an owner or administrator/i]
  });

}

run()
  .then(() => process.stdout.write("Supabase Auth/PostgREST/RPC integration checks passed.\n"))
  .catch((error) => {
    process.stderr.write(String(error?.stack || error) + "\n");
    process.exitCode = 1;
  });
