import {useEffect,useRef} from "react";
export default function Jewel({kind}){
  const host=useRef(null);
  useEffect(()=>{
    const element=host.current;
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    let disposed=false,visible=false,scene,starting=false;
    function update(){
      const show=visible&&!document.hidden&&!reduce.matches;
      if(scene){scene.show(show);return;}
      if(!show||starting||navigator.connection?.saveData||!window.WebGL2RenderingContext)return;
      starting=true;
      import("./jewellery3d").then(({mount})=>{
        if(disposed)return;
        scene=mount(element,kind);
        if(scene)update();
      }).catch(()=>{element.hidden=true;});
    }
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update();});
    observer.observe(element);
    document.addEventListener("visibilitychange",update);
    reduce.addEventListener("change",update);
    return()=>{
      disposed=true;
      document.removeEventListener("visibilitychange",update);
      reduce.removeEventListener("change",update);
      observer.disconnect();
      scene?.dispose();
    };
  },[kind]);
  return <span ref={host} aria-hidden="true" className={"gh-jewel gh-jewel-"+kind}/>;
}
