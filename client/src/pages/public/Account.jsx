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
function SignIn({activate,register}){
  const creating=activate||register;
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const navigate=useNavigate();
  async function submit(e){
    e.preventDefault();
    const data=Object.fromEntries(new FormData(e.currentTarget));
    if(creating&&data.password!==data.confirm)return setError("Passwords do not match.");
    delete data.confirm;
    setBusy(true);setError("");
    try{
      await api.post(register?"/portal/register":activate?"/portal/activate":"/portal/login",data,{timeout:30000});
      navigate("/customer/profile",{replace:true});
    }catch(err){setError(message(err));}finally{setBusy(false);}
  }
  return <section className="ghc-login">
    <div className="ghc-art"><span>GOLD HOUSE DSS</span><h2>Your jewellery,<br/><em>your story.</em></h2></div>
    <form onSubmit={submit}>
      <small>CUSTOMER ACCOUNT</small>
      <h1>{register?"Create your account":activate?"Set up your account":"Welcome back"}</h1>
      <p>{register?"Save your favourite designs. The showroom verifies your details before unlocking private records.":activate?"Enter your mobile number and the one-time code from the showroom.":"Sign in to see your purchases, rewards and saved designs."}</p>
      {register&&<label>Full name<input name="name" autoComplete="name" maxLength={150} required/></label>}
      <label>Mobile number<input name="mobile" type="tel" inputMode="tel" maxLength={25} autoComplete={register?"tel":"username"} placeholder="10-digit Indian mobile number" required/></label>
      {register&&<label>Email (optional)<input name="email" type="email" autoComplete="email" maxLength={254}/></label>}
      {activate&&<label>Setup code<input name="setup" autoComplete="one-time-code" required/></label>}
      <label>{creating?"New password":"Password"}<input name="password" type="password" minLength={10} maxLength={72} placeholder={creating?"At least 10 characters":""} autoComplete={creating?"new-password":"current-password"} required/></label>
      {creating&&<label>Confirm password<input type="password" name="confirm" autoComplete="new-password" required/></label>}
      {error&&<p role="alert">{error}</p>}
      <button disabled={busy}>{busy?"Please wait…":register?"Create account":activate?"Activate account":"Sign in"}</button>
      <div className="ghc-links">
        {!register&&<Link to="/customer/register">New customer? Create an account</Link>}
        {!activate&&<Link to="/customer/activate">Have a showroom setup code?</Link>}
        {creating&&<Link to="/customer/login">Already registered? Sign in</Link>}
      </div>
      <p>Need a code or forgot your password? <Link to="/contact">Contact the showroom</Link>.</p>
    </form>
  </section>;
}
function Row({label,children}){
  return <div className="ghc-row"><span>{label}</span><strong>{children||"—"}</strong></div>;
}
export function Content({section,data}){
  const {profile:p,invoices,rewards,balance,membership:m,referrals,referralPoints,families,code}=data;
  if(data.pending && section!=="profile")return <p>Ask the showroom to verify your mobile number, then <Link to="/customer/activate">enter your setup code</Link> to unlock this section.</p>;
  switch(section){
    case "invoices":return invoices.length?invoices.map(inv=>
      <details key={inv._id}><summary>{date(inv.invoiceDate)} · {inv.invoiceNumber} · {money(inv.totalAmountPaise)} · {inv.status}</summary>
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
      </div></details>):<p>No invoices recorded yet.</p>;
    case "points":return <><div className="ghc-highlight"><small>AVAILABLE BALANCE</small><h2>{balance.toLocaleString("en-IN")} points</h2></div>
      {rewards.map(r=><Row key={r._id} label={date(r.date)+" · "+r.type}>{(r.type==="Redeemed"?"−":"+")+r.points}</Row>)}</>;
    case "membership":return m?<><div className="ghc-highlight"><small>{m.status}</small><h2>{m.plan}</h2></div>
      <Row label="Start date">{date(m.startDate)}</Row><Row label="Expiry date">{date(m.expiryDate)}</Row><Row label="Benefits">{m.benefits}</Row></>:<p>No membership is linked to this account.</p>;
    case "referrals":return <><div className="ghc-highlight"><small>YOUR REFERRAL CODE</small><h2>{code}</h2></div>
      <p>Ask a friend to give this code at the showroom. Only points posted to your reward account count towards your balance.</p>
      <Row label="Rewarded referral points">{String(referralPoints)}</Row>
      {referrals.map(r=><Row key={r._id} label={date(r.date)+" · "+r.status}>{r.status==="Rewarded"?r.points+" points":"—"}</Row>)}</>;
    case "family":return families.length?families.map(f=><section key={f.code}><h2>{f.name}</h2><Row label="Family code">{f.code}</Row><Row label="Your role">{f.role}</Row><Row label="Members">{f.count}</Row><Row label="Status">{f.status}</Row></section>):<p>No family group is linked to you yet.</p>;
    default:return <>{code&&<Row label="Customer ID">{code}</Row>}<Row label="Name">{p.name}</Row><Row label="Mobile">{p.phone}</Row><Row label="Email">{p.email}</Row><Row label="City">{p.city}</Row><Row label="Date of birth">{date(p.dateOfBirth)}</Row><p>To correct your details, <Link to="/contact">contact the showroom</Link>.</p></>;
  }
}
export default function Account(){
  const {section="profile"}=useParams();
  const navigate=useNavigate();
  const [data,setData]=useState(null);
  const [error,setError]=useState("");
  const activate=section==="activate";
  const register=section==="register";
  const auth=activate||register||section==="login";
  useEffect(()=>{
    if(auth)return;
    let active=true;
    async function load(){
      setData(null);setError("");
      try{
        const result=await api.get("/portal/me",{timeout:25000});
        if(active)setData(result.data);
      }catch(e){
        if(!active)return;
        if(e.response?.status===401)navigate("/customer/login",{replace:true});
        else setError(message(e));
      }
    }
    load();
    function check(){if(!document.querySelector(".ghc-print"))load();}
    window.addEventListener("focus",check);
    return()=>{active=false;window.removeEventListener("focus",check);};
  },[auth,navigate,section]);
  async function logout(){
    try{await api.post("/portal/logout",{});window.location.replace("/customer/login");}
    catch(e){setError(message(e));}
  }
  return <main className="ghc">
    <header><Link to="/"><ArrowLeft size={17}/> Gold House</Link><Link to="/collections">Collections</Link>
      {data&&!auth&&<button onClick={logout}><LogOut size={16}/> Sign out</button>}</header>
    {error&&<p role="alert">{error} <button onClick={()=>location.reload()}>Retry</button></p>}
    {auth?<SignIn key={section} activate={activate} register={register}/>:data?
      <div className="ghc-account">
        <aside><small>MY ACCOUNT</small><h2>{data.profile.name}</h2>
        <nav>{tabs.map(([id,title,Icon])=><Link key={id} aria-current={section===id?"page":undefined} to={id==="wishlist"?"/wishlist":"/customer/"+id}><Icon size={18}/>{title}</Link>)}</nav></aside>
        <article>{data.pending&&section==="profile"&&<p className="ghc-pending">Your profile and wishlist are ready. For purchase history and loyalty benefits, verify your number at the showroom. <Link to="/customer/activate">Enter setup code</Link></p>}<h1>{tabs.find(t=>t[0]===section)?.[1]||"Personal profile"}</h1><Content section={section} data={data}/></article>
      </div>:!error&&<p role="status">Opening your account…</p>}
  </main>;
}
