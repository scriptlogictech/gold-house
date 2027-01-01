
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { getCookieOptions } = require("../middleware/authMiddleware");

const createToken = (userId) => {
  return jwt.sign(
    { userId: userId.toString() },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
};

const getPublicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  status: user.status,
  lastLoginAt: user.lastLoginAt,
});

const {randomBytes}=require("node:crypto");
const bcrypt=require("bcryptjs");
const Customer=require("../models/Customer");
const Account=require("../models/CustomerAccount");
const customerSession=require("../services/customerSession");
const {normalize,phonePattern,issue,sessionFields}=customerSession;

async function login(req,res){
  res.set("Cache-Control","private, no-store");
  const raw=req.body?.identifier ?? req.body?.email ?? req.body?.mobile;
  const password=req.body?.password;
  const identifier=typeof raw==="string"?raw.trim().toLowerCase():"";
  const mobile=normalize(identifier);
  const denied=()=>res.status(401).json({success:false,message:"Check your email or mobile number and password. If you share a number, try your email."});
  if(!identifier || identifier.length>254 || (!mobile&&!/^[^@\s]+@[^@\s]+$/.test(identifier)) ||
      typeof password!=="string" || !password || password.length>1024){
    return res.status(400).json({success:false,message:"Enter your email or Indian mobile number and password."});
  }
  // Resolve across both stores before checking credentials. Never trust a client role.
  const filter=mobile?{phone:phonePattern(mobile)}:{email:identifier};
  const [users,people]=await Promise.all([
    User.find(filter).select("+password").limit(2),
    Customer.find(filter,"_id phone status").lean()
  ]);
  if(users.length>1)return denied();
  // A contact may appear on multiple receipts. Only count records with a login.
  const logins=people.length?await Account.find({
    customer:{$in:people.map(person=>person._id)},passwordHash:{$exists:true}
  }).limit(2):[];
  if(users.length+logins.length!==1)return denied();

  if(users.length){
    const user=users[0];
    if(user.status!=="active" || !["admin","staff"].includes(user.role) ||
       !await user.comparePassword(password))return denied();
    user.lastLoginAt=new Date();
    await user.save();
    res.cookie("goldhouse_token",createToken(user._id),{...getCookieOptions(),maxAge:86400000});
    res.clearCookie(customerSession.cookie,customerSession.options);
    return res.json({success:true,role:user.role,user:getPublicUser(user)});
  }
  const account=logins[0];
  const person=people.find(row=>String(row._id)===String(account.customer));
  if(!person)return denied();
  const phone=normalize(person.phone);
  if(person.status!=="active" || !phone || (mobile && phone!==mobile) ||
     (account.mobile && account.mobile!==phone) || (!account.mobile && mobile && people.length!==1) ||
     Buffer.byteLength(password)>72 || !await bcrypt.compare(password,account.passwordHash))return denied();
  const token=randomBytes(32).toString("hex");
  const saved=await Account.findOneAndUpdate(
    {_id:account._id,customer:person._id,passwordHash:account.passwordHash,mobile:account.mobile||{$exists:false}},
    {$set:{mobile:phone,...sessionFields(token)}}
  );
  if(!saved)return denied();
  return issue(res,token,account.code);
}
const logout = (req, res) => {
  res.clearCookie("goldhouse_token", getCookieOptions());
  res.clearCookie(customerSession.cookie,customerSession.options);

  return res.status(200).json({
    success: true,
    message: "Logged out successfully.",
  });
};

const getMe = (req, res) => {
  return res.status(200).json({
    success: true,
    user: getPublicUser(req.user),
  });
};

module.exports = {
  login,
  logout,
  getMe,
};
