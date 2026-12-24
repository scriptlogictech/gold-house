import { useCallback, useEffect, useState } from "react";
import api from "./crmApi";
export const errorMessage = e => e.response?.data?.message || e.message || "Request failed.";
export async function fetchAll(path) {
  let page=1, result=[];
  do {
    const {data}=await api.get(path,{params:{page,limit:100}});
    result.push(...(data.data||[]));
    if (!data.pagination || page>=data.pagination.totalPages) return result;
    page++;
  } while(true);
}
export function useRecords(resource, includeCustomers=false) {
  const [records,setRecords]=useState([]);
  const [customers,setCustomers]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const reload=useCallback(async()=>{
    setLoading(true);setError("");
    try {
      const [rows,people]=await Promise.all([fetchAll("/crm/"+resource),includeCustomers?fetchAll("/customers"):Promise.resolve([])]);
      setRecords(rows);setCustomers(people.map(c=>({...c,id:String(c._id)})));
    } catch(e){setError(errorMessage(e));}
    finally{setLoading(false);}
  },[resource,includeCustomers]);
  useEffect(()=>{reload()},[reload]);
  const save=async(id,data)=>{
    const path="/crm/"+resource+(id?"/"+id:"");
    const response=id?await api.patch(path,data):await api.post(path,data);
    const row=response.data.data;
    setRecords(prev=>id?prev.map(r=>r.id===id?row:r):[row,...prev]);
    return row;
  };
  return {records,setRecords,customers,loading,error,reload,save};
}
export function RecordStatus({loading,error,reload}) {
  return loading?<p role="status" style={{padding:12}}>Loading records…</p>:error?<p role="alert" style={{padding:12,color:"#a12636"}}>{error} <button type="button" onClick={reload}>Retry</button></p>:null;
}
