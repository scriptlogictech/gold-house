const router = require("express").Router();
const {randomBytes, createHash} = require("node:crypto");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
const {authMiddleware,requireRole} = require("../middleware/authMiddleware");
const Account = require("../models/CustomerAccount");
const Customer = require("../models/Customer");
const Product = require("../models/Product");
const Invoice = require("../models/Invoice");
const Family = require("../models/Family");
const {Reward,Referral,Membership} = require("../models/CrmRecords");

const cookie = "gh_customer";
const options = {httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/api/v1/portal"};
const hash = value => createHash("sha256").update(value).digest("hex");
const lifetime = 7*86400000;
const clean = text => typeof text==="string" ? text.trim().toUpperCase() : "";
const fail = (res,status,message) => res.status(status).json({message});
const active = id => Customer.findOne({_id:id,status:"active"},"name phone email city dateOfBirth createdAt").lean();
const throttle = rateLimit({windowMs:15*60000,limit:20,message:{message:"Too many attempts. Try again in 15 minutes."}});
router.use((req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  if(req.method==="POST" && !req.is("application/json")) return fail(res,415,"JSON required.");
  next();
});

// Setup codes are shown once to a verified administrator. Reset revokes old access.
router.post("/invite/:id",authMiddleware,requireRole("admin"),async(req,res)=>{
  const person = await active(req.params.id);
  if(!person) return fail(res,404,"Active customer required.");
  const setup = randomBytes(8).toString("hex").toUpperCase();
  const account = await Account.findOneAndUpdate({customer:person._id},{
    $setOnInsert:{code:"GH-"+randomBytes(5).toString("hex").toUpperCase()},
    $set:{setupHash:hash(setup),setupUntil:new Date(Date.now()+86400000)},
    $unset:{passwordHash:1,sessionHash:1,sessionUntil:1}
  },{upsert:true,new:true});
  res.json({code:account.code,setup});
});
router.get("/codes",authMiddleware,requireRole("admin","staff"),async(req,res)=>{
  res.json(await Account.find({passwordHash:{$exists:true}},"customer code -_id").lean());
});

async function signIn(req,res,setupMode){
  const code=clean(req.body?.code);
  const password=req.body?.password;
  const denied=()=>fail(res,401,"Invalid customer ID, password or setup code. Check your details or contact the showroom.");
  if(typeof password!=="string" || password.trim().length<10 || Buffer.byteLength(password)>72)
    return fail(res,400,"Use at least 10 characters and at most 72 bytes for your password.");
  if(!/^GH-[A-F0-9]{10}$/.test(code)) return denied();
  const query=setupMode ? {code,setupHash:hash(clean(req.body.setup)),setupUntil:{$gt:new Date()}} : {code};
  const account=await Account.findOne(query);
  if(!account || !(await active(account.customer))) return denied();
  const token=randomBytes(32).toString("hex");
  const changes={sessionHash:hash(token),sessionUntil:new Date(Date.now()+lifetime)};
  if(setupMode){
    changes.passwordHash=await bcrypt.hash(password,12);
    query.setupUntil={$gt:new Date()};
  }else{
    if(!account.passwordHash || !await bcrypt.compare(password,account.passwordHash)) return denied();
    query.passwordHash=account.passwordHash;
  }
  const updated=await Account.findOneAndUpdate(query,{$set:changes,$unset:{setupHash:1,setupUntil:1}});
  if(!updated) return denied();
  res.cookie(cookie,token,{...options,maxAge:lifetime}).json({code});
}
router.post("/activate",throttle,(req,res)=>signIn(req,res,true));
router.post("/login",throttle,(req,res)=>signIn(req,res,false));
router.post("/logout",async(req,res)=>{
  if(req.cookies[cookie]) await Account.updateOne({sessionHash:hash(req.cookies[cookie])},{$unset:{sessionHash:1,sessionUntil:1}});
  res.clearCookie(cookie,options).json({success:true});
});

router.use(async(req,res,next)=>{
  const token=req.cookies[cookie];
  const account=token && await Account.findOne({sessionHash:hash(token),sessionUntil:{$gt:new Date()}});
  const profile=account && await active(account.customer);
  if(!profile){
    if(req.path==="/session") return res.json({code:null});
    return fail(res,401,"Please sign in again.");
  }
  req.account=account;
  req.profile=profile;
  next();
});
const visible = {isActive:true,showOnWebsite:true,isDeleted:false};
async function designs(account){
  const rows=await Product.find({...visible,_id:{$in:account.wishlist}},"slug name images category").lean();
  const map=new Map(rows.map(p=>[String(p._id),p]));
  return account.wishlist.map(id=>map.get(String(id))).filter(Boolean);
}
router.get("/session",async(req,res)=>{
  res.json({code:req.account.code,items:await designs(req.account)});
});
router.post("/wishlist",async(req,res)=>{
  const {slugs,save,code}=req.body||{};
  if(code!==req.account.code || typeof save!=="boolean" || !Array.isArray(slugs) || slugs.length>250 ||
     !slugs.every(s=>typeof s==="string" && s.length<=220)) return fail(res,400,"Refresh and try again.");
  const ids=await Product.distinct("_id",{...visible,slug:{$in:slugs}});
  if(!ids.length) return fail(res,404,"No matching designs available.");
  const update=save?{$addToSet:{wishlist:{$each:ids}}}:{$pull:{wishlist:{$in:ids}}};
  const account=await Account.findOneAndUpdate({_id:req.account._id,sessionHash:req.account.sessionHash},update,{new:true});
  if(!account) return fail(res,401,"Please sign in again.");
  res.json({items:await designs(account)});
});
router.get("/me",async(req,res)=>{
  const id=req.account.customer;
  const [invoices,rewards,membership,referrals,groups]=await Promise.all([
    Invoice.find({customer:id},"invoiceNumber invoiceDate totalAmountPaise lineItems status").sort({invoiceDate:-1}).lean(),
    Reward.find({customerId:id},"date type points").sort({date:-1}).lean(),
    Membership.findOne({customerId:id},"plan startDate expiryDate status benefits").lean(),
    Referral.find({referrerId:id},"date status points").sort({date:-1}).lean(),
    Family.find({$or:[{headId:id},{memberIds:id}]},"name code headId memberIds status").lean()
  ]);
  const families=groups.map(f=>({name:f.name,code:f.code,status:f.status,
    role:String(f.headId)===String(id)?"Family head":"Member",
    count:new Set([f.headId,...f.memberIds].map(String)).size}));
  const balance=rewards.reduce((total,r)=>total+(r.type==="Redeemed"?-r.points:r.points),0);
  const referralPoints=referrals.reduce((total,r)=>total+(r.status==="Rewarded"?r.points:0),0);
  res.json({code:req.account.code,profile:req.profile,invoices,rewards,balance,membership,referrals,referralPoints,families});
});
module.exports=router;
