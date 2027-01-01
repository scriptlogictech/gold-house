const express = require("express");
const mongoose = require("mongoose");
const { z } = require("zod");
const { authMiddleware, requireRole } = require("../middleware/authMiddleware");
const Customer = require("../models/Customer");
const User = require("../models/User");
const Invoice = require("../models/Invoice");
const Payment = require("../models/Payment");
const InvoiceReturn = require("../models/InvoiceReturn");
const { Referral, Reward, Membership, Notification } = require("../models/CrmRecords");
const router = express.Router();
const id = z.string().regex(/^[a-f\d]{24}$/i, "Invalid record ID");
const date = z.iso.date();
const text = (n) => z.string().trim().max(n);
const points = z.number().int().min(0).max(1000000000);
const fail = (message, status = 400) => { throw Object.assign(new Error(message),{ status }); };
const parse = (schema, data) => {
  const parsed = schema.safeParse(data);
  if (!parsed.success) fail(parsed.error.issues.map(i => i.path.join(".") + ": " + i.message).join("; "));
  return parsed.data;
};
const send = (res, data, status=200) => res.status(status).json({success:true,data});
const record = (doc) => ({...doc, id:String(doc._id)});
const signed = r => r.type === "Redeemed" ? -r.points : r.points;
const getCustomer = async (customerId, session) => {
  const customer = await Customer.findById(customerId).session(session || null);
  if (!customer) fail("Customer not found.",404);
  return customer;
};
const notice = (title, message, category, customer="", priority="Medium") =>
  Notification.create({title,message,category,customer,priority});
