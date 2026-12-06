import Decimal from "decimal.js";
Decimal.set({precision:40,rounding:Decimal.ROUND_HALF_UP});
const LIMIT=new Decimal("999999999999.99");
export function serviceProfitability(priceInput:Decimal.Value,costInput:Decimal.Value|null){
 const price=new Decimal(priceInput);if(!price.isFinite()||price.lt(0)||price.gt(LIMIT))throw new Error("Precio fuera de límites");
 if(costInput===null)return{costKnown:false,unitProfit:null as string|null,grossMarginPct:null as string|null};
 const cost=new Decimal(costInput);if(!cost.isFinite()||cost.lt(0)||cost.gt("9999999999.9999"))throw new Error("Costo fuera de límites");
 const profit=price.minus(cost).toDecimalPlaces(2,Decimal.ROUND_HALF_UP);
 const margin=price.isZero()?null:profit.div(price).mul(100).toDecimalPlaces(2,Decimal.ROUND_HALF_UP);
 return{costKnown:true,unitProfit:profit.toFixed(2),grossMarginPct:margin?.toFixed(2)??null};
}
export function financialAcceptance(input:{contribution:Decimal.Value;inventoryPurchase:Decimal.Value;sales:Decimal.Value;cogs:Decimal.Value;operatingExpense:Decimal.Value;ownerWithdrawal:Decimal.Value;equipment:Decimal.Value}){
 const values=Object.values(input).map(v=>new Decimal(v));
 if(values.some(v=>!v.isFinite()||v.lt(0)||v.gt(LIMIT)))throw new Error("Importe financiero inválido");
 const[contribution,inventoryPurchase,sales,cogs,operatingExpense,ownerWithdrawal,equipment]=values;
 const gross=sales.minus(cogs).toDecimalPlaces(2,Decimal.ROUND_HALF_UP);
 const net=gross.minus(operatingExpense).toDecimalPlaces(2,Decimal.ROUND_HALF_UP);
 const cash=contribution.minus(inventoryPurchase).plus(sales).minus(operatingExpense).minus(ownerWithdrawal).minus(equipment).toDecimalPlaces(2,Decimal.ROUND_HALF_UP);
 return{grossProfit:gross.toFixed(2),administrativeNet:net.toFixed(2),netCashFlow:cash.toFixed(2)};
}
