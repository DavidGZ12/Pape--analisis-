// Canvas labels do not inherit the workspace theme or print styles.
export function watchChartInk(update:(ink:string,accent:string)=>void) {
  const root=document.documentElement;
  const print=window.matchMedia("print");
  const apply=()=>{
    const dark=root.dataset.theme==="dark"&&!print.matches;
    update(dark?"#E0EBE4":"#32453C",dark?"#71C49A":"#247A57");
  };
  const observer=new MutationObserver(apply);
  observer.observe(root,{attributes:true,attributeFilter:["data-theme"]});
  print.addEventListener("change",apply);
  apply();
  return ()=>{
    observer.disconnect();
    print.removeEventListener("change",apply);
  };
}
