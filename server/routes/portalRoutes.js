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
const fail = (res,status,message) => res.status(status).json({message});
const active = id => Customer.findOne({_id:id,status:"active"},"name phone email city dateOfBirth createdAt").lean();
const throttle = rateLimit({windowMs:15*60000,limit:20,message:{message:"Too many attempts. Try again in 15 minutes."}});
router.use((req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  if(req.method==="POST" && !req.is("application/json")) return fail(res,415,"JSON required.");
  next();
});

const mongoose = require("mongoose");
const {z} = require("zod");
function normalize(input){
  if(typeof input!=="string") return "";
  const digits=input.replace(/[\s().-]/g,"").replace(/^(?:\+?91|0)(?=[6-9]\d{9}$)/,"");
  return /^[6-9]\d{9}$/.test(digits)?digits:"";
}
// Match older CRM numbers stored with spaces, country codes or punctuation.
function phonePattern(mobile){
  const sep="[^0-9]*";
  return new RegExp("^"+sep+"(?:9"+sep+"1"+sep+"|0"+sep+")?"+mobile.split("").join(sep)+sep+"$");
}
const validPassword=p=>typeof p==="string" && p.trim().length>=10 && Buffer.byteLength(p)<=72;
const passwordHint="Use at least 10 characters and at most 72 bytes for your password.";
const conflict="This number needs showroom assistance. Sign in if you already have an account, or contact the showroom.";
const newCode=()=>"GH-"+randomBytes(5).toString("hex").toUpperCase();
const sessionFields=token=>({sessionHash:hash(token),sessionUntil:new Date(Date.now()+lifetime)});
const issue=(res,token,code)=>res.cookie(cookie,token,{...options,maxAge:lifetime}).json({code});

router.post("/register",throttle,async(req,res)=>{
  const mobile=normalize(req.body?.mobile);
  const {name,email,password}=req.body||{};
  if(!mobile) return fail(res,400,"Enter a valid 10-digit Indian mobile number.");
  if(typeof name!=="string" || !name.trim() || name.trim().length>150) return fail(res,400,"Enter your name.");
  if(email!=null && (typeof email!=="string" || (email.trim() && !z.email().max(254).safeParse(email.trim()).success)))
    return fail(res,400,"Check the email address or leave it blank.");
  if(!validPassword(password)) return fail(res,400,passwordHint);
  const person={name:name.trim(),phone:mobile,email:email?.trim().toLowerCase()||null};
  const passwordHash=await bcrypt.hash(password,12);
  const token=randomBytes(32).toString("hex"),code=newCode();
  try{
    await Account.init();
    await mongoose.connection.transaction(async session=>{
      if(await Customer.exists({phone:phonePattern(mobile)}).session(session) ||
         await Account.exists({mobile}).session(session)){
        throw Object.assign(new Error(conflict),{status:409});
      }
      // Never attach a registration to an existing CRM record by phone alone.
      const [customer]=await Customer.create([{...person,source:"website"}],{session});
      await Account.create([{customer:customer._id,mobile,code,passwordHash,
        pending:{name:person.name,email:person.email},...sessionFields(token)}],{session});
    });
  }catch(err){
    if(err.code===11000 || err.status===409) return fail(res,409,conflict);
    throw err;
  }
  return issue(res,token,code);
});

const adminOnly=[authMiddleware,requireRole("admin")];
function loginState(account,mobile){
  if(!account?.passwordHash)return "create";
  if(account.mobile && account.mobile!==mobile)return "changed";
  return account.pending?.name?"pending":"verified";
}
async function adminCustomer(req,res,next){
  const person=await active(req.params.id);
  if(!person)return fail(res,404,"Active customer required.");
  const mobile=normalize(person.phone);
  if(!mobile)return fail(res,400,"Update the customer's Indian mobile number first.");
  const account=await Account.findOne({customer:person._id});
  req.target={customer:person._id,mobile,account,state:loginState(account,mobile)};
  next();
}
router.get("/access/:id",...adminOnly,adminCustomer,(req,res)=>{
  const {mobile,state}=req.target;
  res.json({mobile,state});
});
async function checkNumber(req,res,next){
  const {customer,mobile}=req.target;
  if(req.body?.mobile!==mobile)return fail(res,409,"Mobile number changed. Reopen the profile.");
  const other=await Customer.exists({_id:{$ne:customer},phone:phonePattern(mobile)});
  if(other)return fail(res,409,"Multiple customers share this number. Use a separate mobile number for each login.");
  next();
}
// Approval must leave the customer's password, login session and wishlist untouched.
router.post("/verify/:id",...adminOnly,adminCustomer,checkNumber,async(req,res)=>{
  const {customer,mobile,account,state}=req.target;
  if(state!=="pending")return fail(res,409,"This account is not awaiting verification.");
  const saved=await Account.findOneAndUpdate(
    {customer,mobile,passwordHash:account.passwordHash,"pending.name":account.pending.name},
    {$unset:{pending:1,setupHash:1,setupUntil:1},$set:{verifiedAt:new Date(),verifiedBy:req.user._id}}
  );
  if(!saved)return fail(res,409,"Account changed. Reopen the profile.");
  res.json({mobile,state:"verified"});
});

