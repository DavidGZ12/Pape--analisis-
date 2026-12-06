"use client";
export function PrintButton(){return <button onClick={()=>{
 const cards=[...document.querySelectorAll<HTMLElement>("[data-cash-session]")];
 cards.forEach(card=>card.classList.add("print-hide"));
 const current=document.activeElement?.closest<HTMLElement>("[data-cash-session]");
 const target=current??cards.find(card=>card.querySelector(":focus"));
 if(target){target.classList.remove("print-hide");target.classList.add("print-target");}
 const cleanup=()=>{cards.forEach(card=>card.classList.remove("print-hide","print-target"));window.removeEventListener("afterprint",cleanup)};
 window.addEventListener("afterprint",cleanup,{once:true});window.print();setTimeout(cleanup,3000);
 }} className="rounded-lg border px-4 py-2 print:hidden" type="button">Imprimir corte</button>}
