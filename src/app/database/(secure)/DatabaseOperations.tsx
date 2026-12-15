"use client";
import Decimal from "decimal.js";
import {posCatalogPage,type PosCatalogPage,type PosProduct} from "@/lib/supabase/pos-catalog";

import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent
} from "react";
import type { ActionState } from "@/lib/supabase/contracts";
import {
  closeCashAction,
  createSaleAction,
  openCashAction,
  receivePurchaseAction
} from "../auth-actions";
import { createServiceSaleAction } from "./sales/service-actions";

type Product = {
  id: string;
  sku: string;
  name: string;
  stock: number;
  sale_price: number;
  min_stock: number;
  category_id: string | null;
  image_url: string | null;
  is_favorite: boolean;
};
type Category = { id: string; name: string };
type Supplier = { id: string; name: string };
type CashSession = {
  id: string;
  opening_amount: number;
  opened_at: string;
};

const idle: ActionState = { status: "idle", message: "" };
const pendingCartKey="plb.supabase-test.pending.create-sale.cart";
const pendingSaleEvent = "plb-supabase-pending-sale";

function subscribePendingSale(callback: () => void) {
  window.addEventListener(pendingSaleEvent, callback);
  return () => window.removeEventListener(pendingSaleEvent, callback);
}

function getPendingSaleSnapshot() {
  return window.sessionStorage.getItem(pendingCartKey) || window.sessionStorage.getItem("plb.supabase-test.pending.create-sale.payload") || "";
}

function newKey() {
  return crypto.randomUUID();
}

function useIdempotencySubmit(name: string, state: ActionState) {
  const storageKey = "plb.supabase-test.pending." + name;
  const prepare = (event: FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    const formData = new FormData(form);
    formData.delete("idempotency_key");
    const signature=JSON.stringify(Array.from(formData.entries()).filter(([field])=>!field.startsWith("$ACTION")));
    const saved = sessionStorage.getItem(storageKey);
    const savedSignature = sessionStorage.getItem(storageKey + ".payload");
    const key =
      (savedSignature===signature||(name==="create-sale"&&savedSignature===formData.get("items"))) && saved && /^[0-9a-f-]{36}$/i.test(saved)
        ? saved
        : newKey();
    sessionStorage.setItem(storageKey, key);
    sessionStorage.setItem(storageKey + ".payload", signature);
    const input = form.elements.namedItem("idempotency_key");
    if (input instanceof HTMLInputElement) input.value = key;
  };
  useEffect(() => {
    if (state.status === "success") {
      sessionStorage.removeItem(storageKey);
      sessionStorage.removeItem(storageKey + ".payload");
      if(name==="create-sale")sessionStorage.removeItem(pendingCartKey);
      window.dispatchEvent(new Event(pendingSaleEvent));
    }
  }, [name, state, storageKey]);
  return prepare;
}

function Feedback({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={
        state.status === "error"
          ? "mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-900"
          : "mt-3 rounded-lg bg-[#e8f0e9] p-3 text-sm text-[#142B24]"
      }
    >
      {state.message}
    </p>
  );
}

