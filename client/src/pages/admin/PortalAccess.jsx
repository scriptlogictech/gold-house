import {useEffect,useState} from "react";
import api from "../../services/crmApi";
import {useAuth} from "../../context/AuthContext";

const labels={pending:"Awaiting verification",verified:"Verified",create:"No password set",changed:"Mobile number changed"};
export default function PortalAccess({customer}){
  const {isAdmin}=useAuth();
  const [access,setAccess]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [editing,setEditing]=useState(false);
  const enabled=isAdmin && customer.status==="Active";
  const id=customer.mongoId;
  useEffect(()=>{
    if(!enabled)return;
    let live=true;
    api.get("/portal/access/"+id).then(({data})=>{if(live)setAccess(data);})
      .catch(e=>{if(live)setError(e.response?.data?.message||"Could not load login status. Reopen this profile.");});
    return()=>{live=false;};
  },[enabled,id]);
  if(!enabled)return null;
  const create=access?.state==="create";
  async function submit(event){
    event.preventDefault();
    const {password,confirm}=Object.fromEntries(new FormData(event.currentTarget));
    if(password!==confirm)return setError("Passwords do not match.");
    await save(false,password);
  }
  async function save(verify,password){
    const action=create?"create":"reset";
    const warning=verify?"Verify this customer's existing login? Their password will stay the same.":create?"Create a verified customer login?":"Replace the current password and sign out the customer?";
    if(!window.confirm(customer.name+" · "+access.mobile+"\n"+warning))return;
    setBusy(true);setError("");setNotice("");
    try{
      const {data}=await api.post("/portal/"+(verify?"verify":"password")+"/"+id,
        verify?{mobile:access.mobile}:{mobile:access.mobile,action,password});
      setAccess(data);setEditing(false);
      setNotice(verify?"Customer verified. They can refresh their profile.":"Login saved. The customer can sign in with their mobile number and password.");
    }catch(e){setError(e.response?.data?.message||"Update failed. Please try again.");}
    finally{setBusy(false);}
  }
  return <section style={{padding:"18px 24px",background:"#faf4eb",overflowWrap:"anywhere"}}>
    <h3>Customer login</h3>
    {access?<><p><strong>{labels[access.state]}</strong> · {access.mobile}</p>
      {notice&&<p role="status">{notice}</p>}
      {access.state==="pending"&&!editing&&<>
        <p>Check their identity and mobile ownership. Ask them to show this account signed in on their device. If they did not register it, reset the password instead.</p>
        <button type="button" disabled={busy} className="customers-primary-btn" onClick={()=>save(true)}>Verify customer</button>
      </>}
      {!editing?<button type="button" style={{display:"block",marginTop:12,textDecoration:"underline",cursor:"pointer"}} disabled={busy} onClick={()=>setEditing(true)}>{create?"Create login":"Reset password"}</button>:
      <form onSubmit={submit}>
        <p>Verify identity and mobile ownership first. Ask the customer to enter a private password.</p>
        {["password","confirm"].map(field=><label key={field} style={{display:"block",marginBlock:10}}>{field==="password"?"New password (10+ characters)":"Confirm password"}
          <input name={field} required minLength={10} maxLength={72} autoComplete="new-password" type="password" style={{display:"block",width:"100%",background:"white",padding:10,border:"1px solid #ccc"}}/></label>)}
        <button disabled={busy} className="customers-primary-btn">{create?"Create login":"Save new password"}</button>
        <button type="button" disabled={busy} className="customers-secondary-btn" onClick={()=>{setEditing(false);setError("");}}>Cancel</button>
      </form>}
    </>:!error&&<p>Checking login status…</p>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
