import {useEffect} from "react";
const tiltable=".ed-collection-card,.ed-design-photo,.about-collection-card,.collections-product-image,.pd-main-image,.gh-member";
const reveal=".ed-section-heading,.ed-story,.ed-experience-card,.about-value-card,.about-collection-card,.collections-product-card,.ed-design-card,.ed-contact,.gh-contact-hero-visual,.about-hero-visual";
export default function PublicMotion(){
  useEffect(()=>{
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop=()=>{};
    function start(){
      stop();
      if(media.matches)return;
      let current,frame,px,py;
      const reset=()=>{
        cancelAnimationFrame(frame);
        if(!current)return;
        current.classList.remove("gh-tilting");
        for(const p of ["--rx","--ry","--shine"])current.style.removeProperty(p);
        current=null;
      };
      function pointer(e){
        const target=e.pointerType==="mouse" && e.target.closest?.(tiltable);
        if(current&&target!==current)reset();
        if(!target)return;
        current=target;px=e.clientX;py=e.clientY;
        if(frame)cancelAnimationFrame(frame);
        frame=requestAnimationFrame(()=>{
          const box=current.getBoundingClientRect(),x=(px-box.left)/box.width,y=(py-box.top)/box.height;
          const range=current.matches(".gh-member")?14:7;
          current.style.setProperty("--rx",((.5-y)*range)+"deg");
          current.style.setProperty("--ry",((x-.5)*range)+"deg");
          current.style.setProperty("--shine",(x*100)+"%");
          current.classList.add("gh-tilting");
        });
      }
      const io=new IntersectionObserver(entries=>entries.forEach(entry=>{
        if(!entry.isIntersecting)return;
        const el=entry.target;
        io.unobserve(el);
        if(el.animate)el.animate([{opacity:.35,translate:"0 17px"},{opacity:1,translate:"0 0"}],{duration:520,easing:"cubic-bezier(.19,.72,.24,1)"});
      }),{threshold:.08});
      const watch=node=>{
        if(node.nodeType!==1)return;
        if(node.matches(reveal))io.observe(node);
        node.querySelectorAll(reveal).forEach(el=>io.observe(el));
      };
      watch(document.body);
      const mo=new MutationObserver(list=>list.forEach(change=>change.addedNodes.forEach(watch)));
      mo.observe(document.getElementById("root"),{childList:true,subtree:true});
      function onScroll(){if(current&&!current.matches(":hover"))reset();}
      document.addEventListener("pointerover",pointer,{passive:true});
      document.addEventListener("pointermove",pointer,{passive:true});
      document.addEventListener("pointerleave",reset);
      window.addEventListener("scroll",onScroll,{passive:true});
      stop=()=>{
        reset();mo.disconnect();io.disconnect();
        document.removeEventListener("pointermove",pointer);document.removeEventListener("pointerover",pointer);
        document.removeEventListener("pointerleave",reset);
        window.removeEventListener("scroll",onScroll);
      };
    }
    start();media.addEventListener("change",start);
    return()=>{stop();media.removeEventListener("change",start);};
  },[]);
  return null;
}
