import {useEffect,useState} from "react";
import api from "../services/crmApi";
const KEY="goldhouse.wishlist.v1";
function read(){
  try{
    const data=JSON.parse(localStorage.getItem(KEY)||"[]");
    return Array.isArray(data)?data.filter(x=>typeof x?.slug==="string"):[];
  }catch{return [];}
}
export default function useWishlist(){
  const [items,setItems]=useState([]);
  const [code,setCode]=useState(null);
  const [ready,setReady]=useState(false);
  const [failed,setFailed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [guests,setGuests]=useState(read);
  useEffect(()=>{
    let active=true,revision=0;
    async function refresh(){
      const current=++revision;
      setReady(false);setFailed(false);setItems([]);
      try{
        const {data}=await api.get("/portal/session",{timeout:15000});
        if(!active||current!==revision)return;
        setCode(data.code);setGuests(read());setItems(data.code?data.items:read());setReady(true);
      }catch{if(active&&current===revision){setCode(null);setFailed(true);}}
    }
    refresh();
    window.addEventListener("focus",refresh);
    window.addEventListener("storage",refresh);
    return()=>{active=false;window.removeEventListener("focus",refresh);window.removeEventListener("storage",refresh);};
  },[]);
  async function change(slugs,save,merge=false){
    if(busy)return;
    setBusy(true);
    try{
      const {data}=await api.post("/portal/wishlist",{code,slugs,save});
      setItems(data.items);
      if(merge){
        const left=read().filter(p=>!data.items.some(x=>x.slug===p.slug));
        localStorage.setItem(KEY,JSON.stringify(left));setGuests(left);
      }
    }catch(e){window.alert(e.response?.data?.message||"Could not update your wishlist. Try again.");}
    finally{setBusy(false);}
  }
  function toggle(product){
    if(!ready)return window.alert("Please wait for your wishlist to load or refresh the page.");
    const saved=items.some(x=>x.slug===product.slug);
    if(code)return change([product.slug],!saved);
    const next=saved?items.filter(x=>x.slug!==product.slug):[...items,{slug:product.slug,name:product.name,category:product.category}];
    try{localStorage.setItem(KEY,JSON.stringify(next));setItems(next);}
    catch{window.alert("Storage unavailable. Sign in to save designs.");}
  }
  return {items,code,ready,failed,guests,busy,toggle,merge:()=>change(guests.slice(0,250).map(p=>p.slug),true,true),isSaved:slug=>items.some(x=>x.slug===slug)};
}
