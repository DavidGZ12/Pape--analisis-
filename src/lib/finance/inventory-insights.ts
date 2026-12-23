import Decimal from "decimal.js";

type ProductSignals={
  profit:string;
  margin_pct:string|null;
  coverage_days:string|null;
  immobilized:string|null;
  replenishment:string;
};
export function inventoryInsights(row:ProductSignals,marginTarget:string) {
  const profit=new Decimal(row.profit);
  const findings=[];
  if(profit.lt(0))findings.push({
    title:"Pérdida bruta",priority:"Alta",value:profit.toFixed(2)+" MXN",
    formula:"Ingreso neto menos costo directo histórico",action:"Revisar precio, descuentos y costo de compra.",
  });
  if(row.margin_pct!==null&&profit.gte(0)&&new Decimal(row.margin_pct).lt(marginTarget))findings.push({
    title:"Margen inferior a la meta",priority:"Media",value:row.margin_pct+"% frente a "+marginTarget+"%",
    formula:"Utilidad bruta dividida entre ingreso neto",action:"Evaluar precio y costo directo del SKU.",
  });
  if(row.immobilized!==null&&new Decimal(row.immobilized).gt(0))findings.push({
    title:"Capital inmovilizado",priority:"Media",value:row.immobilized+" MXN a costo actual",
    formula:"Stock por costo promedio de productos sin movimientos",action:"Revisar devoluciones a proveedor o promociones.",
  });
  if(new Decimal(row.replenishment).gt(0))findings.push({
    title:"Reposición al mínimo",priority:"Alta",value:row.replenishment+" unidades",
    formula:"Máximo de cero y stock mínimo menos stock actual",action:"Validar existencias y plazo del proveedor antes de comprar.",
  });
  if(row.coverage_days!==null&&new Decimal(row.coverage_days).gt(90))findings.push({
    title:"Cobertura superior a 90 días",priority:"Media",value:row.coverage_days+" días",
    formula:"Stock actual entre salidas brutas promedio por día",action:"Revisar ritmo de salida antes de reponer.",
  });
  return findings;
}
