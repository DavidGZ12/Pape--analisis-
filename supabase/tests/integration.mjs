import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const serviceKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const jwtSecret = process.env.SUPABASE_TEST_JWT_SECRET;
const pencilId = "30000000-0000-4000-8000-000000000001";
const purchaseProductId = "30000000-0000-4000-8000-000000000002";
const supplierId = "10000000-0000-4000-8000-000000000001";

function assert(condition, message) {
  if (!condition) throw new Error(message);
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
  const email = label + "-" + randomUUID() + "@example.test";
  const password = "PLB-Test-Only-" + randomUUID() + "!";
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
  assert(url && anonKey && serviceKey && jwtSecret, "Faltan variables del Supabase local aislado.");
  const root = client(serviceKey);
  const ownerUser = await createTestUser(root, "owner");
  const adminUser = await createTestUser(root, "admin");
  const sellerAUser = await createTestUser(root, "seller-a");
  const sellerBUser = await createTestUser(root, "seller-b");

  const anonymousBootstrap = await client(anonKey).rpc("bootstrap_first_owner", {
    target_user: ownerUser.id
  });
  assert(Boolean(anonymousBootstrap.error), "Un usuario anónimo pudo invocar el bootstrap.");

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
  assert(Boolean(secondOwnerError), "El bootstrap permitió crear un segundo propietario.");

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
  assert(Boolean(escalationError), "Un administrador pudo elevar una cuenta a propietario.");
  const adminBootstrap = await admin.rpc("bootstrap_first_owner", {
    target_user: adminUser.id
  });
  assert(Boolean(adminBootstrap.error), "Un administrador pudo invocar el bootstrap.");

  const { data: signupData, error: signupError } = await client(anonKey).auth.signUp({
    email: "public-signup-" + randomUUID() + "@example.test",
    password: "PLB-Test-Only-Disabled!"
  });
  assert(Boolean(signupError) || !signupData.user, "El registro público quedó habilitado.");

  // Admin registers a purchase through the RPC; PostgreSQL calculates inventory cost.
  const { error: purchaseError } = await admin.rpc("rpc_receive_purchase", {
    p_supplier_id: supplierId,
    p_items: [{ product_id: purchaseProductId, quantity: "100", unit_cost: "10" }],
    p_payment_method: "transfer",
    p_idempotency_key: randomUUID()
  });
  assert(!purchaseError, "La compra de administrador no se completó.");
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
  assert(Boolean(sellerBootstrap.error), "Un vendedor pudo invocar el bootstrap.");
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
  assert(Boolean(sellerEscalationError), "El vendedor pudo elevar su rol.");

  const unauthenticated = await client(anonKey).from("products").select("id").eq("id", pencilId);
  assert(
    Boolean(unauthenticated.error) || (Array.isArray(unauthenticated.data) && unauthenticated.data.length === 0),
    "El acceso anónimo obtuvo productos."
  );
  const unauthenticatedRpc = await client(anonKey).rpc("rpc_create_sale", {
    p_items: [{ product_id: pencilId, quantity: "1" }],
    p_payment_method: "cash",
    p_idempotency_key: randomUUID()
  });
  assert(Boolean(unauthenticatedRpc.error), "Una sesión anónima pudo llamar al RPC de venta.");

  const openAKey = randomUUID();
  const openBKey = randomUUID();
  const [openA, openB] = await Promise.all([
    sellerA.rpc("rpc_open_cash", { p_opening_amount: "100", p_idempotency_key: openAKey }),
    sellerB.rpc("rpc_open_cash", { p_opening_amount: "100", p_idempotency_key: openBKey })
  ]);
  assert(!openA.error && !openB.error, "Los vendedores no pudieron abrir cajas independientes.");
  const sessionBySeller = { [sellerAUser.id]: openA.data, [sellerBUser.id]: openB.data };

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
  const { data: snapshotBefore } = await admin
    .from("cash_sessions")
    .select("close_snapshot")
    .eq("id", originalSessionId)
    .single();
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
  const { data: snapshotAfter } = await admin
    .from("cash_sessions")
    .select("close_snapshot")
    .eq("id", originalSessionId)
    .single();
  assert(
    JSON.stringify(snapshotBefore?.close_snapshot) ===
      JSON.stringify(snapshotAfter?.close_snapshot),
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
  assert(Boolean(expiredRead.error), "PostgREST aceptó un JWT expirado.");
}

run()
  .then(() => process.stdout.write("Supabase Auth/PostgREST/RPC integration checks passed.\n"))
  .catch((error) => {
    process.stderr.write(String(error?.stack || error) + "\n");
    process.exitCode = 1;
  });