// This separate action is for creating a login or deliberately replacing a lost password.
router.post("/password/:id",...adminOnly,adminCustomer,checkNumber,async(req,res)=>{
  const {customer,mobile,account,state}=req.target;
  const {password,action}=req.body;
  if(action!==(state==="create"?"create":"reset"))return fail(res,409,"Check the login status and try again.");
  if(!validPassword(password))return fail(res,400,passwordHint);
  await Account.init();
  const passwordHash=await bcrypt.hash(password,12);
  const filter={customer};
  if(account)filter._id=account._id;
  filter.passwordHash=account?.passwordHash||{$exists:false};
  const saved=await Account.findOneAndUpdate(filter,{
    $setOnInsert:{code:newCode()},
    $set:{mobile,passwordHash,verifiedAt:new Date(),verifiedBy:req.user._id},
    $unset:{sessionHash:1,sessionUntil:1,pending:1,setupHash:1,setupUntil:1}
  },{upsert:!account,new:true});
  if(!saved)return fail(res,409,"Account changed. Reopen the profile.");
  res.json({mobile,state:"verified"});
});
router.get("/codes",authMiddleware,requireRole("admin","staff"),async(req,res)=>{
  res.json(await Account.find({passwordHash:{$exists:true},"pending.name":{$exists:false}},"customer code -_id").lean());
});

async function signIn(req,res){
  const mobile=normalize(req.body?.mobile);
  const password=req.body?.password;
  const denied=()=>fail(res,401,"Check your mobile number and password or contact the showroom for help.");
  if(!validPassword(password))return fail(res,400,passwordHint);
  if(!mobile)return fail(res,400,"Enter a valid 10-digit Indian mobile number.");
  const query={mobile};
  let account=await Account.findOne(query);
  if(!account){
    // Upgrade a previous ID-based login only after its password is verified.
    const people=await Customer.find({phone:phonePattern(mobile)},"_id").limit(2).lean();
    if(people.length!==1)return denied();
    delete query.mobile;
    query.customer=people[0]._id;
    query.mobile={$exists:false};
    account=await Account.findOne(query);
  }
  if(!account || normalize((await active(account.customer))?.phone)!==mobile)return denied();
  const token=randomBytes(32).toString("hex");
  const changes={mobile,...sessionFields(token)};
  if(!account.passwordHash || !await bcrypt.compare(password,account.passwordHash)) return denied();
  query.passwordHash=account.passwordHash;
  const updated=await Account.findOneAndUpdate(query,{$set:changes});
  if(!updated)return denied();
  return issue(res,token,account.code);
}
router.post("/login",throttle,signIn);
router.post("/logout",async(req,res)=>{
  if(req.cookies[cookie]) await Account.updateOne({sessionHash:hash(req.cookies[cookie])},{$unset:{sessionHash:1,sessionUntil:1}});
  res.clearCookie(cookie,options).json({success:true});
});

router.use(async(req,res,next)=>{
  const token=req.cookies[cookie];
  const account=token && await Account.findOne({sessionHash:hash(token),sessionUntil:{$gt:new Date()}});
  const profile=account && await active(account.customer);
  if(!profile || (account.mobile && normalize(profile.phone)!==account.mobile)){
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
  // Before manual verification only expose information the registrant entered.
  if(req.account.pending?.name){
    const {name,email}=req.account.pending;
    return res.json({pending:true,profile:{name,email,phone:req.account.mobile}});
  }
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
