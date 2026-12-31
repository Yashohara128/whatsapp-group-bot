const fs = require("fs");
const GROUPS = ["120363427144307038@g.us","120363428845309010@g.us","120363414040150306@g.us"];
const TEXT = `🎉✨ *HAPPY NEW YEAR 2027* ✨🎉

👋 ආයුබෝවන් හැමෝටම,

මම ඔයාලා හැමෝටම අලුත් අවුරුද්දට සුභ පතනවා! 🤖❤️

2027 අවුරුද්ද ඔයාලගේ academic life එකේ සාර්ථකම අවුරුද්දක් වේවා. ඔයාලා ඉගෙන ගන්න දේවල් හොඳටම කරගෙන, ඔයාලගේ අනාගතය වෙනුවෙන් තියන හැම ඉලක්කයක්ම සාර්ථක කරගන්න ලැබේවා කියලා මම ප්‍රාර්ථනා කරනවා. 🎓

ඔයාලා බලාපොරොත්තු වෙන හැම හීනයක්ම මේ අවුරුද්දේ ඉටු වේවා!

— මම ඔයාලගේ නීති ගරුක IFSLS Bot 🤖😾`;
function colomboNow(){return new Date(new Date().toLocaleString("en-US",{timeZone:"Asia/Colombo"}))}
function startNewYearWish(sock){
  if(global.__newYearWishTimer) return;
  global.__newYearWishTimer=setInterval(async()=>{
    const now=colomboNow();
    const isTime = now.getFullYear()===2027 && now.getMonth()===0 && now.getDate()===1 && now.getHours()===0 && now.getMinutes()<15;
    if(!isTime || fs.existsSync("newyear2027_sent.json")) return;
    fs.writeFileSync("newyear2027_sent.json", JSON.stringify({startedAt:new Date().toISOString()}));
    for(const gid of GROUPS){
      try{
        if(fs.existsSync("newyear2027.jpg")) await sock.sendMessage(gid,{image:fs.readFileSync("newyear2027.jpg"),caption:TEXT});
        else await sock.sendMessage(gid,{text:TEXT});
        console.log("[NEWYEAR] sent",gid);
      }catch(e){console.error("[NEWYEAR] failed",gid,e?.message||e)}
      await new Promise(r=>setTimeout(r,8000));
    }
  },20000);
  console.log("🎉 [NEWYEAR WISH TIMER STARTED]");
}
async function sendNewYearWishTo(sock,gid){
  if(fs.existsSync("newyear2027.jpg")) await sock.sendMessage(gid,{image:fs.readFileSync("newyear2027.jpg"),caption:TEXT});
  else await sock.sendMessage(gid,{text:TEXT});
  console.log("[NEWYEAR TEST] sent",gid);
}
module.exports={startNewYearWish,sendNewYearWishTo};
