import {useAuth} from "../../context/AuthContext";
import {Eye,EyeOff,ArrowUpRight} from "lucide-react";
import {Gallery,History,Points,ShareCode,Benefits,Welcome} from "./Features";
import {useState,useEffect} from "react";
import {Link,useNavigate,useParams} from "react-router-dom";
import {ArrowLeft,UserRound,Receipt,Gift,Crown,Users,Heart,Share2,LogOut,Printer} from "lucide-react";
import api from "../../services/crmApi";
import "./Account.css";

const tabs=[
  ["profile","Personal profile",UserRound],["invoices","Purchases & invoices",Receipt],
  ["points","Reward points",Gift],["membership","Membership",Crown],
  ["referrals","Referrals",Share2],["family","Family membership",Users],["wishlist","Saved wishlist",Heart]
];
const money=p=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(p/100);
const date=d=>d?new Date(d).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"}):"—";
const message=e=>e.response?.data?.message||"Unable to connect. Please try again.";
function SignIn({register}){
  const {login,user,loading}=useAuth();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [visible,setVisible]=useState(false);
  const [checking,setChecking]=useState(true);
  const navigate=useNavigate();
  useEffect(()=>{
    if(loading)return;
    if(user){navigate("/admin/dashboard",{replace:true});return;}
    let live=true;
    api.get("/portal/session",{timeout:10000}).then(({data})=>{
      if(live&&data.code)navigate("/customer/profile",{replace:true});
    }).catch(()=>{}).finally(()=>{if(live)setChecking(false);});
    return()=>{live=false;};
  },[user,loading,navigate]);
  async function submit(e){
    e.preventDefault();
    if(busy||checking||loading)return;
    const data=Object.fromEntries(new FormData(e.currentTarget));
    if(register&&data.password!==data.confirm)return setError("Passwords do not match.");
    delete data.confirm;
    setBusy(true);setError("");
    try{
      const result=register?(await api.post("/portal/register",data,{timeout:30000})).data:await login(data);
      navigate(result.role==="customer"?"/customer/profile":"/admin/dashboard",{replace:true});
    }catch(err){setError(err.response?.data?.message||err.message||"Please try again.");}
    finally{setBusy(false);}
  }
  return <section className="ghc-login">
    <Gallery/>
    <form onSubmit={submit}>
      <small>{register?"CUSTOMER REGISTRATION":"GOLD HOUSE DSS"}</small>
      <h1>{register?<>Create your <em>account.</em></>:<>Welcome <em>back.</em></>}</h1>
      <p>{register?"Save your favourites now. The showroom verifies your account for purchases and rewards.":"Customers, staff and admins can sign in here."}</p>
      {register?<><label>Full name<input name="name" autoComplete="name" maxLength={150} required/></label>
        <label>Mobile number<input name="mobile" type="tel" autoComplete="tel" maxLength={25} placeholder="10-digit Indian mobile number" required/></label>
        <label>Email (optional)<input name="email" type="email" autoComplete="email" maxLength={254}/></label></>:
        <label>Email or mobile number<input name="identifier" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Enter your email or mobile number" maxLength={254} required/></label>}
      <label htmlFor="gh-password">{register?"New password":"Password"}</label>
      <div className="ghc-secret"><input id="gh-password" name="password" type={visible?"text":"password"} minLength={register?10:undefined} maxLength={register?72:1024} placeholder={register?"At least 10 characters":"Enter your password"} autoComplete={register?"new-password":"current-password"} required/>
        <button type="button" aria-label={visible?"Hide password":"Show password"} aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>
      {register&&<label>Confirm password<input type={visible?"text":"password"} name="confirm" autoComplete="new-password" required/></label>}
      {error&&<p role="alert">{error}</p>}
      <button type="submit" disabled={busy||checking||loading}>{busy?"Please wait…":checking||loading?"Checking session…":register?"Create account":"Sign in"} <ArrowUpRight size={18}/></button>
      <div className="ghc-links">{register?<Link to="/login">Already registered? Sign in</Link>:<Link to="/customer/register">New customer? Create an account</Link>}</div>
      {!register&&<p>Forgot your password? <Link to="/contact">Contact the showroom</Link>.</p>}
    </form>
  </section>;
}
function Row({label,children}){
  return <div className="ghc-row"><span>{label}</span><strong>{children||"—"}</strong></div>;
}
export function Content({section,data}){
  const {profile:p,invoices,rewards,balance,membership:m,referrals,referralPoints,families,code}=data;
  switch(section){
    case "invoices":return invoices.length?<History invoices={invoices} render={inv=>
      <details key={inv._id||inv.invoiceNumber}><summary>{date(inv.invoiceDate)} · {inv.invoiceNumber} · {money(inv.totalAmountPaise)} · {inv.status}</summary>
      <div className="ghc-bill">
        <small>GOLD HOUSE DSS</small><h2>Invoice {inv.invoiceNumber}</h2>
        <p>{p.name} · {date(inv.invoiceDate)} · {inv.status}</p>
        {inv.lineItems.map((line,i)=><Row key={i} label={(line.description||line.sku||line.category||"Item")+" × "+line.quantity}>{money(line.amountPaise)}</Row>)}
        <Row label="Invoice total">{money(inv.totalAmountPaise)}</Row>
        <p>CRM invoice summary. Contact the showroom for the original tax invoice.</p>
        <button onClick={e=>{
          const item=e.currentTarget.closest("details");
          item.classList.add("ghc-print");window.print();item.classList.remove("ghc-print");
        }}><Printer size={17}/> Print / Save PDF</button>
      </div></details>}/>:<p>No invoices recorded yet. <Link to="/collections">Browse designs</Link></p>;
    case "points":return <><div className="ghc-highlight"><small>AVAILABLE BALANCE</small><h2>{balance.toLocaleString("en-IN")} points</h2></div>
      <Points rows={rewards} render={r=><Row key={r._id} label={date(r.date)+" · "+r.type}>{(r.type==="Redeemed"?"−":"+")+r.points}</Row>}/></>;
    case "membership":return m?<><div className="ghc-highlight gh-member"><small>{m.status}</small><h2>{m.plan}</h2></div>
      <Benefits plan={m}/><Row label="Start date">{date(m.startDate)}</Row><Row label="Expiry date">{date(m.expiryDate)}</Row><Row label="Benefits">{m.benefits}</Row></>:<p>No membership is linked to this account.</p>;
    case "referrals":return <><div className="ghc-highlight"><small>YOUR REFERRAL CODE</small><h2>{code}</h2></div>
      <ShareCode code={code}/><p>Ask a friend to give this code at the showroom. Only points posted to your reward account count towards your balance.</p>
      <Row label="Rewarded referral points">{String(referralPoints)}</Row>
      {referrals.map(r=><Row key={r._id} label={date(r.date)+" · "+r.status}>{r.status==="Rewarded"?r.points+" points":"—"}</Row>)}</>;
    case "family":return families.length?families.map(f=><details open={families.length===1} key={f.code}><summary>{f.name} · {f.count} {f.count===1?"member":"members"}</summary><Row label="Family code">{f.code}</Row><Row label="Your role">{f.role}</Row><Row label="Members">{f.count}</Row><Row label="Status">{f.status}</Row></details>):<p>No family group is linked to you yet.</p>;
    default:return <>{code&&<Row label="Customer ID">{code}</Row>}<Row label="Name">{p.name}</Row><Row label="Mobile">{p.phone}</Row><Row label="Email">{p.email}</Row><Row label="City">{p.city}</Row><Row label="Date of birth">{date(p.dateOfBirth)}</Row><p>To correct your details, <Link to="/contact">contact the showroom</Link>.</p></>;
  }
}
export default function Account({loginPage=false}){
  const {section="profile"}=useParams();
  const navigate=useNavigate();
  const [data,setData]=useState(null);
  const [error,setError]=useState("");
  const register=section==="register";
  const auth=register||loginPage;
  useEffect(()=>{
    if(auth||!data||section==="profile")return;
    const prefersLess=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("gh-section")?.scrollIntoView({block:"start",behavior:prefersLess?"instant":"smooth"});
  },[section,auth,Boolean(data)]);
  useEffect(()=>{
    if(auth)return;
    let active=true;
    async function load(){
      setError("");
      try{
        const result=await api.get("/portal/me",{timeout:25000});
        if(active)setData(result.data);
      }catch(e){
        if(!active)return;
        if(e.response?.status===401)navigate("/login",{replace:true});
        else setError(message(e));
      }
    }
    setData(null);load();
    function check(){if(!document.querySelector(".ghc-print"))load();}
    function sync(e){if(e.key==="gh.access"){setData(null);load();}}
    window.addEventListener("storage",sync);
    window.addEventListener("focus",check);
    return()=>{active=false;window.removeEventListener("storage",sync);window.removeEventListener("focus",check);};
  },[auth,navigate]);
  async function logout(){
    try{
      await api.post("/portal/logout",{});
      try{localStorage.setItem("gh.access",String(Date.now()));}catch{/* storage disabled */}
      window.location.replace("/login");
    }
    catch(e){setError(message(e));}
  }
  return <main className="ghc">
    {!auth&&<header><Link to="/"><ArrowLeft size={17}/> Gold House</Link><Link to="/collections">Collections</Link>
      {data&&!auth&&<button onClick={logout}><LogOut size={16}/> Sign out</button>}</header>}
    {error&&<p role="alert">{error} <button onClick={()=>location.reload()}>Retry</button></p>}
    {auth?<SignIn key={section} register={register}/>:data?
      <div className="ghc-dashboard">
        <Welcome data={data}/>
        <div className="ghc-account">
        <aside><small>MY ACCOUNT</small>
        <nav>{tabs.map(([id,title,Icon])=><Link key={id} aria-current={section===id?"page":undefined} to={id==="wishlist"?"/wishlist":"/customer/"+id}><Icon size={18}/>{title}</Link>)}</nav></aside>
        <article id="gh-section" key={section}>
          {data.pending&&<div className="ghc-pending">
            <strong>Waiting for showroom approval</strong>
            <p>Your profile and wishlist are ready. Ask the showroom to verify your account for purchases and rewards. Your password stays the same.</p>
            <button onClick={()=>window.location.reload()}>Check approval status</button>
          </div>}
          <h1>{tabs.find(t=>t[0]===section)?.[1]||"Personal profile"}</h1>{(!data.pending||section==="profile")&&<Content section={section} data={data}/>}</article>
      </div></div>:!error&&<p role="status">Opening your account…</p>}
  </main>;
}
