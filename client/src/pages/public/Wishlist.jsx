import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {Heart,ArrowLeft,ArrowRight,Trash2} from "lucide-react";
import {getPublicProductBySlug} from "../../services/productService";
import useWishlist from "../../hooks/useWishlist";
import "./Collections.css";
import "./Wishlist.css";
export default function Wishlist(){
  const {items,toggle,code,ready,failed,busy,guests,merge}=useWishlist();
  const [rows,setRows]=useState([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [category,setCategory]=useState("");
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if(code){setRows(items);setLoading(false);setError("");return;}
    let active=true;
    setLoading(true);setError("");
    Promise.all(items.map(async item=>{
      try{return (await getPublicProductBySlug(item.slug)).data;}
      catch(e){if(e.response?.status===404)return {...item,unavailable:true};throw e;}
    })).then(data=>{if(active)setRows(data)}).catch(()=>{if(active)setError("Could not check current availability. Please retry.")}).finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[items,retry,code]);
  const categories=[...new Set(rows.map(item=>item.category).filter(Boolean))];
  const chosen=categories.includes(category)?category:"";
  const visible=chosen?rows.filter(item=>item.category===chosen):rows;
  return <main className="collections-page">
    <div className="collections-topbar">
      <Link className="collections-back" to="/collections"><ArrowLeft size={16}/> Browse collections</Link><Link to="/">GOLD HOUSE DSS</Link>
    </div>
    <section className="wishlist-heading"><Heart size={28}/><h1>Your <em>wishlist.</em></h1><p>{code?"Saved to your customer account.":"Guest designs are saved on this device."} <Link to="/login"><u>{code?"My account":"Sign in"}</u></Link></p></section>
    <section className="wishlist-body">
    {code && guests.length>0 && <button className="wishlist-save" disabled={busy} onClick={merge}>Import guest designs from this device</button>}
    {ready&&!loading&&!error&&categories.length>1&&<div className="wish-options">
      {["",...categories].map(c=><button type="button" key={c} aria-pressed={chosen===c} onClick={()=>setCategory(c)}>{c||"All designs"}</button>)}
      <span aria-live="polite">{visible.length} saved</span>
    </div>}
    {failed?<p role="alert">Could not load your wishlist. <button onClick={()=>window.location.reload()}>Retry</button></p>:!ready||loading?<p role="status">Loading saved designs…</p>:error?<p role="alert">{error} <button onClick={()=>setRetry(n=>n+1)}>Retry</button></p>:!items.length?<div className="collections-empty"><Heart size={30}/><h3>Nothing saved yet</h3><Link to="/collections">Explore jewellery <ArrowRight size={16}/></Link></div>:
      <div className="collections-product-grid wish-gallery">{visible.map(p=><article key={p.slug} className="collections-product-card">
       <Link to={p.unavailable?"/collections":"/products/"+p.slug} className="collections-product-image"><img src={p.images?.[0]||"/images/GH_logo_transparentx.png"} alt={p.name}/></Link>
       <div className="collections-product-info"><span className="collections-product-category">{p.category}</span><h3>{p.name}</h3>
       {p.unavailable?<p>This design is no longer listed.</p>:<Link className="collections-enquire-link" to={"/products/"+p.slug}>View design <ArrowRight size={16}/></Link>}
       <button disabled={busy} className="wishlist-save" onClick={()=>toggle(p)}><Trash2 size={15}/> Remove</button></div>
       </article>)}</div>}
    </section>
  </main>
}
