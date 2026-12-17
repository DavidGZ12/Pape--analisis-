import {verifyRecovery} from "./recovery_checks_534.mjs";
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

  // Exercise durable account creation, same-key retries, recovery and Auth/DB
  // compensation against real local GoTrue accounts and authenticated JWTs.
  const managedEmail="plb-managed-"+randomUUID()+"@example.test",managedKey=randomUUID();
  const managedStart=await owner.rpc("rpc_begin_user_creation",{p_email:managedEmail,p_display_name:"Cuenta gestionada CI",p_role:"admin",p_idempotency_key:managedKey});
  const managedRetry=await owner.rpc("rpc_begin_user_creation",{p_email:managedEmail,p_display_name:"Cuenta gestionada CI",p_role:"admin",p_idempotency_key:managedKey});
  assert(!managedStart.error&&!managedRetry.error&&managedStart.data===managedRetry.data,"El alta de usuario no fue idempotente.");
  const managedInvite=await root.auth.admin.generateLink({type:"invite",email:managedEmail,options:{data:{name:"Cuenta gestionada CI"}}});
  assert(!managedInvite.error&&managedInvite.data.user,"GoTrue local no creó la cuenta administrada.");
  const managedId=managedInvite.data.user.id;
  const managedCreated=await owner.rpc("rpc_update_user_creation",{p_operation_id:managedStart.data,p_auth_user_id:managedId,p_state:"auth_created",p_last_error:null});
  const managedRole=await owner.rpc("rpc_set_profile_role",{p_profile_id:managedId,p_role:"admin",p_idempotency_key:managedKey});
  const managedRoleState=await owner.rpc("rpc_update_user_creation",{p_operation_id:managedStart.data,p_auth_user_id:managedId,p_state:"role_applied",p_last_error:null});
  const managedAudit=await owner.rpc("rpc_audit_user_admin",{p_action:"user_created",p_target:managedId,p_metadata:{email:managedEmail,role:"admin"},p_idempotency_key:managedKey});
  const managedComplete=await owner.rpc("rpc_update_user_creation",{p_operation_id:managedStart.data,p_auth_user_id:managedId,p_state:"completed",p_last_error:null});
  const managedCompleteRetry=await owner.rpc("rpc_update_user_creation",{p_operation_id:managedStart.data,p_auth_user_id:managedId,p_state:"completed",p_last_error:null});
  assert(!managedCreated.error&&!managedRole.error&&!managedRoleState.error&&!managedAudit.error&&!managedComplete.error&&
    !managedCompleteRetry.error&&managedCompleteRetry.data==="completed","El ciclo Auth/DB de alta no se completó con reintento seguro.");
  const compensatedEmail="plb-compensated-"+randomUUID()+"@example.test",compensatedKey=randomUUID();
  const compensatedStart=await owner.rpc("rpc_begin_user_creation",{p_email:compensatedEmail,p_display_name:"Cuenta compensada CI",p_role:"seller",p_idempotency_key:compensatedKey});
  const compensatingAuth=await root.auth.admin.createUser({email:compensatedEmail,password:"PLB-Compensation-"+randomUUID()+"!",email_confirm:true,user_metadata:{name:"Cuenta compensada CI"}});
  assert(!compensatedStart.error&&compensatingAuth.data.user,"No se creó el usuario efímero para probar compensación.");
  const compensationId=compensatingAuth.data.user.id;
  const compensationCreated=await owner.rpc("rpc_update_user_creation",{p_operation_id:compensatedStart.data,p_auth_user_id:compensationId,p_state:"auth_created",p_last_error:null});
  const compensationPending=await owner.rpc("rpc_update_user_creation",{p_operation_id:compensatedStart.data,p_auth_user_id:compensationId,p_state:"compensation_pending",p_last_error:"CI compensation"});
  const deleteCompensation=await root.auth.admin.deleteUser(compensationId);
  const compensationDone=await owner.rpc("rpc_update_user_creation",{p_operation_id:compensatedStart.data,p_auth_user_id:compensationId,p_state:"compensated",p_last_error:null});
  const compensationRetry=await owner.rpc("rpc_update_user_creation",{p_operation_id:compensatedStart.data,p_auth_user_id:compensationId,p_state:"compensated",p_last_error:null});
  assert(!compensationCreated.error&&!compensationPending.error&&!deleteCompensation.error&&!compensationDone.error&&
    !compensationRetry.error&&compensationRetry.data==="compensated","El flujo Auth/PostgreSQL de compensación o su reintento falló.");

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

  // Reproduce the partial-return-then-cancel case through real Supabase RPCs.
  const cancelProduct=await owner.rpc("rpc_create_product",{
    p_sku:"CI-CANCEL-"+randomUUID().slice(0,8),p_name:"SKU cancelación parcial CI",
    p_category_id:"20000000-0000-4000-8000-000000000001",p_supplier_id:supplierId,p_unit:"pieza",
    p_unit_cost:"0",p_sale_price:"15",p_min_stock:"0",p_idempotency_key:randomUUID()
  });
  assert(!cancelProduct.error&&cancelProduct.data,"No se creó el SKU para cancelación parcial.");
  const cancelCash=await owner.rpc("rpc_open_cash",{p_opening_amount:"100",p_idempotency_key:randomUUID()});
  assert(!cancelCash.error&&cancelCash.data,"No se abrió caja para la prueba de cancelación parcial.");
  const cancelPurchase=await owner.rpc("rpc_receive_purchase_packages",{
    p_supplier_id:supplierId,p_items:[{product_id:cancelProduct.data,purchase_unit:"Pieza",package_quantity:"4",units_per_purchase:"1",package_cost:"10"}],
    p_payment_method:"cash",p_idempotency_key:randomUUID()
  });
  const cancelSale=await owner.rpc("rpc_create_sale",{p_items:[{product_id:cancelProduct.data,quantity:"4"}],p_payment_method:"cash",p_idempotency_key:randomUUID()});
  assert(!cancelPurchase.error&&!cancelSale.error,"No se pudo comprar/vender el SKU de cancelación parcial.");
  const cancelLine=await owner.from("sale_items").select("id").eq("sale_id",cancelSale.data).single();
  assert(!cancelLine.error&&cancelLine.data,"No se encontró la partida de la venta de cancelación.");
  const priorReturn=await owner.rpc("rpc_process_return",{
    p_sale_id:cancelSale.data,p_items:[{sale_item_id:cancelLine.data.id,quantity:"1"}],
    p_reason:"Devolución parcial previa a cancelar",p_idempotency_key:randomUUID()
  });
  assert(!priorReturn.error,"La devolución parcial previa a cancelación falló.");
  const cancellationKey=randomUUID();
  const cancelledAfterReturn=await owner.rpc("rpc_cancel_sale",{p_sale_id:cancelSale.data,p_reason:"Cancelar saldo restante",p_idempotency_key:cancellationKey});
  const cancelledRetry=await owner.rpc("rpc_cancel_sale",{p_sale_id:cancelSale.data,p_reason:"Cancelar saldo restante",p_idempotency_key:cancellationKey});
  const cancelStock=await owner.from("products").select("stock").eq("id",cancelProduct.data).single();
  const cancelRefunds=await owner.from("cash_movements").select("amount").eq("kind","refund").in("reference_id",[cancelSale.data,priorReturn.data]);
  const cancelRestitution=await owner.from("stock_movements").select("quantity").eq("kind","return").eq("reference_id",cancelSale.data);
  assert(!cancelledAfterReturn.error&&!cancelledRetry.error&&cancelledRetry.data===cancelledAfterReturn.data&&
    !cancelStock.error&&Number(cancelStock.data.stock)===4&&!cancelRefunds.error&&
    cancelRefunds.data.reduce((sum,row)=>sum+Number(row.amount),0)===60&&!cancelRestitution.error&&
    cancelRestitution.data.reduce((sum,row)=>sum+Number(row.quantity),0)===4,
    "La cancelación con devolución parcial previa excedió el reembolso o restituyó stock duplicado.");
  // Competing requests on one ticket must serialize without exceeding the original amount or quantity.
  const raceSale=await owner.rpc("rpc_create_sale",{
    p_items:[{product_id:cancelProduct.data,quantity:"4"}],p_payment_method:"cash",p_idempotency_key:randomUUID()
  });
  assert(!raceSale.error&&raceSale.data,"No se creó la venta para la carrera de reversas.");
  const raceLine=await owner.from("sale_items").select("id").eq("sale_id",raceSale.data).single();
  assert(!raceLine.error&&raceLine.data,"No se encontró la partida de la venta concurrente.");
  const [raceReturn,raceCancellation]=await Promise.all([
    owner.rpc("rpc_process_return",{
      p_sale_id:raceSale.data,p_items:[{sale_item_id:raceLine.data.id,quantity:"1"}],
      p_reason:"Devolución parcial concurrente",p_idempotency_key:randomUUID()
    }),
    owner.rpc("rpc_cancel_sale",{
      p_sale_id:raceSale.data,p_reason:"Cancelación concurrente",p_idempotency_key:randomUUID()
    }),
  ]);
  assert(!raceCancellation.error,"La cancelación concurrente no se consolidó.");
  const referenceIds=raceReturn.error?[raceSale.data]:[raceSale.data,raceReturn.data];
  const raceCash=await owner.from("cash_movements").select("amount").eq("kind","refund").in("reference_id",referenceIds);
  const raceRestored=await owner.from("stock_movements").select("quantity").eq("kind","return").eq("reference_id",raceSale.data);
  const raceStock=await owner.from("products").select("stock").eq("id",cancelProduct.data).single();
  const raceView=await owner.from("export_cancellation_totals").select("original_total,prior_refunds,cancellation_amount").eq("id",raceSale.data).single();
  assert(!raceCash.error&&raceCash.data.reduce((sum,row)=>sum+Number(row.amount),0)===60&&
    !raceRestored.error&&raceRestored.data.reduce((sum,row)=>sum+Number(row.quantity),0)===4&&
    !raceStock.error&&Number(raceStock.data.stock)===4&&!raceView.error&&
    Number(raceView.data.prior_refunds)+Number(raceView.data.cancellation_amount)===Number(raceView.data.original_total),
    "Las reversas concurrentes no conciliaron efectivo, existencias y exportación.");
  const cancelCut=await owner.rpc("rpc_close_cash",{p_session_id:cancelCash.data,p_counted_amount:"60",p_idempotency_key:randomUUID()});
  assert(!cancelCut.error,"El corte de la prueba de cancelación parcial no cerró en el saldo calculado.");

  // Fictitious, fully chained cash scenario from the corrective closure.
  const beforeScenario = await owner.rpc("rpc_financial_summary", {p_from:reportToday,p_to:reportToday});
  assert(!beforeScenario.error, "No se pudo fijar el saldo base del escenario financiero.");
  const scenarioProduct = await owner.rpc("rpc_create_product", {
    p_sku:"CI-FINANCE-"+randomUUID().slice(0,8),p_name:"Lápiz escenario financiero CI",
    p_category_id:"20000000-0000-4000-8000-000000000001",p_supplier_id:supplierId,p_unit:"pieza",
    p_unit_cost:"0",p_sale_price:"15",p_min_stock:"0",p_idempotency_key:randomUUID()
  });
  assert(!scenarioProduct.error && scenarioProduct.data,"No se creó el SKU ficticio del escenario.");
  const opened = await owner.rpc("rpc_open_cash",{p_opening_amount:"0",p_idempotency_key:randomUUID()});
  assert(!opened.error && opened.data,"No se abrió la caja aislada del escenario.");
  const recordFinancial = (kind,category,description,amount,reference) => owner.rpc("rpc_record_financial_entry_v2",{
    p_kind:kind,p_category:category,p_description:description,p_amount:String(amount),p_payment_method:"cash",
    p_occurred_on:reportToday,p_reference:reference,p_receipt_url:"",p_idempotency_key:randomUUID()
  });
  const contribution = await recordFinancial("capital_contribution","Aportación del propietario","Capital escenario de prueba",2000,"CI-SCENARIO-CAPITAL");
  assert(!contribution.error,"Falló la aportación ficticia de $2,000.");
  const purchaseScenario = await owner.rpc("rpc_receive_purchase_packages",{
    p_supplier_id:supplierId,p_items:[{product_id:scenarioProduct.data,purchase_unit:"Pieza",package_quantity:"100",units_per_purchase:"1",package_cost:"10"}],
    p_payment_method:"cash",p_idempotency_key:randomUUID()
  });
  assert(!purchaseScenario.error,"Falló la compra ficticia de 100 lápices.");
  const saleScenario = await owner.rpc("rpc_create_sale",{
    p_items:[{product_id:scenarioProduct.data,quantity:"10"}],p_payment_method:"cash",p_idempotency_key:randomUUID()
  });
  assert(!saleScenario.error,"Falló la venta ficticia de 10 lápices.");
  const expenseScenario = await recordFinancial("operating_expense","Electricidad","Gasto escenario de prueba",20,"CI-SCENARIO-EXPENSE");
  const withdrawalScenario = await recordFinancial("owner_withdrawal","Retiro personal","Retiro escenario de prueba",100,"CI-SCENARIO-WITHDRAWAL");
  const equipmentScenario = await recordFinancial("equipment_investment","Impresoras","Equipo escenario de prueba",300,"CI-SCENARIO-EQUIPMENT");
  assert(!expenseScenario.error&&!withdrawalScenario.error&&!equipmentScenario.error,"Falló un movimiento del escenario financiero.");
  const productScenario = await owner.from("products").select("stock,sale_price").eq("id",scenarioProduct.data).single();
  const costScenario = await owner.from("product_costs").select("average_cost").eq("product_id",scenarioProduct.data).single();
  assert(!productScenario.error&&!costScenario.error&&Number(productScenario.data.stock)===90&&Number(costScenario.data.average_cost)===10,
    "El escenario no dejó 90 piezas a costo promedio de $10.");
  const scenarioSaleLines = await owner.from("sale_items").select("unit_price,unit_cost,line_total").eq("sale_id",saleScenario.data).single();
  assert(!scenarioSaleLines.error&&Number(scenarioSaleLines.data.unit_price)===15&&Number(scenarioSaleLines.data.unit_cost)===10&&Number(scenarioSaleLines.data.line_total)===150,
    "La venta no conservó el precio y costo históricos esperados.");
  const closed = await owner.rpc("rpc_close_cash",{p_session_id:opened.data,p_counted_amount:"730",p_idempotency_key:randomUUID()});
  assert(!closed.error,"Falló el corte de caja esperado en $730.");
  const snapshot = await owner.from("cash_sessions").select("close_snapshot").eq("id",opened.data).single();
  const reportAfterScenario = await owner.rpc("rpc_financial_summary",{p_from:reportToday,p_to:reportToday});
  const before = beforeScenario.data,after = reportAfterScenario.data;
  const delta = (key)=>Number(after[key])-Number(before[key]);
  assert(!reportAfterScenario.error&&delta("gross_sales")===150&&delta("net_sales")===150&&delta("cost_of_goods_sold")===100&&
    delta("gross_profit")===50&&delta("operating_expenses")===20&&delta("net_administrative_profit")===30&&
    delta("inventory_purchases")===1000&&delta("equipment_investment")===300&&delta("capital_contributions")===2000&&
    delta("owner_withdrawals")===100&&delta("net_cash_flow")===730,
    "Los agregados financieros no coinciden con el escenario encadenado.");
  assert(!snapshot.error&&Number(snapshot.data.close_snapshot.expected_amount)===730&&Number(snapshot.data.close_snapshot.counted_amount)===730&&
    Number(snapshot.data.close_snapshot.difference)===0,"El corte no preservó esperado, contado y diferencia de $730/$730/$0.");
  assert(Number(after.inventory_cost_current)>=900,"El valor actual de inventario no incluye al menos $900 del SKU de escenario.");
  const productValue = Number(productScenario.data.stock)*Number(costScenario.data.average_cost);
  assert(productValue===900,"El valor del inventario ficticio no fue $900.");

  // More than 300 real ledger rows; verify aggregate completeness and a row
  // selected by a remote PostgREST filter (before range/pagination).
  for(let offset=0;offset<1051;offset+=25){
    const calls=Array.from({length:Math.min(25,1051-offset)},(_,index)=>{
      const n=offset+index+1;
      return owner.rpc("rpc_record_financial_entry_v2",{
        p_kind:"operating_expense",p_category:"CI Bulk Movements",
        p_description:n===305?"REMOTE-FILTER-HIT-0305":"Bulk movement "+String(n).padStart(3,"0"),
        p_amount:"1",p_payment_method:"transfer",p_occurred_on:reportToday,p_reference:"PLB-BULK-"+String(n).padStart(3,"0"),
        p_receipt_url:"",p_idempotency_key:randomUUID()
      });
    });
    const results=await Promise.all(calls);assert(results.every((result)=>!result.error),"Falló el lote de movimientos financieros ficticios.");
  }
  const bulkFiltered=await owner.from("financial_entries_effective").select("id,description",{count:"exact"})
    .eq("kind","operating_expense").eq("category","CI Bulk Movements").ilike("description","%REMOTE-FILTER-HIT-0305%").range(0,24);
  const bulkCount=await owner.from("financial_entries_effective").select("id",{count:"exact",head:true})
    .eq("kind","operating_expense").eq("category","CI Bulk Movements");
  assert(!bulkFiltered.error&&bulkFiltered.count===1&&bulkFiltered.data.length===1&&!bulkCount.error&&bulkCount.count===1051,
    "Las consultas filtradas/paginadas no encontraron el registro 305 o el total no fue 1051.");
  const goal={p_month:"2099-05-01",p_sales:2000,p_profit:200,p_margin:10,
    p_reason:"Concurrent replay fixture",p_request_key:randomUUID()};
  const repeated=await Promise.all(Array.from({length:8},()=>owner.rpc("rpc_save_monthly_goal_once",goal)));
  assert(repeated.every(result=>!result.error&&result.data===repeated[0].data),"Concurrent goal replay must reuse a single revision.");
  const conflicting=await owner.rpc("rpc_save_monthly_goal_once",{...goal,p_sales:2001});
  assert(conflicting.error?.code==="22023","Goal input changed with the same key.");
  const otherIncome=await owner.rpc("rpc_record_financial_entry_v2",{
    p_kind:"other_income",p_category:"Otros ingresos prueba",p_description:"Ingreso ficticio clasificado",
    p_amount:"7",p_payment_method:"transfer",p_occurred_on:reportToday,p_reference:"CI-OTHER-INCOME",
    p_receipt_url:"",p_idempotency_key:randomUUID()
  });
  assert(!otherIncome.error,"No se pudo registrar ingreso ficticio de prueba.");
  const incomeBreakdown=await owner.rpc("rpc_income_breakdown",{p_from:reportToday,p_to:reportToday});
  assert(!incomeBreakdown.error&&incomeBreakdown.data.some((row)=>row.income_type==="merchandise"&&row.category==="Mercancía"&&Number(row.gross_amount)>=150)&&
    incomeBreakdown.data.some((row)=>row.income_type==="other_income"&&row.category==="Otros ingresos · Otros ingresos prueba"&&Number(row.net_amount)===7),
    "El desglose no separó mercancía, servicios y otros ingresos por categoría.");


  // Overlap snapshot requests with independent commits and validate the possible serial cuts.
  const csvCategory="CI Snapshot Concurrency";
  const writeExpense=(ref,amount)=>owner.rpc("rpc_record_financial_entry_v2",{
    p_kind:"operating_expense",p_category:csvCategory,p_description:ref,p_amount:String(amount),
    p_payment_method:"transfer",p_occurred_on:reportToday,p_reference:ref,p_receipt_url:"",p_idempotency_key:randomUUID()
  });
  const original=await writeExpense("PLB-SNAPSHOT-ORIGINAL",1);
  assert(!original.error,"No se pudo crear el gasto de concurrencia.");
  const loadExpenses=()=>owner.rpc("rpc_report_export",{p_module:"expenses",p_from:reportToday,p_to:reportToday,p_method:"transfer"});
  const [observed,inserted,corrected]=await Promise.all([
    loadExpenses(),writeExpense("PLB-SNAPSHOT-INSERT",2),
    owner.rpc("rpc_correct_financial_entry",{
      p_entry_id:original.data,p_amount:"3",p_category:csvCategory,p_description:"PLB-SNAPSHOT-CORRECTED",
      p_occurred_on:reportToday,p_reason:"Corrección simultánea de prueba",p_idempotency_key:randomUUID()
    })
  ]);
  assert(!observed.error&&!inserted.error&&!corrected.error,"Escrituras concurrentes de gastos fallaron: "+[observed,inserted,corrected].map(result=>sanitizedError(result.error)).join(" "));
  const bulkSnapshot=observed.data.filter(row=>row.category==="CI Bulk Movements");
  assert(bulkSnapshot.length===1051&&new Set(bulkSnapshot.map(row=>row.id)).size===1051&&
    bulkSnapshot.reduce((sum,row)=>sum+Number(row.amount),0)===1051,
    "El mismo corte concurrente omitió, duplicó o cambió importes del lote de 1051 gastos.");
  const expenseRows=observed.data.filter(row=>row.category===csvCategory);
  const originalRow=expenseRows.find(row=>row.id===original.data);
  assert(new Set(expenseRows.map(row=>row.id)).size===expenseRows.length&&expenseRows.length<=2&&
    [1,3].includes(Number(originalRow?.amount))&&Number(originalRow.original_amount)===1&&
    expenseRows.every(row=>row.id===original.data||(row.id===inserted.data&&Number(row.amount)===2)),
    "La exportación no refleja un corte consistente ante inserción y corrección.");
  const finalExpenses=await loadExpenses();
  const updatedRows=finalExpenses.data?.filter(row=>row.category===csvCategory)??[];
  assert(!finalExpenses.error&&updatedRows.length===2&&
    updatedRows.reduce((sum,row)=>sum+Number(row.amount),0)===5,"No se conciliaron los gastos después de las escrituras.");
  const raceCashOpen=await owner.rpc("rpc_open_cash",{p_opening_amount:"0",p_idempotency_key:randomUUID()});
  assert(!raceCashOpen.error,"No se abrió caja para la cancelación durante exportación.");
  const raceExportSale=await owner.rpc("rpc_create_sale",{
    p_items:[{product_id:scenarioProduct.data,quantity:"1"},{product_id:cancelProduct.data,quantity:"1"}],
    p_payment_method:"transfer",p_idempotency_key:randomUUID()
  });
  assert(!raceExportSale.error,"No se creó la venta de dos partidas: "+sanitizedError(raceExportSale.error));
  const loadLines=()=>owner.rpc("rpc_report_export",{p_module:"sale-lines",p_from:reportToday,p_to:reportToday});
  const [observedLines,cancelledWhileExporting]=await Promise.all([
    loadLines(),owner.rpc("rpc_cancel_sale",{p_sale_id:raceExportSale.data,p_reason:"Cancelación durante CSV",p_idempotency_key:randomUUID()})
  ]);
  const linesForSale=report=>report.data?.filter(row=>row.sale_id===raceExportSale.data)??[];
  const lines=linesForSale(observedLines);
  assert(!observedLines.error&&!cancelledWhileExporting.error&&lines.length===2&&new Set(lines.map(row=>row.id)).size===2&&
    new Set(lines.map(row=>row.status)).size===1&&lines.reduce((sum,row)=>sum+Number(row.line_total),0)===30,
    "La exportación mezcló estados, omitió partidas o cambió el importe de la venta.");
  const newReport=await loadLines();
  assert(!newReport.error&&linesForSale(newReport).length===2&&linesForSale(newReport).every(row=>row.status==="cancelled"),
    "La descarga posterior no vio la cancelación.");
  const raceCashClose=await owner.rpc("rpc_close_cash",{p_session_id:raceCashOpen.data,p_counted_amount:"0",p_idempotency_key:randomUUID()});
  assert(!raceCashClose.error,"No se cerró la caja de la prueba de descarga.");
  process.stdout.write("Exportaciones concurrentes: inserción, corrección y cancelación conciliadas; 1051 gastos estables en el mismo corte.\n");

  const exportProduct=await owner.rpc("rpc_create_product",{
    p_sku:"CI-ACCEPT-EXPORT",p_name:"=2+2",p_category_id:"20000000-0000-4000-8000-000000000001",p_supplier_id:supplierId,
    p_unit:"pieza",p_unit_cost:"0",p_sale_price:"15",p_min_stock:"0",p_idempotency_key:randomUUID()
  });
  assert(!exportProduct.error&&exportProduct.data,"No se creó el producto ficticio de aceptación.");
  for(const cost of [2,4]){
    const purchase=await owner.rpc("rpc_receive_purchase_packages",{
      p_supplier_id:supplierId,p_items:[{product_id:exportProduct.data,purchase_unit:"Pieza",package_quantity:"1",units_per_purchase:"1",package_cost:String(cost)}],
      p_payment_method:"transfer",p_idempotency_key:randomUUID()
    });
    assert(!purchase.error,"Falló la compra ficticia para Insights.");
  }
  const previousMonth=new Date(Date.parse(reportToday.slice(0,7)+"-01T00:00:00Z")-86400000).toISOString().slice(0,7);
  const pastGoal=await owner.rpc("rpc_save_monthly_goal_once",{
    p_month:previousMonth+"-01",p_sales:2000,p_profit:200,p_margin:10,
    p_reason:"Fixture de aceptación de meta cerrada",p_request_key:randomUUID()
  });
  assert(!pastGoal.error,"No se pudo registrar la meta ficticia del mes cerrado.");
  const recent=await owner.from("sales").select("id").eq("cashier_id",ownerUser.id).limit(2);
  assert(!recent.error&&recent.data.length>0,"No hay tickets de prueba para validar el lote.");
  const ids=recent.data.map(row=>row.id);
  const combined=await owner.rpc("rpc_recent_sale_details",{p_sale_ids:ids});
  assert(!combined.error,"Lote autorizado: "+sanitizedError(combined.error));
  for(const id of ids){
    const individual=await owner.rpc("rpc_sale_items_for_current_user",{p_sale_id:id});
    assert(!individual.error&&combined.data[id].length===individual.data.length,"El lote omitió partidas de un ticket.");
    for(const row of individual.data)for(const [field,value] of Object.entries(row)){
      assert(combined.data[id].find(line=>line.sale_item_id===row.sale_item_id)?.[field]===value,"El lote cambió el detalle o sus importes.");
    }
  }
  const forbiddenBatch=await sellerA.rpc("rpc_recent_sale_details",{p_sale_ids:ids});
  assert(forbiddenBatch.error&&!forbiddenBatch.data,"Vendedor obtuvo detalles de otro cajero.");
  const anonymousBatch=await client(anonKey).rpc("rpc_recent_sale_details",{p_sale_ids:ids});
  assertExpectedFailure(anonymousBatch.error,"Anónimo obtuvo detalles de tickets.",{codes:["42501"],statuses:[401,403]});
  const oversized=await owner.rpc("rpc_recent_sale_details",{p_sale_ids:Array(11).fill(ids[0])});
  assertExpectedFailure(oversized.error,"Se aceptó un lote mayor al límite.",{codes:["22023"]});
  for(const account of [owner,admin,sellerA]){
    const page=await account.rpc("rpc_pos_catalog",{p_query:"TEST-PENCIL",p_page:100});
    assert(!page.error&&page.data.page===0&&page.data.total===1&&page.data.items[0].sku==="TEST-PENCIL",
      "Catálogo POS debe devolver el resultado exacto y corregir la página fuera de rango.");
    assert(!Object.hasOwn(page.data.items[0],"unit_cost"),"El catálogo POS expuso costo.");
  }
  const publicCatalog=await client(anonKey).rpc("rpc_pos_catalog");
  assertExpectedFailure(publicCatalog.error,"El catálogo POS fue visible al anónimo.",{codes:["42501"],statuses:[401,403]});
  // All calls use normal Auth bearer tokens and the public API of the isolated stack.
  const dateRange={p_from:reportToday,p_to:reportToday};
  const analyticRpcs=[
    ...["rpc_financial_summary","rpc_financial_dimensions","rpc_income_breakdown","rpc_executive_inventory",
      "rpc_commercial_analytics","rpc_commercial_analytics_v2","rpc_commercial_analytics_v3","rpc_commercial_analytics_v4","rpc_commercial_analytics_v5",
      "rpc_inventory_intelligence","rpc_inventory_intelligence_v2","rpc_inventory_export_batch","rpc_inventory_findings",
      "rpc_supplier_cost_insights","rpc_financial_flow_series","rpc_product_profit_export","rpc_commercial_export_comparison","rpc_financial_export_comparison"].map(name=>[name,dateRange]),
    ["rpc_inventory_movements",{...dateRange,p_product:pencilId,p_page:0}],
    ["rpc_inventory_valuation",{...dateRange,p_product:pencilId}],
    ["rpc_report_export",{p_module:"expenses",...dateRange,p_category:"CI Bulk Movements"}],
    ["rpc_goal_export",{p_month:"2099-05-01",p_findings:false}],
    ["rpc_recent_sale_details",{p_sale_ids:ids}],
  ];
  const analyticalViews=["export_sale_lines","export_purchase_lines","export_refund_lines","export_cancellation_totals",
    "monthly_goal_history","supply_parameter_history","financial_entry_history","financial_entries_effective","product_costs","service_cost_settings"];
  async function assertAnalyticsMatrix(account,label,allowed) {
    for(const [name,args] of analyticRpcs) {
      const result=await account.rpc(name,args);
      if(allowed)assert(!result.error,label+" denied "+name+": "+sanitizedError(result.error));
      else assertExpectedFailure(result.error,label+" obtained "+name,{codes:["42501"],statuses:[401,403],messagePatterns:name==="rpc_recent_sale_details"?[/Sale not found or not authorized/]:[]});
    }
    const mutations=[
      ["rpc_save_monthly_goal_once",{p_month:"2099-06-01",p_sales:20,p_profit:2,p_margin:10,p_reason:"Prueba matriz",p_request_key:randomUUID()}],
      ["rpc_save_supply_parameters",{p_product:pencilId,p_supplier:supplierId,p_lead:3,p_safety:2,p_reason:"Prueba matriz",p_key:randomUUID()}],
    ];
    for(const [name,args] of mutations) {
      const result=await account.rpc(name,args);
      if(allowed)assert(!result.error,label+" denied "+name+": "+sanitizedError(result.error));
      else assertExpectedFailure(result.error,label+" wrote "+name,{codes:["42501"],statuses:[401,403]});
    }
    for(const name of analyticalViews) {
      const result=await account.from(name).select("*").limit(1);
      if(allowed)assert(!result.error,label+" denied "+name+": "+sanitizedError(result.error));
      else assertNoRowsOrPermissionDenied(result,label+" obtained "+name);
    }
    process.stdout.write("Matriz analítica: "+label+" comprobado.\n");
  }
  await assertAnalyticsMatrix(owner,"propietario",true);
  await assertAnalyticsMatrix(admin,"administrador",true);
  await assertAnalyticsMatrix(sellerA,"vendedor",false);
  await assertAnalyticsMatrix(client(anonKey),"anónimo",false);
  const adminToken=(await admin.auth.getSession()).data.session?.access_token;
  assert(adminToken,"No hay JWT anterior a la desactivación.");
  const blockedAdmin=await owner.rpc("rpc_set_profile_active",{
    p_profile_id:adminUser.id,p_is_active:false,p_idempotency_key:randomUUID()
  });
  assert(!blockedAdmin.error,"No se pudo desactivar administrador de validación.");
  const staleAdmin=createClient(url,anonKey,{
    auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+adminToken}}
  });
  await assertAnalyticsMatrix(staleAdmin,"administrador desactivado con JWT anterior",false);
  await verifyRecovery({owner,seller:sellerA,anonymous:client(anonKey),inactive:staleAdmin,productId:pencilId,randomUUID,assert});
  const staleCatalog=await staleAdmin.rpc("rpc_pos_catalog");
  assertExpectedFailure(staleCatalog.error,"JWT anterior a desactivación leyó el catálogo POS.",{codes:["42501"],statuses:[401,403]});
  await assertAnalyticsMatrix(await signIn(adminUser),"cuenta inactiva con JWT nuevo",false);

}

run()
  .then(() => process.stdout.write("Supabase Auth/PostgREST/RPC integration checks passed.\n"))
  .catch((error) => {
    process.stderr.write(String(error?.stack || error) + "\n");
    process.exitCode = 1;
  });