const referralSchema = z.object({
  referrerId:id,referredId:id,date,status:z.enum(["Pending","Converted","Rewarded","Rejected"]),points,notes:text(2000).default("")
});
const rewardSchema = z.object({
  customerId:id,date,type:z.enum(["Earned","Redeemed","Adjustment"]),points:points.min(1),
  reason:text(300).min(1),reference:text(150).default(""),notes:text(2000).default("")
});
const membershipSchema = z.object({
  customerId:id,plan:z.enum(["Silver","Gold Elite","Diamond Privilege"]),startDate:date,expiryDate:date,
  status:z.enum(["Active","Expired","Suspended"]),benefits:text(1000).default("")
});
const roles = ["Admin","Manager","Sales Staff","Accountant","Customer Relationship Staff"];
const staffSchema = z.object({
  name:text(100).min(1),email:z.email().max(254), phone:z.string().regex(/^[6-9]\d{9}$/).or(z.literal("")),
  role:z.enum(roles),department:text(100),status:z.enum(["Active","Inactive"]),joined:date,
  password:z.string().min(12).max(72).optional().or(z.literal(""))
});
const staffView = u => ({ id:String(u._id), name:u.name,email:u.email,phone:u.phone||"",role:u.role === "admin" ? "Admin" : (u.jobRole && u.jobRole !== "Admin" ? u.jobRole : "Sales Staff"),department:u.department||"",status:u.status==="active"?"Active":"Inactive",joined:u.joined||new Date(u.createdAt).toISOString().slice(0,10) });
router.post("/enquiries", require("express-rate-limit").rateLimit({windowMs:15*60*1000,limit:10,standardHeaders:"draft-8",legacyHeaders:false}), async (req,res) => {
  const data = parse(z.object({name:text(150).min(1),phone:z.string().regex(/^[6-9]\d{9}$/),subject:text(150).min(1),message:text(1500).min(1)}),req.body);
  await notice(data.subject,`Phone: ${data.phone}\n${data.message}`,"Follow-up",data.name,"High");
  send(res,{message:"Enquiry received."},201);
});
router.use(authMiddleware,requireRole("admin","staff"));
router.get("/referrals", async (_,res) => send(res,(await Referral.find().sort({createdAt:-1}).lean()).map(record)));
async function saveReferral(req,res) {
  const data = parse(referralSchema,req.body);
  if (data.referrerId === data.referredId) fail("A customer cannot refer themselves.");
  if (data.status === "Rewarded" && data.points === 0) fail("Rewarded referrals require points.");
  const [a] = await Promise.all([getCustomer(data.referrerId),getCustomer(data.referredId)]);
  const doc = req.params.id ? await Referral.findByIdAndUpdate(parse(id,req.params.id),data,{new:true,runValidators:true}) : await Referral.create(data);
  if (!doc) fail("Referral not found.",404);
  if (!req.params.id) await notice("New referral recorded","Review the referral record and status.","Referral",a.name).catch(console.error);
  send(res,record(doc.toObject()),req.params.id?200:201);
}
router.post("/referrals",saveReferral); router.patch("/referrals/:id",saveReferral);
router.get("/rewards",async (_,res)=>send(res,(await Reward.find().sort({createdAt:-1}).lean()).map(record)));
async function saveReward(req,res) {
  const data=parse(rewardSchema,req.body);
  const session=await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async()=>{
      const existing=req.params.id ? await Reward.findById(parse(id,req.params.id)).session(session) : null;
      if(req.params.id && !existing) fail("Reward not found.",404);
      const ids=[...new Set([data.customerId,existing && String(existing.customerId)].filter(Boolean))].sort();
      // Serialize concurrent ledger changes for each affected customer.
      for(const customerId of ids){
        const locked=await Customer.findByIdAndUpdate(customerId,{$inc:{rewardRevision:1}},{session,new:true});
        if(!locked) fail("Customer not found.",404);
        const rows=await Reward.find({customerId, ...(existing?{_id:{$ne:existing._id}}:{})}).session(session).lean();
        const balance=rows.reduce((sum,r)=>sum+signed(r),0)+(customerId===data.customerId?signed(data):0);
        if(balance<0) fail("Insufficient reward points for this change.",409);
      }
      if(existing){ existing.set(data); result=await existing.save({session}); }
      else { [result]=await Reward.create([data],{session}); }
    });
  } finally { await session.endSession(); }
  const customer=await getCustomer(data.customerId);
  await notice("Reward ledger updated",data.reason,"Rewards",customer.name).catch(console.error);
  send(res,record(result.toObject()),req.params.id?200:201);
}
router.post("/rewards",saveReward);router.patch("/rewards/:id",saveReward);
async function getBalances(){
  const rows=await Reward.aggregate([{$group:{_id:"$customerId",balance:{$sum:{$cond:[{$eq:["$type","Redeemed"]},{$multiply:["$points",-1]},"$points"]}}}}]);
  return new Map(rows.map(r=>[String(r._id),r.balance]));
}
async function membershipView(doc,balances){
  const c=doc.customerId && typeof doc.customerId==="object" && doc.customerId.name ? doc.customerId : await Customer.findById(doc.customerId).lean();
  return {...record(doc),customerId:String(c?._id||doc.customerId),customer:c?.name||"Unknown customer",phone:c?.phone||"",points:balances.get(String(c?._id||doc.customerId))||0};
}
router.get("/memberships",async(_,res)=>{
  const [rows,balances]=await Promise.all([Membership.find().populate("customerId","name phone").lean(),getBalances()]);
  send(res,await Promise.all(rows.map(r=>membershipView(r,balances))));
});
async function saveMembership(req,res){
  const data=parse(membershipSchema,req.body);
  if(data.expiryDate<data.startDate) fail("Expiry date must be on or after the start date.");
  const c=await getCustomer(data.customerId);
  const doc=req.params.id?await Membership.findByIdAndUpdate(parse(id,req.params.id),data,{new:true,runValidators:true}):await Membership.create(data);
  if(!doc) fail("Membership not found.",404);
  if(!req.params.id) await notice("Membership created",data.plan,"Membership",c.name).catch(console.error);
  send(res,await membershipView(doc.toObject(),await getBalances()),req.params.id?200:201);
}
router.post("/memberships",saveMembership);router.patch("/memberships/:id",saveMembership);
router.get("/notifications",async(_,res)=>send(res,(await Notification.find().sort({createdAt:-1}).lean()).map(record)));
router.patch("/notifications/read-all",async(_,res)=>{await Notification.updateMany({read:false},{$set:{read:true}});send(res,{})});
router.patch("/notifications/:id",async(req,res)=>{
  const data=parse(z.object({read:z.boolean()}),req.body);
  const doc=await Notification.findByIdAndUpdate(parse(id,req.params.id),data,{new:true});
  if(!doc) fail("Notification not found.",404);send(res,record(doc.toObject()));
});
router.delete("/notifications/:id",async(req,res)=>{
  const doc=await Notification.findByIdAndDelete(parse(id,req.params.id));if(!doc)fail("Notification not found.",404);send(res,{});
});
router.get("/staff",requireRole("admin"),async(_,res)=>send(res,(await User.find().lean()).map(staffView)));
async function saveStaff(req,res){
  const data=parse(staffSchema,req.body); const role=data.role==="Admin"?"admin":"staff";const status=data.status==="Active"?"active":"inactive";
  let user=req.params.id?await User.findById(parse(id,req.params.id)).select("+password"):null;
  if(req.params.id&&!user)fail("Staff member not found.",404);
  if(user && String(user._id)===String(req.user._id) && (role!=="admin"||status!=="active")) fail("You cannot deactivate or demote your own administrator account.");
  if(!user&&!data.password)fail("A password of at least 12 characters is required.");
  const payload={name:data.name,email:data.email.toLowerCase(),phone:data.phone,role,jobRole:data.role,department:data.department,status,joined:data.joined};
  const changed=[];
  if(!user||user.email!==payload.email)changed.push({email:payload.email});
  if(payload.phone && user?.phone!==payload.phone)changed.push({phone:require("../services/customerSession").phonePattern(payload.phone)});
  if(changed.length){
    const clash=await User.exists({$or:changed,...(user?{_id:{$ne:user._id}}:{})});
    const linked=await Customer.find({$or:changed}).distinct("_id");
    if(clash || (linked.length && await require("../models/CustomerAccount").exists({customer:{$in:linked}})))
      fail("That email or mobile is already used by another login.",409);
  }
  if(data.password)payload.password=data.password;
  if(user){user.set(payload);await user.save();}else{user=await User.create(payload);}
  send(res,staffView(user),req.params.id?200:201);
}
router.post("/staff",requireRole("admin"),saveStaff);router.patch("/staff/:id",requireRole("admin"),saveStaff);
router.get("/reports",async(req,res)=>{
  const [customers,invoices,payments,returns,referrals,rewards,memberships]=await Promise.all([
    Customer.find().select("name createdAt").lean(),Invoice.find().populate("customer","name").lean(),
    Payment.find().populate("customer","name").lean(),InvoiceReturn.find().lean(),Referral.find().populate("referredId","name").lean(),
    Reward.find().populate("customerId","name").lean(),Membership.find().populate("customerId","name").lean()
  ]);
  const iso=v=>new Date(v).toISOString().slice(0,10);
  const rows=[];
  const add=(id,date,category,description,customer,amount,status)=>rows.push({id:String(id),date:iso(date),category,description,customer:customer||"Unknown",amount,status});
  const totals=new Map();
  const get=k=>{k=String(k);if(!totals.has(k))totals.set(k,{collected:0,returned:0});return totals.get(k)};
  for(const p of payments){
    if(p.type==="refund"&&!["approved","not_required",null,undefined].includes(p.approvalStatus))continue;
    const amt=p.type==="refund"?-p.amountPaise:p.amountPaise;get(p.invoice).collected+=amt;
    add(p._id,p.paidAt,"Invoice",p.type==="refund"?"Refund recorded":"Payment recorded",p.customer?.name,amt/100,"Completed");
  }
  for(const r of returns)get(r.invoice).returned+=r.amountPaise;
  for(const i of invoices){
    const t=get(i._id), outstanding=i.status==="cancelled"?0:Math.max(0,i.totalAmountPaise-t.collected-t.returned);
    add(i._id,i.invoiceDate,"Invoice",`Invoice ${i.invoiceNumber}`,i.customer?.name,outstanding,outstanding>0?"Pending":"Completed");
  }
  for(const c of customers)add(c._id,c.createdAt,"Customer","Customer registration",c.name,0,"Completed");
  for(const r of referrals)add(r._id,r.date,"Referral",`Referral: ${r.status}`,r.referredId?.name,0,r.status==="Pending"?"Pending":"Completed");
  for(const r of rewards)add(r._id,r.date,"Rewards",r.reason,r.customerId?.name,signed(r),"Completed");
  for(const m of memberships)add(m._id,m.startDate,"Membership",m.plan,m.customerId?.name,0,"Completed");
  send(res,rows);
});
module.exports=router;
