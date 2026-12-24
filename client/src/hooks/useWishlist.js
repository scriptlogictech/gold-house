import {useEffect,useState} from "react";
const KEY="goldhouse.wishlist.v1";
function read(){
  try{const data=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(data)?data.filter(x=>typeof x.slug==="string"):[];}catch{return [];}
}
export default function useWishlist(){
  const [items,setItems]=useState(read);
  useEffect(()=>{
    const update=()=>setItems(read());
    window.addEventListener("goldhouse-wishlist",update);
    window.addEventListener("storage",update);
    return()=>{window.removeEventListener("goldhouse-wishlist",update);window.removeEventListener("storage",update);}
  },[]);
  function toggle(product){
    const current=read(), saved=current.some(x=>x.slug===product.slug);
    const next=saved?current.filter(x=>x.slug!==product.slug):[...current,{slug:product.slug,name:product.name,category:product.category}];
    try{localStorage.setItem(KEY,JSON.stringify(next));window.dispatchEvent(new Event("goldhouse-wishlist"));}catch{setItems(next);}
  }
  return {items,toggle,isSaved:slug=>items.some(x=>x.slug===slug)};
}
