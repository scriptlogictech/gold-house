import {useState} from "react";
import api from "../../services/crmApi";
import {useAuth} from "../../context/AuthContext";

export default function PortalInvite({customer}){
  const {isAdmin}=useAuth();
  const [invite,setInvite]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  if(!isAdmin || customer.status!=="Active") return null;
  async function issue(){
    if(!window.confirm("Verified "+customer.name+"’s identity and ownership of "+customer.mobile+"? Creating a setup code immediately cancels any existing customer password and session.")) return;
    setBusy(true);setError("");setInvite(null);
    try{setInvite((await api.post("/portal/invite/"+customer.mongoId,{})).data);}
    catch(e){setError(e.response?.data?.message||"Could not issue a setup code.");}
    finally{setBusy(false);}
  }
  return <section style={{padding:"18px 24px",background:"#faf4eb",overflowWrap:"anywhere"}}>
    <h3>Customer login</h3>
    <p>Check the customer’s identity and mobile number before sharing a code. A reset signs them out and requires a new password.</p>
    {invite?<div role="status"><p>Share privately with this customer only. Valid once for 24 hours.</p>
      <p>{window.location.origin}/customer/activate</p><p>Mobile number <b>{invite.mobile}</b></p>
      <p>Setup code <b>{invite.setup}</b></p></div>:
      <button type="button" className="customers-secondary-btn" disabled={busy} onClick={issue}>{busy?"Creating…":"Create / reset login"}</button>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