function CashPanel({ session }: { session: CashSession | null }) {
  const [openState, openForm, opening] = useActionState(openCashAction, idle);
  const [closeState, closeForm, closing] = useActionState(closeCashAction, idle);
  const prepareOpen = useIdempotencySubmit("open-cash", openState);
  const prepareClose = useIdempotencySubmit("close-cash", closeState);
  return (
    <section className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
      <h2 className="font-display text-lg font-bold text-[#142B24]">Caja de esta sesión</h2>
      {session ? (
        <>
          <p className="mt-2 text-sm text-gray-600">
            Abierta {new Date(session.opened_at).toLocaleString("es-MX")} · Fondo inicial:{" "}
            {Number(session.opening_amount).toLocaleString("es-MX", {
              style: "currency",
              currency: "MXN"
            })}
          </p>
          <form
            action={closeForm}
            onSubmit={prepareClose}
            className="mt-4 flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="session_id" value={session.id} />
            <input type="hidden" name="idempotency_key" defaultValue="" />
            <label className="text-sm">
              Efectivo contado
              <input
                name="counted_amount"
                inputMode="decimal"
                required
                pattern="(?:0|[1-9][0-9]{0,11})(?:\\.[0-9]{1,2})?"
                className="mt-1 block rounded-lg border px-3 py-2"
              />
            </label>
            <button
              disabled={closing}
              className="rounded-lg border border-[#142B24] px-4 py-2 font-semibold text-[#142B24] disabled:opacity-50"
            >
              {closing ? "Cerrando..." : "Cerrar caja"}
            </button>
          </form>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-gray-600">
            Abre tu sesión para habilitar cobros en este entorno.
          </p>
          <form
            action={openForm}
            onSubmit={prepareOpen}
            className="mt-4 flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="idempotency_key" defaultValue="" />
            <label className="text-sm">
              Fondo inicial MXN
              <input
                name="opening_amount"
                inputMode="decimal"
                defaultValue="0.00"
                required
                pattern="(?:0|[1-9][0-9]{0,11})(?:\\.[0-9]{1,2})?"
                className="mt-1 block rounded-lg border px-3 py-2"
              />
            </label>
            <button
              disabled={opening}
              className="rounded-lg bg-[#247A57] px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {opening ? "Abriendo..." : "Abrir caja"}
            </button>
          </form>
        </>
      )}
      <Feedback state={openState} />
      <Feedback state={closeState} />
    </section>
  );
}

type CartItem={product_id:string;quantity:string;product:PosProduct|null};
const mxn=new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN"});

