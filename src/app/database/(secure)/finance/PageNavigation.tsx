"use client";
import Link from "next/link";
export function PageNavigation({pathname,param,page,pageSize,total,filters={}}:{pathname:string;param:string;page:number;pageSize:number;total:number;filters?:Record<string,string>}){
 const pages=Math.max(1,Math.ceil(total/pageSize));
 const href=(n:number)=>{const params=new URLSearchParams({...filters,[param]:String(n)});return `${pathname}?${params.toString()}`};
 const start=total===0?0:(page-1)*pageSize+1;
 const end=Math.min(page*pageSize,total);
 return <nav aria-label="Paginación de historial" className="flex flex-wrap items-center justify-between gap-3 border-t bg-white px-4 py-3 text-sm print:hidden">
  <span className="text-gray-600">Mostrando {start}–{end} de {total} · página {page} de {pages}</span>
  <div className="flex gap-2">
   <Link aria-disabled={page<=1} className={`rounded-lg border px-3 py-2 ${page<=1?"pointer-events-none opacity-40":"hover:bg-[#F7F8F4]"}`} href={href(Math.max(1,page-1))}>Anterior</Link>
   <Link aria-disabled={page>=pages} className={`rounded-lg border px-3 py-2 ${page>=pages?"pointer-events-none opacity-40":"hover:bg-[#F7F8F4]"}`} href={href(Math.min(pages,page+1))}>Siguiente</Link>
  </div>
 </nav>;
}
