export function reportPeriods(today:string) {
  const week=new Date(today+"T00:00:00Z");
  week.setUTCDate(week.getUTCDate()-((week.getUTCDay()+6)%7));
  const year=today.slice(0,4);
  const quarterMonth=String(1+3*Math.floor((Number(today.slice(5,7))-1)/3)).padStart(2,"0");
  return [["Hoy",today],["Semana",week.toISOString().slice(0,10)],["Mes",today.slice(0,8)+"01"],
    ["Trimestre",year+"-"+quarterMonth+"-01"],["Año",year+"-01-01"]] as const;
}
