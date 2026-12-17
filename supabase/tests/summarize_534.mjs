import {readFile,writeFile} from "node:fs/promises";
const result={};
for(const build of ["reference","candidate"]){
  const {samples:rows,exports}=JSON.parse(await readFile("lab534/"+build+".json","utf8"));
  result[build]={};
  for(const cache of ["cold-browser","warm-browser"]){
    result[build][cache]={};
    for(const key of ["readyMs","searchMs","beforeRequestMs","requestMs","navigationMs","loadRequests","ttfbMs","jsTransferBytes","lcp","cls","interaction"]){
      const sorted=rows.filter(row=>row.cache===cache).map(row=>row[key]).filter(Number.isFinite).sort((a,b)=>a-b);
      if(sorted.length===0){result[build][cache][key]={samples:0};continue;}
      const quantile=p=>{
        const index=(sorted.length-1)*p;
        const lower=Math.floor(index),upper=Math.ceil(index);
        return Number((sorted[lower]+(index-lower)*(sorted[upper]-sorted[lower])).toFixed(3));
      };
      result[build][cache][key]={samples:sorted.length,median:quantile(.5),iqr:Number((quantile(.75)-quantile(.25)).toFixed(3))};
    }
  }
  result[build].exportSamples=exports;
  for(const lab of ["startup","write"]){
    result[build][lab]=JSON.parse(await readFile("lab534/"+build+"-"+lab+".json","utf8"));
  }
  result[build].serverRequests=Number(await readFile("lab534/"+build+"-server-requests.txt","utf8"));
  result[build].chunkBytes=Number(await readFile("lab534/"+build+"-chunk-bytes.txt","utf8"));
}
await writeFile("lab534/summary.json",JSON.stringify(result,null,2));
console.log("PROD534 "+JSON.stringify(result));
