const {createHash}=require("node:crypto");
const {getCookieOptions}=require("../middleware/authMiddleware");
const cookie = "gh_customer";
const options = {httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/api/v1/portal"};
const hash = value => createHash("sha256").update(value).digest("hex");
const lifetime = 7*86400000;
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
const sessionFields=token=>({sessionHash:hash(token),sessionUntil:new Date(Date.now()+lifetime)});
const issue=(res,token,code)=>res.cookie(cookie,token,{...options,maxAge:lifetime}).clearCookie("goldhouse_token",getCookieOptions()).json({success:true,role:"customer",code});

module.exports={cookie,options,hash,normalize,phonePattern,sessionFields,issue};
