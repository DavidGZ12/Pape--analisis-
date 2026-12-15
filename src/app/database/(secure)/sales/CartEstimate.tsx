"use client";

import Decimal from "decimal.js";

type Line={quantity:string;product:{sale_price:number}|null};
const currency=new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN"});

export default function CartEstimate({items}:{items:Line[]}) {
  if(items.some(item=>!item.product))return <p>Total estimado: Se confirmará en servidor</p>;
  const total=items.reduce((sum,line)=>sum.plus(
    new Decimal(line.product!.sale_price).mul(line.quantity).toDecimalPlaces(2)
  ),new Decimal(0));
  return <p>Total estimado: {currency.format(total.toNumber())}</p>;
}
