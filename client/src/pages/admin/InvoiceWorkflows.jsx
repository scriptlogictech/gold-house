import {useEffect,useRef,useState} from "react";
import api from "../../services/crmApi";
import {errorMessage} from "../../services/crmRecords";
import {useAuth} from "../../context/AuthContext";
import {X} from "lucide-react";
const currency=paise=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format((Number(paise)||0)/100);
const dateToday=()=>new Date().toISOString().slice(0,10);
const newKey=()=>globalThis.crypto?.randomUUID?.()||"request-"+Date.now()+"-"+Math.random().toString(36).slice(2);
const methods=["cash","upi","card","bank_transfer","other"];
const initial={customerId:"",invoiceNumber:"",invoiceDate:dateToday(),totalAmount:"",eligibleAmount:"",description:""};
export function InvoiceImport({customers,onClose,onComplete}){
  const [mode,setMode]=useState("manual"),[source,setSource]=useState("manual"),[form,setForm]=useState(initial);
  const [fileName,setFileName]=useState(""),[json,setJson]=useState(""),[preview,setPreview]=useState(null);
  const [error,setError]=useState(""),[busy,setBusy]=useState(false);
  const field=(k,v)=>{setForm(p=>({...p,[k]:v}));setPreview(null);};
  const previewImport=async e=>{
    e.preventDefault();if(busy)return;setBusy(true);setError("");
    try{
      const invoices=mode==="manual"?[{invoiceNumber:form.invoiceNumber,customerId:form.customerId,invoiceDate:form.invoiceDate,totalAmount:form.totalAmount,eligibleAmount:form.eligibleAmount||form.totalAmount,lineItems:form.description?[{description:form.description,quantity:1,unitPrice:form.totalAmount,amount:form.totalAmount}]:[]}]:JSON.parse(json);
      if(!Array.isArray(invoices))throw new Error("JSON must contain an array of invoices.");
      const {data}=await api.post("/invoices/import/preview",{source,fileName,invoices});setPreview(data.data);
    }catch(e){setError(errorMessage(e));}
    finally{setBusy(false);}
  };
  const confirm=async()=>{
    if(busy||!preview?.validRows)return;setBusy(true);setError("");
    try{await api.post("/invoices/import/"+preview.jobId+"/confirm");await onComplete();onClose();}
    catch(e){setError(errorMessage(e));}
    finally{setBusy(false);}
  };
  return <div className="invoices-modal-backdrop"><section className="invoices-modal" role="dialog" aria-modal="true" aria-label="Add or import invoices">
    <div className="invoices-modal-header"><div><h2>Add invoices</h2><p>Preview and validate before saving.</p></div><button className="invoices-close-btn" disabled={busy} onClick={onClose} aria-label="Close"><X/></button></div>
    <div className="invoice-workflow">
      <form onSubmit={previewImport}>
        <div className="invoice-workflow-grid">
          <label>Input method<select value={mode} onChange={e=>{setMode(e.target.value);setSource(e.target.value==="manual"?"manual":"billing");setPreview(null)}}><option value="manual">Manual invoice</option><option value="json">JSON import</option></select></label>
          <label>Billing source<input required maxLength={100} value={source} onChange={e=>{setSource(e.target.value);setPreview(null)}}/></label>
          {mode==="manual"?<>
            <label>Customer<select required value={form.customerId} onChange={e=>field("customerId",e.target.value)}><option value="">Choose a customer</option>{customers.filter(c=>c.status!=="inactive").map(c=><option key={c._id} value={c._id}>{c.name} · {c.phone}</option>)}</select></label>
            <label>Invoice number<input required maxLength={100} value={form.invoiceNumber} onChange={e=>field("invoiceNumber",e.target.value)}/></label>
            <label>Invoice date<input type="date" required max={dateToday()} value={form.invoiceDate} onChange={e=>field("invoiceDate",e.target.value)}/></label>
            <label>Total (₹)<input type="number" required min="0" step=".01" value={form.totalAmount} onChange={e=>field("totalAmount",e.target.value)}/></label>
            <label>Eligible amount (₹, optional)<input type="number" min="0" step=".01" value={form.eligibleAmount} onChange={e=>field("eligibleAmount",e.target.value)}/></label>
            <label>Item description<input maxLength={300} value={form.description} onChange={e=>field("description",e.target.value)}/></label>
          </>:<label className="invoice-full">JSON invoices
            <input type="file" accept=".json,application/json" onChange={async e=>{const f=e.target.files?.[0];if(f){if(f.size>900000){setError("File too large. Split the import into smaller files.");return;}setFileName(f.name);setJson(await f.text());setPreview(null);}}}/>
            <textarea rows={6} value={json} required onChange={e=>{setJson(e.target.value);setPreview(null)}} placeholder={'[{"invoiceNumber":"INV-001","customerPhone":"9876543210","invoiceDate":"2026-01-01","totalAmount":1000}]'}/>
            <small>Provide an array with invoiceNumber, customerId or customerPhone, invoiceDate and totalAmount in rupees.</small>
          </label>}
        </div>
        <button className="invoices-outline-btn" disabled={busy} type="submit">{busy?"Working…":"Preview"}</button>
      </form>
      {error&&<p role="alert" className="invoice-workflow-error">{error}</p>}
      {preview&&<div className="invoice-workflow-result"><strong>{preview.validRows} valid · {preview.rejectedRows} rejected · {preview.duplicateRows} duplicates</strong>
        {preview.errors?.length>0&&<ul>{preview.errors.map((e,i)=><li key={i}>Row {e.row}: {e.message}</li>)}</ul>}
        <button type="button" className="invoices-outline-btn" disabled={busy||!preview.validRows} onClick={confirm}>Confirm {preview.validRows} valid invoices</button>
      </div>}
    </div>
  </section></div>
}
export function InvoiceFinance({invoice,onChanged}){
  const {isAdmin}=useAuth();
  const id=invoice._id||invoice.id;
  const [ledger,setLedger]=useState([]),[summary,setSummary]=useState(null),[returns,setReturns]=useState([]);
  const [error,setError]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [action,setAction]=useState(""),[form,setForm]=useState({amount:"",method:"cash",reason:"",originalPaymentId:"",refundCategory:"merchandise_return",transactionReference:""});
  const key=useRef(newKey());
  const load=async()=>{
    setLoading(true);setError("");
    try{const [p,r]=await Promise.all([api.get("/invoices/"+id+"/payments"),api.get("/invoices/"+id+"/returns")]);setLedger(p.data.data);setSummary(p.data.summary);setReturns(r.data.data);}
    catch(e){setError(errorMessage(e));}finally{setLoading(false);}
  };
  useEffect(()=>{load()},[id,invoice.status]);
  const choose=a=>{setAction(a);setError("");key.current=newKey();setForm({amount:"",method:"cash",reason:"",originalPaymentId:"",refundCategory:"merchandise_return",transactionReference:""});};
  const update=(field,value)=>setForm(p=>({...p,[field]:value}));
  const submit=async(e)=>{e.preventDefault();if(busy)return;setBusy(true);setError("");
    try{
      await api.post("/invoices/"+id+"/"+action,form,{headers:{"Idempotency-Key":key.current}});
      choose("");await onChanged();await load();
    } catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  };
  return <section className="invoice-finance invoice-workflow">
    <h3>Payment & return history</h3>
    {loading&&<p role="status">Loading financial records…</p>}
    {error&&<p role="alert" className="invoice-workflow-error">{error}</p>}
    {summary&&<div className="invoice-workflow-grid">
      <div><small>Net collected</small><strong>{currency(summary.netCollectedPaise)}</strong></div>
      <div><small>Outstanding</small><strong>{invoice.status==="cancelled"?"Cancelled":currency(summary.outstandingPaise)}</strong></div>
      <div><small>Returns</small><strong>{currency(summary.totalReturnedPaise)}</strong></div>
      <div><small>Pending refunds</small><strong>{currency(summary.pendingRefundPaise)}</strong></div>
    </div>}
    <div className="invoice-action-row">
      {invoice.status==="pending"&&<button disabled={busy} onClick={()=>choose("post")}>Post invoice</button>}
      {invoice.status==="posted"&&<><button disabled={busy} onClick={()=>choose("payments")}>Record payment</button><button disabled={busy} onClick={()=>choose("returns")}>Record return</button></>}
      {["posted","returned"].includes(invoice.status)&&ledger.some(p=>p.type==="payment")&&<button disabled={busy} onClick={()=>choose("refunds")}>Request refund</button>}
      {["pending","posted"].includes(invoice.status)&&<button disabled={busy} onClick={()=>choose("cancel")}>Cancel invoice</button>}
      <button disabled={busy||loading} onClick={load}>Refresh history</button>
    </div>
    {action&&<form className="invoice-workflow-result" onSubmit={submit}>
      <h4>{action==="post"?"Post this pending invoice?":action==="cancel"?"Cancel this invoice?":action.includes("approve")?"Approve this refund?":action.includes("reject")?"Reject this refund?":action==="payments"?"Record payment":action==="returns"?"Record merchandise return":"Record or request refund"}</h4>
      <div className="invoice-workflow-grid">
        {["payments","returns","refunds"].includes(action)&&<label>Amount (₹)<input type="number" required min=".01" step=".01" value={form.amount} onChange={e=>update("amount",e.target.value)}/></label>}
        {["payments","refunds"].includes(action)&&<><label>Payment method<select value={form.method} onChange={e=>update("method",e.target.value)}>{methods.map(m=><option key={m}>{m}</option>)}</select></label><label>Transaction reference<input value={form.transactionReference} maxLength={150} onChange={e=>update("transactionReference",e.target.value)}/></label></>}
        {action==="refunds"&&<><label>Original payment<select required value={form.originalPaymentId} onChange={e=>update("originalPaymentId",e.target.value)}><option value="">Choose payment</option>{ledger.filter(p=>p.type==="payment").map(p=><option key={p._id} value={p._id}>{currency(p.amountPaise)} · {p.method} · {String(p.paidAt).slice(0,10)}</option>)}</select></label><label>Refund category<select value={form.refundCategory} onChange={e=>update("refundCategory",e.target.value)}><option value="merchandise_return">Merchandise return</option><option value="billing_correction">Billing correction</option><option value="goodwill">Goodwill</option></select></label></>}
        {(action==="returns"||action==="refunds"||action==="cancel"||action.includes("reject"))&&<label className="invoice-full">Reason<textarea required maxLength={500} value={form.reason} onChange={e=>update("reason",e.target.value)}/></label>}
      </div><p>These operations record store activity; they do not transfer money.</p>
      <div className="invoice-action-row"><button disabled={busy} type="submit">{busy?"Saving…":"Confirm"}</button><button disabled={busy} type="button" onClick={()=>choose("")}>Back</button></div>
    </form>}
    {ledger.map(p=><div className="invoice-history-row" key={p._id}><div><strong>{p.type==="refund"?"Refund":"Payment"} · {currency(p.amountPaise)}</strong><small>{p.method} · {String(p.paidAt).slice(0,10)} · {p.approvalStatus}</small></div>{isAdmin && p.type==="refund" && p.approvalStatus==="pending" && <div className="invoice-action-row"><button disabled={busy} onClick={()=>choose("refunds/"+p._id+"/approve")}>Approve</button><button disabled={busy} onClick={()=>choose("refunds/"+p._id+"/reject")}>Reject</button></div>}</div>)}
    {returns.map(r=><div className="invoice-history-row" key={r._id}><div><strong>Return · {currency(r.amountPaise)}</strong><small>{r.reason} · {String(r.returnedAt).slice(0,10)}</small></div></div>)}
    {!loading && ledger.length===0 && returns.length===0&&<p>No payments or returns yet.</p>}
  </section>
}