export function SalePanel({initialCatalog,categories,hasOpenCash}: {
  initialCatalog:PosCatalogPage|null;categories:Category[];hasOpenCash:boolean;
}) {
  const [edits,setEdits]=useState<Record<string,CartItem>>({});
  const [submitError,setSubmitError]=useState(false);
  const [payment,setPayment]=useState<string|null>(null);
  const blocked=useRef(false);
  const [revision,reload]=useState(0);
  const [state,action,pending]=useActionState(async(previous:ActionState,body:FormData)=>{
    try {
      const next=await createSaleAction(previous,body);
      if(next.status==="success"){
        setEdits({});
        reload(value=>value+1);
      }
      return next;
    } catch {
      return {status:"error",message:"No se recibió confirmación. Reintenta con el mismo carrito y método de pago."} satisfies ActionState;
    } finally {
      blocked.current=false;
    }
  },idle);
  const prepareSale=useIdempotencySubmit("create-sale",state);
  const savedPayload=useSyncExternalStore(subscribePendingSale,getPendingSaleSnapshot,()=>"");
  const saved=useMemo(()=>{
    try {
      const value=JSON.parse(savedPayload);
      const array=Array.isArray(value)?value:value.items;
      if(!Array.isArray(array))return {rows:{},payment:null};
      const rows:Record<string,CartItem>={};
      for(const row of array){
        if(row&&typeof row.product_id==="string"&&typeof row.quantity==="string"){
          rows[row.product_id]={product_id:row.product_id,quantity:row.quantity,product:row.product??null};
        }
      }
      return {rows,payment:!Array.isArray(value)&&["cash","card","transfer"].includes(value.payment)?String(value.payment):null};
    } catch {
      return {rows:{},payment:null};
    }
  },[savedPayload]);
  const selectedPayment=payment??saved.payment??"cash";
  const [query,setQuery]=useState("");
  const [category,setCategory]=useState("");
  const [favorites,setFavorites]=useState(false);
  const [page,setPage]=useState(0);
  const search=new URLSearchParams({query,favorites:favorites?"1":"0",page:String(page)});
  if(category)search.set("category",category);
  const searchKey=search.toString();
  const requestKey=searchKey+"#"+revision;
  const [loaded,setLoaded]=useState<{key:string;result:PosCatalogPage|null}|null>(()=>
    initialCatalog?{key:"query=&favorites=0&page=0#0",result:initialCatalog}:null);
  const loadedKey=loaded?.key;
  useEffect(()=>{
    if(loadedKey===requestKey)return;
    const controller=new AbortController();
    let deadline:ReturnType<typeof window.setTimeout>|undefined;
    const delay=window.setTimeout(async()=>{
      deadline=window.setTimeout(()=>{
        controller.abort();
        setLoaded({key:requestKey,result:null});
      },10000);
      try{
        const response=await fetch("/database/sales/catalog?"+searchKey,{
          signal:controller.signal,cache:"no-store",redirect:"error",
        });
        const data=response.ok?posCatalogPage.safeParse(await response.json()):null;
        if(!controller.signal.aborted)setLoaded({key:requestKey,result:data?.success?data.data:null});
      } catch {
        if(!controller.signal.aborted)setLoaded({key:requestKey,result:null});
      } finally {
        window.clearTimeout(deadline);
      }
    },220);
    return ()=>{window.clearTimeout(delay);window.clearTimeout(deadline);controller.abort();};
  },[requestKey,searchKey,loadedKey]);
  const loading=loaded?.key!==requestKey;
  const catalog=loading?null:loaded?.result??null;
  const names=useMemo(()=>new Map(categories.map(item=>[item.id,item.name])),[categories]);
  const cart={...saved.rows,...edits};
  const items=Object.values(cart).filter(row=>Number(row.quantity)>0);
  const payload=items.map(({product_id,quantity})=>({product_id,quantity}));
  const estimate=items.every(item=>item.product)
    ?items.reduce((sum,item)=>sum.plus(new Decimal(item.product!.sale_price).mul(item.quantity).toDecimalPlaces(2)),new Decimal(0))
    :null;
  const pageCount=Math.max(1,Math.ceil((catalog?.total??0)/30));
  return (
    <section className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
      <h2 className="font-display text-lg font-bold text-[#142B24]">Punto de venta · base de pruebas</h2>
      <p className="mt-1 text-sm text-gray-600">El servidor confirma precio, cantidades y stock antes del cobro.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_auto]">
        <input type="search" maxLength={120} value={query} onChange={event=>{setQuery(event.target.value);setPage(0);}} aria-label="Buscar productos para vender" placeholder="Buscar por nombre o SKU" className="rounded-lg border px-3 py-3" />
        <select value={category} onChange={event=>{setCategory(event.target.value);setPage(0);}} aria-label="Filtrar venta por categoría" className="rounded-lg border bg-white px-3 py-3"><option value="">Todas las categorías</option>{categories.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <button type="button" aria-pressed={favorites} onClick={()=>{setFavorites(value=>!value);setPage(0);}} className="rounded-lg border px-4 py-3 font-semibold">★ Favoritos</button>
      </div>
      {!hasOpenCash&&<p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Abre caja antes de confirmar ventas.</p>}
      <form action={action} onSubmit={event=>{
        if(blocked.current){event.preventDefault();return;}
        setSubmitError(false);
        try {
          prepareSale(event);
          sessionStorage.setItem(pendingCartKey,JSON.stringify({items,payment:selectedPayment}));
          blocked.current=true;
        }catch{
          event.preventDefault();
          setSubmitError(true);
        }
      }} className="mt-4">
        <input type="hidden" name="idempotency_key" defaultValue="" />
        <input type="hidden" name="items" value={JSON.stringify(payload)} />
        <div aria-busy={loading} className="divide-y">
          {loading&&<p role="status">Buscando artículos…</p>}
          {!loading&&!catalog&&<div className="py-3"><p role="alert">No se pudo consultar el catálogo. El carrito permanece disponible. Si tu sesión expiró, inicia sesión de nuevo.</p><button type="button" className="mt-2 rounded border px-3 py-2" onClick={()=>reload(value=>value+1)}>Reintentar búsqueda</button></div>}
          {catalog?.items.map(product=><label key={product.id} className="grid grid-cols-[minmax(0,1fr)_auto_4rem] items-center gap-3 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_8rem_6rem]">
            <span>
              <strong>{product.name}</strong>
              {product.image_url&&(
                // eslint-disable-next-line @next/next/no-img-element -- authorized catalog URLs can come from multiple hosts
                <img src={product.image_url} alt="" width={48} height={48} loading="lazy" decoding="async" className="mt-1 block h-12 w-12 rounded-md object-cover"/>
              )}
              {product.is_favorite&&<small className="ml-2">★ Favorito</small>}
              <small className="block text-gray-500">{product.sku} · stock {product.stock}{product.category_id?" · "+(names.get(product.category_id)??"Sin categoría"):""}</small>
            </span>
            <span className="text-right">{mxn.format(product.sale_price)}</span>
            <input type="number" min="0" max={product.stock} step="1" inputMode="numeric" aria-label={"Cantidad "+product.name} value={cart[product.id]?.quantity??""} disabled={pending} onChange={event=>{
              const quantity=event.target.value;
              setEdits(old=>({...old,[product.id]:{product_id:product.id,quantity,product}}));
            }} className="w-full rounded-lg border px-2 py-2"/>
          </label>)}
          {catalog?.total===0&&<p className="py-4 text-sm">No hay artículos que coincidan con estos filtros.</p>}
        </div>
        {catalog&&<p role="status">{catalog.total} artículos encontrados</p>}
        {catalog&&pageCount>1&&<nav aria-label="Páginas de artículos" className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" disabled={catalog.page===0} onClick={()=>setPage(catalog.page-1)} className="min-h-11 rounded border px-3">Anterior</button>
          <span>Página {catalog.page+1} de {pageCount}</span>
          <button type="button" disabled={catalog.page+1===pageCount} onClick={()=>setPage(catalog.page+1)} className="min-h-11 rounded border px-3">Siguiente</button>
        </nav>}
        <section aria-label="Carrito" className="mt-4 rounded-lg border p-3">
          <h3 className="font-semibold">Carrito</h3>
          {items.length===0&&<p>Carrito vacío.</p>}
          <ul className="divide-y">
            {items.map(item=><li key={item.product_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{item.product?.name??item.product_id} × {item.quantity}</span>
              <button type="button" disabled={pending} className="min-h-11 rounded border px-3" aria-label={"Quitar "+(item.product?.name??item.product_id)} onClick={()=>setEdits(old=>({...old,[item.product_id]:{...item,quantity:""}}))}>Quitar</button>
            </li>)}
          </ul>
          <p>Total estimado: {estimate===null?"Se confirmará en servidor":mxn.format(estimate.toNumber())}</p>
        </section>
        <label className="mt-3 block text-sm">Método de pago
          <select name="payment_method" value={selectedPayment} disabled={pending} onChange={event=>setPayment(event.target.value)} className="mt-1 block rounded-lg border bg-white px-3 py-2">
            <option value="cash">Efectivo</option>
            <option value="card">Tarjeta</option>
            <option value="transfer">Transferencia</option>
          </select>
        </label>
        <button disabled={!payload.length||!hasOpenCash||pending} className="mt-4 rounded-lg bg-[#142B24] px-5 py-3 font-semibold text-white disabled:opacity-50">{pending?"Confirmando en servidor...":"Confirmar venta"}</button>
        {submitError&&<p role="alert">Activa el almacenamiento de sesión para identificar reintentos antes de cobrar.</p>}
        <Feedback state={state}/>
      </form>
    </section>
  );
}

type Service = { id: string; sku: string; name: string; sale_price: number; is_active: boolean };

export function ServiceSalePanel({ services, hasOpenCash }: { services: Service[]; hasOpenCash: boolean }) {
  const [state, action, pending] = useActionState(createServiceSaleAction, idle);
  const prepare = useIdempotencySubmit("create-service-sale", state);
  const [serviceId, setServiceId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [payment, setPayment] = useState("cash");
  const service = services.find((item) => item.id === serviceId);
  return (
    <section className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
      <h2 className="font-display text-lg font-bold text-[#142B24]">Cobrar servicio sin inventario</h2>
      <p className="mt-1 text-sm text-gray-600">El precio vigente se valida en el servidor. Esta operación no crea movimientos de stock.</p>
      {!hasOpenCash && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Abre caja antes de confirmar cobros.</p>}
      {services.length ? <form action={action} onSubmit={prepare} className="mt-4 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="idempotency_key" defaultValue="" />
        <input type="hidden" name="items" value={JSON.stringify(service ? [{ service_id: service.id, quantity }] : [])} />
        <label className="text-sm">Servicio<select required value={serviceId} onChange={(event) => setServiceId(event.target.value)} className="mt-1 block w-full rounded-lg border bg-white px-3 py-2"><option value="">Seleccionar</option>{services.filter((item) => item.is_active).map((item) => <option key={item.id} value={item.id}>{item.name} · {item.sku}</option>)}</select></label>
        <label className="text-sm">Cantidad<input type="number" required min="0.001" max="99999999999.999" step="0.001" value={quantity} onChange={(event) => setQuantity(event.target.value)} className="mt-1 block w-full rounded-lg border px-3 py-2" /></label>
        <label className="text-sm">Método de pago<select name="payment_method" value={payment} onChange={(event) => setPayment(event.target.value)} className="mt-1 block w-full rounded-lg border bg-white px-3 py-2"><option value="cash">Efectivo</option><option value="card">Tarjeta</option><option value="transfer">Transferencia</option></select></label>
        <div className="self-end text-right text-sm font-semibold text-[#142B24]">{service ? "Precio unitario: " + Number(service.sale_price).toLocaleString("es-MX", { style: "currency", currency: "MXN" }) : "Selecciona un servicio"}</div>
        <button disabled={!service || !hasOpenCash || pending} className="rounded-lg bg-[#142B24] px-5 py-3 font-semibold text-white disabled:opacity-50">{pending ? "Confirmando..." : "Cobrar servicio"}</button>
        <Feedback state={state} />
      </form> : <p className="mt-3 text-sm text-gray-600">Administración aún no configuró servicios disponibles.</p>}
    </section>
  );
}

function PurchasePanel({ products, suppliers }: { products: Product[]; suppliers: Supplier[] }) {
  const [state, action, pending] = useActionState(receivePurchaseAction, idle);
  const preparePurchase = useIdempotencySubmit("receive-purchase", state);
  if (!suppliers.length) {
    return (
      <section className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
        <h2 className="font-display text-lg font-bold text-[#142B24]">Compras</h2>
        <p className="mt-2 text-sm text-gray-600">
          No hay proveedores en el proyecto de pruebas. Un administrador debe registrarlos antes de
          capturar compras.
        </p>
      </section>
    );
  }
  return (
    <section className="rounded-2xl border border-[#dfe6df] bg-white p-5 shadow-sm">
      <h2 className="font-display text-lg font-bold text-[#142B24]">Registrar compra</h2>
      <p className="mt-1 text-sm text-gray-600">
        Solo propietario y administrador. El costo promedio ponderado se calcula en la RPC.
      </p>
      <form action={action} onSubmit={preparePurchase} className="mt-4 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="idempotency_key" defaultValue="" />
        <label className="text-sm">
          Proveedor
          <select
            name="supplier_id"
            required
            className="mt-1 block w-full rounded-lg border bg-white px-3 py-2"
          >
            <option value="">Seleccionar</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Artículo
          <select
            name="product_id"
            required
            className="mt-1 block w-full rounded-lg border bg-white px-3 py-2"
          >
            <option value="">Seleccionar</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} · {product.sku}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Cantidad
          <input
            name="quantity"
            type="number"
            min="0.001"
            step="0.001"
            required
            className="mt-1 block w-full rounded-lg border px-3 py-2"
          />
        </label>
        <label className="text-sm">
          Costo unitario
          <input
            name="unit_cost"
            type="number"
            min="0"
            step="0.0001"
            required
            className="mt-1 block w-full rounded-lg border px-3 py-2"
          />
        </label>
        <label className="text-sm">
          Método de pago
          <select
            name="payment_method"
            className="mt-1 block w-full rounded-lg border bg-white px-3 py-2"
          >
            <option value="transfer">Transferencia</option>
            <option value="card">Tarjeta</option>
            <option value="cash">Efectivo</option>
          </select>
        </label>
        <button
          disabled={pending}
          className="self-end rounded-lg bg-[#247A57] px-4 py-2.5 font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Registrando..." : "Registrar compra"}
        </button>
      </form>
      <Feedback state={state} />
    </section>
  );
}

export function DatabaseOperations({
  role,
  products,
  suppliers,
  cashSession,
  initialCatalog,
  categories
}: {
  role: "owner" | "admin" | "seller";
  products: Product[];
  suppliers: Supplier[];
  cashSession: CashSession | null;
  initialCatalog: PosCatalogPage|null;
  categories: Category[];
}) {
  return (
    <div className="space-y-5">
      <CashPanel session={cashSession} />
      <SalePanel initialCatalog={initialCatalog} categories={categories} hasOpenCash={Boolean(cashSession)} />
      {role !== "seller" && <PurchasePanel products={products} suppliers={suppliers} />}
    </div>
  );
}
