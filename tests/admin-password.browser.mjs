// Owner 2026-12-07: change a password from Management (concept docs/design-concepts/2026-12-07-admin-password-*.png).
// Synthetic Supabase only; no live data or writes.
import { createRequire } from "node:module";
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { nullConfig } from "./null-config.mjs";
const require=createRequire(process.env.NODE_PATH?join(process.env.NODE_PATH,"x"):import.meta.url);
const {chromium}=require("playwright");
const root=new URL("..",import.meta.url).pathname;
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".woff2":"font/woff2"};
const server=http.createServer((q,r)=>{const p=join(root,decodeURIComponent(q.url.split("?")[0]));if(!existsSync(p)){r.writeHead(404);return r.end();}r.writeHead(200,{"Content-Type":types[extname(p)]||"application/octet-stream"});r.end(readFileSync(p));}).listen(0);
const browser=nullConfig(await chromium.launch()),base="http://localhost:"+server.address().port;
let failures=0;const check=(ok,msg)=>{console.log((ok?"ok   ":"FAIL ")+msg);if(!ok)failures++;};
const KITCHEN="aaaaaaaa-1111-4111-8111-111111111111";
const members=[
 {user_id:KITCHEN,name:"Kitchen",email:"order@example.invalid",roles:["staff"],branches:["ottawa"],last_sign_in_at:"2026-12-06T17:10:00Z"},
 {user_id:"bbbbbbbb-2222-4222-8222-222222222222",name:"Owner",email:"owner@example.invalid",roles:["admin"],branches:[],last_sign_in_at:null},
 {user_id:"cccccccc-3333-4333-8333-333333333333",name:"Ottawa Orders",email:"orders@example.invalid",roles:["staff"],branches:["ottawa"],is_orders_account:true}
];
async function open(width){
 const page=await browser.newPage({viewport:{width,height:900}}),calls=[];
 await page.route("**/supabase-config.js*",r=>r.fulfill({contentType:"text/javascript",body:'window.AZAL_SUPABASE=Object.freeze({url:"https://fake.supabase.co",anonKey:"anon"});'}));
 await page.route("https://fake.supabase.co/**",r=>{
  const req=r.request(),u=new URL(req.url()),path=u.pathname,body=req.postData()||"";calls.push({path,method:req.method(),body,search:u.search});
  if(path.endsWith("/rpc/azal_is_admin"))return r.fulfill({json:true});
  if(path.endsWith("/rpc/azal_admin_team_list"))return r.fulfill({json:{members,invites:[],branches:[{slug:"ottawa",name:"Ottawa"}],orders_accounts:[]}});
  if(path.endsWith("/rpc/azal_admin_audit_recent"))return r.fulfill({json:[{action:"team_password_reset_completed",actor_name:"Owner",target_type:"user",target_id:KITCHEN,reason:"Forgot it",created_at:"2026-12-07T01:00:00Z"}]});
  if(path.endsWith("/rpc/azal_admin_own_password_changed"))return r.fulfill({status:204,body:""});
  if(path==="/functions/v1/admin-team-access")return r.fulfill({json:{status:"password_reset"}});
  if(path==="/auth/v1/token"){const b=JSON.parse(body||"{}");return b.password==="right-current-pw"?r.fulfill({json:{access_token:"T2",refresh_token:"R2",expires_in:3600,user:{id:"admin",email:"owner@example.invalid"}}}):r.fulfill({status:400,json:{error:"invalid_grant",error_description:"Invalid login credentials"}});}
  if(path==="/auth/v1/user"&&req.method()==="PUT")return r.fulfill({json:{id:"admin"}});
  if(path.endsWith("/user_roles"))return r.fulfill({json:[{role:"admin"}]});
  if(path.endsWith("/staff_branch_access"))return r.fulfill({json:[]});
  if(path.includes("/rpc/"))return r.fulfill({json:[]});
  return r.fulfill({json:[]});
 });
 await page.addInitScript(()=>{localStorage.setItem("azal-language","en");localStorage.setItem("azal-auth-v1",JSON.stringify({access_token:"T",refresh_token:"R",expires_at:4e12,user:{id:"admin",email:"owner@example.invalid"}}));});
 await page.goto(base+"/admin.html#more/team");
 await page.waitForSelector("#adminTeamMembers .admin-team-member",{timeout:8000});
 return {page,calls};
}
const edgeCalls=c=>c.filter(x=>x.path==="/functions/v1/admin-team-access");
for(const width of [320,390,1280]){
 const {page,calls}=await open(width);
 const cards=page.locator("#adminTeamMembers .admin-team-member");
 check(await cards.nth(0).locator(".ap-pw-btn").count()===1,width+": a staff member has a Password button");
 check(await cards.nth(1).locator(".ap-pw-btn").count()===0,width+": an Admin has no Password button");
 check(await cards.nth(2).locator(".ap-pw-btn").count()===0,width+": a branch Orders account keeps its own reset, no second button");
 check(await page.locator("#adminPwMineBtn").isVisible(),width+": My account shows Change my password");
 const audit=await page.textContent("#adminTeamAudit");
 check(audit.includes("Password changed"),width+": the audit row reads as a sentence");
 const opener=cards.nth(0).locator(".ap-pw-btn");
 await opener.click();
 const sheet=page.locator("#adminPwSheet .ap-sheet");
 check(await sheet.isVisible(),width+": the password sheet opens");
 check((await page.textContent("#adminPwSheet")).includes("New password for Kitchen"),width+": the sheet names the person");
 check(await page.evaluate(()=>document.activeElement&&document.activeElement.id==="adminPwNew"),width+": focus starts in the password field");
 const box=await sheet.boundingBox();
 if(width>=1100)check(Math.round(box.x+box.width)===width&&box.y===0&&box.width<=460,width+": desktop shows a side panel on the right");
 else check(Math.round(box.y+box.height)===900&&Math.round(box.width)===width,width+": phone shows a bottom sheet");
 check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+": no horizontal overflow with the sheet open");
 if(process.env.SHOTS)await page.screenshot({path:"/tmp/pwc/built-"+width+".png"});
 await page.click("#adminPwSet");
 check((await page.textContent("#adminPwSheet .ap-msg")).includes("12 characters")&&edgeCalls(calls).length===0,width+": an empty password is refused before any call");
 await page.click("#adminPwMake");
 const made=await page.inputValue("#adminPwNew");
 check(/^[A-Za-z]+-[A-Za-z]+-\d{4}-[A-Za-z]+-[A-Za-z]+$/.test(made)&&made.length>=12,width+": Make one for me fills a readable password ("+made.length+" chars)");
 await page.click("#adminPwSet");
 check((await page.textContent("#adminPwSheet .ap-msg")).includes("reason")&&edgeCalls(calls).length===0,width+": a reason is required before any call");
 await page.click('#adminPwSheet .ap-chip[data-reason="r_forgot"]');
 check(await page.getAttribute('#adminPwSheet .ap-chip[data-reason="r_forgot"]',"aria-pressed")==="true",width+": the chosen reason is marked pressed");
 await page.click("#adminPwSet");
 await page.waitForSelector("#adminPwSheet",{state:"detached"});
 const e=edgeCalls(calls).map(x=>JSON.parse(x.body));
 check(e.length===1&&e[0].action==="team_password"&&e[0].user_id===KITCHEN&&e[0].password===made&&e[0].reason==="Forgot it",width+": one team_password call with the user, password and reason");
 check((await page.textContent("#adminPwDone")).includes("Kitchen’s password was changed"),width+": a done message names who changed");
 check(!(await page.textContent("body")).includes(made),width+": the new password is not left on the page");
 // Escape closes and focus goes back to the button.
 await opener.click(); await page.keyboard.press("Escape");
 check(await page.locator("#adminPwSheet").count()===0&&await page.evaluate(()=>document.activeElement&&document.activeElement.classList.contains("ap-pw-btn")),width+": Escape closes the sheet and focus returns to Password");
 // Backdrop closes too.
 await opener.click(); await page.mouse.click(5,5);
 check(await page.locator("#adminPwSheet").count()===0,width+": tapping outside closes the sheet");
 // My own password.
 await page.click("#adminPwMineBtn");
 await page.fill("#adminPwCur","wrong-pw"); await page.fill("#adminPwMine","new-password-123"); await page.fill("#adminPwMine2","new-password-124");
 await page.click("#adminPwMineSave");
 check((await page.textContent("#adminPwSheet .ap-msg")).includes("not the same")&&!calls.some(x=>x.path==="/auth/v1/user"),width+": two different new passwords are refused");
 await page.fill("#adminPwMine2","new-password-123"); await page.click("#adminPwMineSave");
 await page.waitForFunction(()=>(document.querySelector("#adminPwSheet .ap-msg")||{}).textContent==="The current password is not right.");
 check(!calls.some(x=>x.path==="/auth/v1/user"),width+": a wrong current password changes nothing");
 await page.fill("#adminPwCur","right-current-pw"); await page.click("#adminPwMineSave");
 await page.waitForSelector("#adminPwSheet",{state:"detached"});
 const put=calls.find(x=>x.path==="/auth/v1/user"&&x.method==="PUT");
 check(!!put&&JSON.parse(put.body).password==="new-password-123",width+": the new password is set with the signed-in session");
 check(calls.some(x=>x.path.endsWith("/rpc/azal_admin_own_password_changed")),width+": the own change is logged");
 check((await page.textContent("#adminPwDone")).includes("Your password was changed"),width+": a done message confirms it");
 await page.close();
}
await browser.close();server.close();
if(failures){console.error(failures+" failure(s)");process.exit(1);}
console.log("admin-password browser checks passed");
