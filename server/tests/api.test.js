const {test,before,after,mock}=require("node:test");
const assert=require("node:assert/strict");
process.env.JWT_SECRET="test-only-secret-not-for-deployment-123456789";
process.env.CLIENT_URL="http://localhost:5173";
const jwt=require("jsonwebtoken");
const app=require("../src/app");
const User=require("../models/User");
const {Notification,Referral,Reward,Membership}=require("../models/CrmRecords");
const Product=require("../models/Product");
const id="507f1f77bcf86cd799439011";
const token=jwt.sign({userId:id},process.env.JWT_SECRET);
let server,base;
before(async()=>{
  server=await new Promise(resolve=>{const s=app.listen(0,"127.0.0.1",()=>resolve(s));});
  base="http://127.0.0.1:"+server.address().port+"/api/v1";
});
after(async()=>{mock.restoreAll();if(server)await new Promise(resolve=>server.close(resolve));});
async function request(path,{method="GET",body,auth=false,origin}={}){
  const response=await fetch(base+path,{method,headers:{...(body?{"Content-Type":"application/json"}:{}),...(auth?{Cookie:"goldhouse_token="+token}:{}),...(origin?{Origin:origin}:{})},...(body?{body:JSON.stringify(body)}:{})});
  return {status:response.status,body:await response.json()};
}
test("health identifies disconnected database",async()=>{
  const result=await request("/health");assert.equal(result.status,503);assert.equal(result.body.database,"disconnected");
});
test("private CRM endpoints require authentication",async()=>{
  for(const route of ["referrals","rewards","memberships","notifications","staff","reports"]){
    const result=await request("/crm/"+route);assert.equal(result.status,401);
  }
});
test("invalid enquiry is rejected and foreign origin is blocked",async()=>{
  assert.equal((await request("/crm/enquiries",{method:"POST",body:{name:"Test"}})).status,400);
  assert.equal((await request("/crm/enquiries",{method:"POST",origin:"https://invalid.example",body:{}})).status,403);
});
test("valid enquiry creates a follow-up notification",async()=>{
  let saved;
  const m=mock.method(Notification,"create",async x=>{saved=x;return x});
  try{
    const result=await request("/crm/enquiries",{method:"POST",body:{name:"Test Customer",phone:"9876543210",subject:"Product enquiry",message:"Test message"}});
    assert.equal(result.status,201);assert.equal(saved.category,"Follow-up");assert.ok(saved.message.includes("9876543210"));
  }finally{m.mock.restore();}
});
test("authenticated staff cannot access staff administration",async()=>{
  const m=mock.method(User,"findById",async()=>({_id:id,status:"active",role:"staff"}));
  try{assert.equal((await request("/crm/staff",{auth:true})).status,403);}finally{m.mock.restore();}
});
test("referral and reward inputs are validated server-side",async()=>{
  const m=mock.method(User,"findById",async()=>({_id:id,status:"active",role:"admin"}));
  try{
    const referral={referrerId:id,referredId:id,date:"2026-01-01",status:"Pending",points:0};
    const result=await request("/crm/referrals",{auth:true,method:"POST",body:referral});
    assert.equal(result.status,400);assert.match(result.body.message,/themselves/);
    assert.equal((await request("/crm/rewards",{auth:true,method:"POST",body:{customerId:id,date:"2026-01-01",type:"Redeemed",points:-3,reason:"Bad"}})).status,400);
    assert.equal((await request("/crm/memberships",{auth:true,method:"POST",body:{customerId:id,startDate:"2026-02-01",expiryDate:"2026-01-01",plan:"Silver",status:"Active"}})).status,400);
  }finally{m.mock.restore();}
});
test("public catalogue lookup excludes unpublished or deleted products",async()=>{
  let query;
  const m=mock.method(Product,"findOne",f=>{query=f;return {select:()=>({lean:async()=>null})}});
  try{
    const result=await request("/products/missing");assert.equal(result.status,404);
    assert.deepEqual(query,{slug:"missing",isActive:true,showOnWebsite:true,isDeleted:false});
  }finally{m.mock.restore();}
});
test("new record schemas reject invalid statuses and values",()=>{
  assert.ok(new Referral({referrerId:id,referredId:id,date:"2026-01-01",status:"bad",points:0}).validateSync());
  assert.ok(new Reward({customerId:id,date:"2026-01-01",type:"Redeemed",points:-1,reason:"Test"}).validateSync());
  assert.ok(new Membership({customerId:id,plan:"bad",startDate:"2026-01-01",expiryDate:"2026-02-01",status:"Active"}).validateSync());
});
