import Jewel from "./Jewel";
import {Fragment,useState} from "react";
import {Link} from "react-router-dom";
import {ArrowUpRight,Copy,Share2,Heart,Receipt,Gift,Check,Users,Search} from "lucide-react";
import gold from "../../assets/gold-cat.webp";
import diamond from "../../assets/diamond-cat.webp";
import silver from "../../assets/silver cat.png";
const photos=[gold,diamond,silver];
const titles=["Gold","Diamond","Silver"];
export function Gallery(){
  const [slide,setSlide]=useState(0);
  return <div className="ghc-art">
    <Jewel kind="diamond"/>
    <img key={slide} src={photos[slide]} alt={titles[slide]+" jewellery"}/>
    <div><small>GOLD HOUSE DSS · 0{slide+1}</small>
      <h2>Your jewellery,<br/><em>your story.</em></h2>
      <div className="ghc-slides">{titles.map((label,i)=>
        <button type="button" aria-pressed={i===slide} key={label} onClick={()=>setSlide(i)}>{label}</button>)}</div>
    </div>
  </div>;
}
export function Welcome({data}){
  const {profile,pending,balance,invoices,membership}=data;
  return <>
    <section className="ghc-welcome">
      <div><small>GOLD HOUSE DSS</small><h2>Welcome, <em>{profile.name.split(" ")[0]}.</em></h2>
        <Link to="/collections">Explore collections <ArrowUpRight size={17}/></Link></div>
      <img src={diamond} alt=""/>
    </section>
    <div className="ghc-quick">
      {!pending&&<><Link to="/customer/points"><Gift/>Reward points<strong>{balance.toLocaleString("en-IN")}</strong></Link>
      <Link to="/customer/invoices"><Receipt/>Invoices<strong>{invoices.length}</strong></Link>
      <Link to="/customer/membership"><Users/>Membership<strong>{membership?.plan||"Details ↗"}</strong></Link></>}
      <Link to="/wishlist"><Heart/>Wishlist<strong>Saved designs ↗</strong></Link>
    </div>
  </>;
}
export function History({invoices,render}){
  const [q,setQ]=useState(""),[sort,setSort]=useState("latest"),[status,setStatus]=useState("");
  const filtered=invoices.filter(i=>(!status||i.status===status)&&
    [i.invoiceNumber,...i.lineItems.map(l=>[l.description,l.category,l.sku].join(" "))].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  if(sort==="oldest")filtered.reverse();
  if(sort==="highest")filtered.sort((a,b)=>b.totalAmountPaise-a.totalAmountPaise);
  return <>
    <div className="ghc-tools"><label><Search size={16}/><input aria-label="Search purchases" placeholder="Invoice number or item" value={q} onChange={e=>setQ(e.target.value)}/></label>
      <select aria-label="Invoice status" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>
        {[...new Set(invoices.map(i=>i.status))].map(s=><option key={s}>{s}</option>)}</select>
      <select aria-label="Sort invoices" value={sort} onChange={e=>setSort(e.target.value)}><option value="latest">Newest first</option><option value="oldest">Oldest first</option><option value="highest">Highest amount</option></select>
    </div>
    {filtered.length?filtered.map(item=><Fragment key={item._id||item.invoiceNumber}>{render(item)}</Fragment>):<p>No matching purchases. <button onClick={()=>{setQ("");setStatus("");}}>Clear filters</button></p>}
  </>;
}
export function Points({rows,render}){
  const [filter,setFilter]=useState("All");
  const selected=rows.filter(r=>filter==="All"||r.type===filter);
  return <>
    <div className="ghc-filter">{["All","Earned","Redeemed","Adjustment"].map(t=><button key={t} aria-pressed={filter===t} onClick={()=>setFilter(t)}>{t}</button>)}</div>
    {selected.length?selected.map(render):<p>No activity in this category.</p>}
  </>;
}
export function ShareCode({code}){
  const [state,setState]=useState("");
  async function copy(){
    try{await navigator.clipboard.writeText(code);setState("Copied");}
    catch{setState("Select the code above to copy it.");}
  }
  const text="Use my referral code "+code+" at Gold House DSS. "+globalThis.location?.origin+"/collections";
  return <div className="ghc-share">
    <button onClick={copy}>{state==="Copied"?<Check size={16}/>:<Copy size={16}/>} Copy code</button>
    <a target="_blank" rel="noopener noreferrer" href={"https://wa.me/?text="+encodeURIComponent(text)}><Share2 size={16}/> WhatsApp</a>
    <span role="status">{state}</span>
  </div>;
}
export function Benefits({plan}){
  const now=Date.now(),start=Date.parse(plan.startDate+"T00:00:00+05:30"),end=Date.parse(plan.expiryDate+"T23:59:59+05:30");
  const days=Math.ceil((end-now)/86400000);
  if(!Number.isFinite(days)||end<=start||plan.status!=="Active")return null;
  return <div className="ghc-duration">
    <progress max="100" value={Math.max(0,Math.min(100,100*(now-start)/(end-start)))} aria-label="Membership time elapsed"/>
    {now<start?"Upcoming membership":days>0?days+" day"+(days===1?"":"s")+" remaining":"Membership period ended"}
  </div>;
}
