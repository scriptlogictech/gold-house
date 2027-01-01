const {test}=require("node:test");
const assert=require("node:assert/strict");
process.env.JWT_SECRET="test-only-secret-not-for-deployment-123456789";
const jwt=require("jsonwebtoken");
const app=require("../src/app");
const User=require("../models/User");
const Account=require("../models/CustomerAccount");
const Customer=require("../models/Customer");
const Invoice=require("../models/Invoice");
const Product=require("../models/Product");
const Family=require("../models/Family");
const {Reward,Membership,Referral}=require("../models/CrmRecords");

test("Customer portal with in-memory model doubles",async t=>{
  const server=app.listen(0,"127.0.0.1");
  await new Promise(resolve=>server.once("listening",resolve));
  t.after(()=>server.close());
  const base="http://127.0.0.1:"+server.address().port+"/api/v1";
  async function call(path,cookie="",body){
    const r=await fetch(base+path,{method:body?"POST":"GET",headers:{cookie,"Content-Type":"application/json"},body:JSON.stringify(body)});
    return {status:r.status,data:await r.json(),cookie:r.headers.get("set-cookie")?.split(";")[0]};
  }
  const rows=[];
  const matches=query=>rows.find(a=>Object.entries(query).every(([k,v])=>k==="pending.name"?a.pending?.name===v:v?.$gt?a[k]>v.$gt:v?.$exists===false?a[k]===undefined:a[k]===v));
  function update(q,u,opt={}){
    let a=matches(q);
    if(!a&&opt.upsert){a={...q,...u.$setOnInsert,_id:rows.length,wishlist:[]};rows.push(a);}
    if(!a)return null;
    Object.assign(a,u.$set);
    for(const key in u.$unset)delete a[key];
    if(u.$addToSet)a.wishlist.push(...u.$addToSet.wishlist.$each);
    if(u.$pull)a.wishlist=a.wishlist.filter(x=>!u.$pull.wishlist.$in.includes(x));
    return a;
  }
  const mock=(model,method,fn)=>t.mock.method(model,method,fn);
  const query=value=>({sort(){return this},lean:async()=>value});
  mock(Account,"findOne",matches);mock(Account,"findOneAndUpdate",update);mock(Account,"updateOne",update);
  mock(User,"findById",async role=>({role,status:"active"}));
  let active=true;
  const phones={A:"+91 98765-43210",B:"8987654321"};
  mock(Account,"init",async()=>{});
  mock(require("mongoose").connection,"transaction",async fn=>fn({}));
  mock(Customer,"findOne",q=>query(active?{_id:q._id,name:q._id,phone:phones[q._id]}:null));
  const emails={A:"customer@example.org"};
  const staff=[
    {role:"admin",phone:"7712345678",email:"admin@example.org"},
    {role:"staff",phone:"8812345678",email:"staff@example.org"}
  ].map(u=>({...u,status:"active",_id:u.role,save:async()=>{},comparePassword:async p=>p==="my test password"}));
  const same=(q,phone,email)=>q.$or?q.$or.some(x=>same(x,phone,email)):q.phone?q.phone.test(phone):q.email===email;
  const employees=q=>staff.filter(u=>same(q,u.phone,u.email));
  mock(User,"find",q=>({select:()=>({limit:async()=>employees(q)})}));
  mock(User,"exists",q=>({session:async()=>employees(q).length,then:resolve=>resolve(employees(q).length)}));
  const matching=q=>Object.keys(phones).filter(id=>id!==q._id?.$ne&&same(q,phones[id],emails[id]));
  mock(Customer,"exists",q=>({session:async()=>matching(q).length,then:resolve=>resolve(matching(q).length)}));
  mock(Customer,"find",q=>query(matching(q).map(_id=>({_id,phone:phones[_id],status:active?"active":"inactive"}))));
  mock(Account,"find",q=>({limit:n=>rows.filter(r=>r.passwordHash&&q.customer.$in.includes(r.customer)).slice(0,n)}));
  mock(Account,"exists",q=>({session:async()=>matches(q)}));
  mock(Customer,"create",async ([c])=>{phones.C=c.phone;return [{...c,_id:"C"}]});
  mock(Account,"create",async ([a])=>{rows.push({...a,_id:rows.length,wishlist:[]});return [a]});
  mock(Invoice,"find",q=>query([{invoiceNumber:q.customer}]));
  mock(Membership,"findOne",q=>query({plan:q.customerId}));
  mock(Reward,"find",q=>query([{type:"Earned",points:q.customerId==="A"?100:200},{type:"Redeemed",points:25}]));
  mock(Referral,"find",q=>query([{status:"Rewarded",points:20},{status:"Pending",points:100}]));
  mock(Family,"find",q=>query([{name:"Family",headId:q.$or[0].headId,memberIds:["A","B"]}]));
  mock(Product,"distinct",(_,q)=>q.isActive&&q.showOnWebsite&&!q.isDeleted?q.slug.$in:[]);
  mock(Product,"find",q=>query(q._id.$in.map(slug=>({_id:slug,slug}))));
  const auth=role=>"goldhouse_token="+jwt.sign({userId:role},process.env.JWT_SECRET);
  const admin=auth("admin");
  const password="my test password";
  const a={mobile:"9876543210",password},b={mobile:phones.B,password};
  const path="/portal/password/A";
  assert.equal((await call(path,"",{})).status,401);
  assert.equal((await call(path,auth("staff"),{})).status,403);
  assert.equal((await call("/portal/me",admin)).status,401);
  assert.equal((await call(path,admin,{...a,action:"create"})).status,200);
  assert.equal((await call("/portal/password/B",admin,{...b,action:"create"})).status,200);
  const unified=identifier=>call("/auth/login","",{identifier,password,role:"admin"});
  for(const person of staff){
    for(const id of [person.email.toUpperCase(),"+91 "+person.phone]){
      const result=await unified(id);
      assert.equal(result.data.role,person.role);
      assert.match(result.cookie,/^goldhouse_token=/);
      assert.equal((await call("/portal/me",result.cookie)).status,401);
    }
  }
  assert.equal((await unified(" Customer@Example.org ")).data.role,"customer");
  staff[1].phone=a.mobile;
  assert.equal((await unified(a.mobile)).status,401);
  staff[1].phone="8812345678";
  staff[1].status="inactive";
  assert.equal((await unified(staff[1].email)).status,401);
  staff[1].status="active";
  const first=await unified(a.mobile),second=await unified(b.mobile);
  assert.equal(first.data.role,"customer");
  assert.match(first.cookie,/^gh_customer=/);
  assert.equal(first.status,200);assert.equal(second.status,200);
  assert.equal((await call("/portal/activate","",a)).status,401);
  assert.equal((await call("/customers",first.cookie)).status,401);
  const me=(await call("/portal/me?customer=B",first.cookie)).data;
  assert.equal(me.invoices[0].invoiceNumber,"A");
  assert.equal(me.membership.plan,"A");assert.equal(me.balance,75);assert.equal(me.referralPoints,20);
  assert.equal(me.families[0].count,2);assert.equal(me.families[0].memberIds,undefined);
  assert.equal((await call("/portal/me",second.cookie)).data.balance,175);
  const wish={slugs:["ring"],save:true,code:first.data.code};
  assert.equal((await call("/portal/wishlist",second.cookie,wish)).status,400);
  assert.equal((await call("/portal/wishlist",first.cookie,wish)).data.items.length,1);
  assert.equal((await call("/portal/session",second.cookie)).data.items.length,0);
  await call("/portal/logout",first.cookie,{});
  assert.equal((await call("/portal/me",first.cookie)).status,401);
  const login=pass=>call("/portal/login","",{mobile:a.mobile,password:pass});
  assert.equal((await login("wrong password")).status,401);
  const again=await login(password);
  assert.equal((await call("/portal/session",again.cookie)).data.items.length,1);
  active=false;
  assert.equal((await call("/portal/me",again.cookie)).status,401);
  active=true;
  assert.equal((await call(path,admin,{mobile:a.mobile,password:"different password",action:"reset"})).status,200);
  assert.equal((await call("/portal/me",again.cookie)).status,401);
  assert.equal((await login(password)).status,401);

  const register=body=>call("/portal/register","",{password,name:"Test",...body});
  assert.equal((await register({mobile:"123"})).status,400);
  assert.equal((await register({mobile:"9876543210"})).status,409);
  assert.equal((await register({mobile:"7896543210",email:"invalid"})).status,400);
  assert.equal((await register({mobile:"7712345678"})).status,409);
  assert.equal((await register({mobile:"7999999999",email:staff[0].email})).status,409);
  const signup=await register({mobile:"+91 78965 43210"});
  assert.equal(signup.status,200);
  assert.equal((await register({mobile:"07896543210"})).status,409);
  const pending=(await call("/portal/me",signup.cookie)).data;
  assert.equal(pending.pending,true);
  assert.equal(pending.profile.phone,"7896543210");
  assert.equal(pending.invoices,undefined);
  const returning=await call("/portal/login","",{mobile:"7896543210",password});
  assert.equal(returning.status,200);
  const verify="/portal/verify/C",mobile=phones.C;
  assert.equal((await call("/portal/access/C",admin)).data.state,"pending");
  assert.equal((await call(verify,auth("staff"),{mobile})).status,403);
  assert.equal((await call(verify,returning.cookie,{mobile})).status,401);
  assert.equal((await call(verify,admin,{mobile:phones.B})).status,409);
  const before=rows.find(x=>x.customer==="C").passwordHash;
  await call("/portal/wishlist",returning.cookie,{...wish,code:returning.data.code});
  assert.equal((await call(verify,admin,{mobile})).status,200);
  assert.equal((await call(verify,admin,{mobile})).status,409);
  assert.equal((await call("/portal/access/C",admin)).data.state,"verified");
  assert.equal(rows.find(x=>x.customer==="C").passwordHash,before);
  assert.equal((await call("/portal/me",returning.cookie)).data.invoices[0].invoiceNumber,"C");
  assert.equal((await call("/portal/session",returning.cookie)).data.items.length,1);
  assert.equal((await call("/portal/login","",{mobile,password})).status,200);
  // An older ID-based login is migrated only after password verification.
  const old=rows.find(row=>row.customer==="B");
  delete old.mobile;
  const legacy=await call("/portal/login","",{mobile:phones.B,password});
  assert.equal(legacy.status,200);assert.equal(old.mobile,phones.B);
  phones.B="9876543210";
  assert.equal((await call("/portal/me",legacy.cookie)).status,401);
  assert.equal((await call(path,admin,{mobile:a.mobile})).status,409);
});
