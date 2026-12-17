export type Product={id:string;sku:string;name:string;category:string;barcode:string;image:string;stock:number;cost:string;price:string;minimum:number;favorite:boolean};
export type Sale={id:string;date:string;items:{productId:string;name:string;quantity:number;price:string;cost:string}[];total:string;payment:string;status:"paid"|"cancelled";sessionId?:string};
export type Purchase={id:string;date:string;productId:string;qty:number;unitCost:string;total:string};
export type StockMovement={id:string;date:string;productId:string;productName:string;kind:"purchase"|"sale"|"cancellation"|"adjustment";quantity:number;reference:string};
export type Entry={id:string;date:string;kind:"income"|"expense"|"capital"|"withdrawal"|"investment";category:string;description:string;amount:string;payment?:string;};
export type CashCloseSnapshot={openingFloat:string;cashInflows:string;cashOutflows:string;expectedCash:string;countedCash:string;difference:string;closedAt:string;closedBy:string};
