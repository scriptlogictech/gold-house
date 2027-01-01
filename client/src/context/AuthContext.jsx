import {createContext,useCallback,useContext,useEffect,useMemo,useState} from "react";
import api from "../services/crmApi";

const AuthContext=createContext(null);
const staff=user=>["admin","staff"].includes(user?.role)?user:null;
export function AuthProvider({children}){
  const [user,setUser]=useState(null);
  const [loading,setLoading]=useState(true);
  const refreshUser=useCallback(async()=>{
    try{
      const result=await api.get("/auth/session",{timeout:20000});
      const next=staff(result.data.user);
      setUser(next);
      return next;
    }catch{setUser(null);return null;}
  },[]);
  useEffect(()=>{
    let live=true;
    refreshUser().finally(()=>{if(live)setLoading(false);});
    const sync=event=>{if(event.key==="gh.access")refreshUser();};
    window.addEventListener("storage",sync);
    return()=>{live=false;window.removeEventListener("storage",sync);};
  },[refreshUser]);
  const notify=()=>{try{localStorage.setItem("gh.access",String(Date.now()));}catch{/* storage disabled */}};
  const login=useCallback(async credentials=>{
    const {data}=await api.post("/auth/login",credentials,{timeout:30000});
    if(data.role==="customer"){
      setUser(null);
      const session=await api.get("/portal/session",{timeout:18000});
      if(!session.data.code || session.data.code!==data.code)throw new Error("Could not confirm your session. Allow cookies and retry.");
      notify();
      return {role:"customer"};
    }
    const next=await refreshUser();
    if(!next || next.id!==data.user?.id)throw new Error("Could not confirm your session. Allow cookies and retry.");
    notify();
    return next;
  },[refreshUser]);
  const logout=useCallback(async()=>{
    await api.post("/auth/logout",{});
    setUser(null);notify();
  },[]);
  const value=useMemo(()=>({user,loading,isAuthenticated:Boolean(user),isAdmin:user?.role==="admin",
    isStaff:user?.role==="staff",login,logout,refreshUser}),[user,loading,login,logout,refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth(){
  const context=useContext(AuthContext);
  if(!context)throw new Error("AuthProvider required");
  return context;
}
