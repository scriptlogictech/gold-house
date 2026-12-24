// Optional integration suite. TEST_MONGODB_URI must point to a replica set.
// Uses a uniquely named disposable database; never drops the normal application database.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const mongoose=require("mongoose");
const crypto=require("node:crypto");
process.env.JWT_SECRET=crypto.randomBytes(48).toString("hex");
process.env.NODE_ENV="test";
const app=require("../src/app");
const User=require("../models/User");
test("database-backed CRM lifecycle",{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
  let server,base,cookie;
  const dbName="goldhouse_test_"+crypto.randomBytes(8).toString("hex");
  async function call(method,path,body,expected=200,authenticated=true,key){
    const res=await fetch(base+path,{method,headers:{...(body?{"Content-Type":"application/json"}:{}),...(authenticated&&cookie?{Cookie:cookie}:{}),...(key?{"Idempotency-Key":key}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const payload=await res.json();
    assert.equal(res.status,expected,JSON.stringify(payload));
    if(path==="/auth/login")cookie=res.headers.get("set-cookie").split(";")[0];
    return payload;
  }
  try{
    await mongoose.connect(process.env.TEST_MONGODB_URI,{dbName,serverSelectionTimeoutMS:10000});
    await Promise.all(Object.values(mongoose.models).map(m=>m.init()));
    await User.create({name:"Test Admin",email:"admin@example.test",password:"Test-Password-123",role:"admin"});
    server=await new Promise(resolve=>{const s=app.listen(0,"127.0.0.1",()=>resolve(s))});base="http://127.0.0.1:"+server.address().port+"/api/v1";
    await call("POST","/auth/login",{email:"admin@example.test",password:"Test-Password-123"},200,false);
    const a=(await call("POST","/customers",{name:"Test One",phone:"9876543210"},201)).data;
    const b=(await call("POST","/customers",{name:"Test Two",phone:"9876543211"},201)).data;
    const date="2026-01-01";
    await call("POST","/crm/referrals",{referrerId:a._id,referredId:b._id,date,status:"Pending",points:0},201);
    await call("POST","/crm/rewards",{customerId:a._id,date,type:"Earned",points:100,reason:"Test reward"},201);
    await call("POST","/crm/rewards",{customerId:a._id,date,type:"Redeemed",points:25,reason:"Test redemption"},201);
    await call("POST","/crm/rewards",{customerId:a._id,date,type:"Redeemed",points:80,reason:"Rejected"},409);
    const membership=(await call("POST","/crm/memberships",{customerId:a._id,plan:"Silver",startDate:date,expiryDate:"2027-01-01",status:"Active"},201)).data;assert.equal(membership.points,75);
    const preview=(await call("POST","/invoices/import/preview",{source:"test",invoices:[{invoiceNumber:"TEST-01",customerId:a._id,invoiceDate:date,totalAmount:1000}]},201)).data;
    assert.equal(preview.validRows,1);
    await call("POST","/invoices/import/"+preview.jobId+"/confirm",{});
    const invoice=(await call("GET","/invoices")).data[0];
    await call("POST","/invoices/"+invoice._id+"/post",{});
    const paymentKey=crypto.randomUUID();
    await call("POST","/invoices/"+invoice._id+"/payments",{amount:400,method:"cash"},201,true,paymentKey);
    await call("POST","/invoices/"+invoice._id+"/payments",{amount:400,method:"cash"},201,true,paymentKey);
    const paymentHistory=await call("GET","/invoices/"+invoice._id+"/payments");assert.equal(paymentHistory.summary.netCollectedPaise,40000);assert.equal(paymentHistory.summary.outstandingPaise,60000);
    const product=(await call("POST","/products",{name:"Test Ring",category:"Gold",brand:"Test",isActive:true},201)).data;
    assert.equal((await call("GET","/products/"+product.slug,undefined,200,false)).data.name,"Test Ring");
    await call("PATCH","/products/"+product._id+"/status",{isActive:false});
    await call("GET","/products/"+product.slug,undefined,404,false);
    await call("POST","/crm/staff",{name:"Test Staff",email:"staff@example.test",phone:"9876543212",role:"Sales Staff",status:"Active",department:"Sales",joined:date,password:"Test-Password-123"},201);
    await call("POST","/crm/enquiries",{name:"Test visitor",phone:"9876543213",subject:"Test enquiry",message:"Test message"},201,false);
    const notes=(await call("GET","/crm/notifications")).data;assert.ok(notes.some(n=>n.title==="Test enquiry"));
    await call("PATCH","/crm/notifications/read-all",{});assert.ok((await call("GET","/crm/notifications")).data.every(n=>n.read));
    assert.ok((await call("GET","/crm/reports")).data.some(r=>r.description==="Payment recorded"&&r.amount===400));
  }finally{
    if(server)await new Promise(resolve=>server.close(resolve));
    if(mongoose.connection.readyState===1 && mongoose.connection.name===dbName)await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
