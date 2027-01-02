document.fonts.load('15px Kalpurush'); // load the receipt font before the first print
document.fonts.load("15px 'DejaVu Sans'");document.fonts.load("bold 15px 'DejaVu Sans'");
const B=[]; // branch names, filled by pages/branches.js
const dmy=d=>d.split('-').reverse().join('/').replace(/\d/g,n=>bn(n));
// receipt date: the day the order is for (not the printing day), without time
const stamp=()=>dmy($('date').value);
onbeforeprint=()=>{const e=document.getElementById('ptime');if(e)e.textContent=stamp()};
const PAGES={dash:'ড্যাশবোর্ড',order:'নতুন অর্ডার',list:'কারখানার তালিকা',supply:'সাপ্লাই',memo:'শোরুম রিসিপ্ট',prods:'পণ্য',branches:'শাখা'};
const svg=d=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const IC={cal:svg('M4 6h16v14H4zM4 10h16M8 3v5M16 3v5'),shop:svg('M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6'),box:svg('M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10'),trash:svg('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'),print:svg('M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7z'),undo:svg('M9 5L4 10l5 5M4 10h10a6 6 0 0 1 0 12'),x:svg('M6 6l12 12M18 6L6 18'),lock:svg('M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4'),check:svg('M5 12l5 5 9-10')};
const bn=n=>Number(n).toLocaleString('bn-BD',{useGrouping:false}),U={piece:'পিস',kg:'কেজি',pack:'প্যাকেট',litre:'লিটার'};
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"]/g,c=>`&#${c.charCodeAt()};`);
let page='dash',data={orders:[],products:[],slips:[]},cur=0,memoNo=0,listNo=-1,listBr=-1,saving=false,P=[],CUR=[],branch=1,items={};
const drafts=new Map(),draftKey=()=>$('date').value+'|'+branch+'|'+cur; // unsaved quantities, per date and showroom
// rates adjusted on a showroom receipt, kept on this computer. key: date|showroom|receipt|code
const RATES=JSON.parse(localStorage.getItem('slipRates')||'{}'),saveRates=()=>localStorage.setItem('slipRates',JSON.stringify(RATES));
const rateKey=s=>s.date+'|'+s.branch+'|'+s.no+'|'+s.code;
// money at the product's current price, or the adjusted receipt rate
const money=rows=>+rows.reduce((s,o)=>{
  const base=(CUR.find(p=>p.code===o.code)||data.day?.find(p=>p.date===o.date&&p.code===o.code))?.price||0;
  // a showroom total has no receipt number, so take the differences from its receipts
  const parts=o.no!==undefined?[o]:data.slips.filter(x=>x.date===o.date&&x.branch===o.branch&&x.code===o.code);
  return s+o.qty*base+parts.reduce((t,x)=>t+(rateKey(x) in RATES?x.qty*(RATES[rateKey(x)]-base):0),0);
},0).toFixed(2);
$('date').value=new Date(Date.now()+30*36e5).toISOString().slice(0,10); // tomorrow, Dhaka
async function load(){
  try{
    const r=await fetch('/api/data?date='+$('date').value);if(!r.ok)throw 0;data=await r.json();setBranches(data.branches);
    const m=new Map(PRODUCTS.map(p=>[p.code,p]));
    data.products.forEach(p=>p.deleted?m.delete(p.code):m.set(p.code,p));
    const full=p=>({...p,price:p.price??PRICES[p.code],cat:p.cat??catOf(p.code)}),order=(a,b)=>a.cat-b.cat||pos(a)-pos(b)||a.code-b.code;
    CUR=[...m.values()].map(full).sort(order); // today's product list
    const d=new Map(CUR.map(p=>[p.code,p]));
    (data.day||[]).filter(p=>p.date===$('date').value).forEach(p=>{const now=d.get(p.code);d.set(p.code,now?{...now,price:now.price??p.price}:p)});
    P=[...d.values()].sort(order);pick();show(); // current product info everywhere; a removed product stays on its old receipts
  }catch{$('msg').textContent='চালু করা যায়নি। “Start Bagdad Factory.bat” ফাইল দিয়ে সফটওয়্যারটি খুলুন।'}
}
const today=()=>data.orders.filter(o=>o.date===$('date').value);
// receipts of the chosen showroom and date
const slipNos=(br=branch)=>[...new Set(data.slips.filter(s=>s.branch===br&&s.date===$('date').value).map(s=>s.no))].sort((a,b)=>a-b);
const slipItems=no=>Object.fromEntries(data.slips.filter(s=>s.no===no&&s.branch===branch&&s.date===$('date').value).map(s=>[s.code,s.qty]));
// the number people see: each showroom counts its own receipts
const num=no=>data.slips.find(s=>s.no===no&&s.date===$('date').value)?.bno??no,nextNum=()=>data.next?.[branch]||1;
const pick=()=>{if(!slipNos().includes(cur))cur=0;items={...(drafts.get(draftKey())??(cur?slipItems(cur):{}))}};
const name=c=>{const p=P.find(p=>p.code===c);return p?`${bn(c)} · ${esc(p.bn||p.en)}`:bn(c)};
const unit=c=>U[P.find(p=>p.code===c)?.unit]||'';
const price=c=>{const p=P.find(p=>p.code===c);return p?.price!=null?`৳${bn(p.price)} / ${U[p.unit]}`:'—'};
const catOf=c=>{const i=CATS.findIndex(x=>x[1].includes(c));return i<0?CATS.length-1:i};
const pos=p=>{const i=CATS[p.cat][1].indexOf(p.code);return i<0?999:i};
const grouped=(list,row,cols)=>list.map((p,i)=>(p.cat!==list[i-1]?.cat?`<tr class="cat"><th colspan="${cols}">${CATS[p.cat][0]}</th></tr>`:'')+row(p));
// new order page: no categories; the serial of the printed demand form, then the rest.
// A code, or a name pattern (spaces ignored) for items that are not in the built-in product list
const FORM=[
  // left side: butter bun to donut
  144,153,149,175,176,179,177,170,171,656,173,880,162,155,168,163,161,160,159,158,167,156,157,180,174,172,178,787,150,152,
  // right side: hot chicken / sub burger to lemon barfi
  [165,/^(হটচিকেন|(চিকেন)?সাববার্গার)$/],654,166,/^[সশ]াসলিক$/,145,146,154,147,102,101,148,/^এসপিফ্রুটকেক$/,111,[112,/^কালোজাম$/],879,106,982,528,629,115,/^এসপিদ[ইঈ]$/,116,471,863,743,478,833,104,769
].map(x=>[x].flat());
const formPos=p=>{ // the name is tried first, so a product added with that name takes its place
  const n=(p.bn||'').normalize().replace(/[\s\u200c\u200d\u09cd-]/g,'');
  let i=FORM.findIndex(x=>x.some(m=>m instanceof RegExp&&m.test(n)));
  if(i<0)i=FORM.findIndex(x=>x.includes(p.code));
  return i<0?FORM.length:i};
// the products in the form's serial, for the receipts
const inForm=()=>[...P].sort((a,b)=>formPos(a)-formPos(b));
// small credit line at the bottom of every printed page
const CREDIT='<p class="credit">Powered by Shadman · sharifbinaziz.web.app</p>';
const sum=(rows,k)=>rows.reduce((t,o)=>(t[o[k]]=+((t[o[k]]||0)+o.qty).toFixed(2),t),{});
async function send(path,body,warn,done){
  const go=pass=>fetch('/api/'+path,{method:'POST',headers:pass?{'x-pass':encodeURIComponent(pass)}:{},body:JSON.stringify(body)});
  // a saved receipt is changed or deleted only after permission
  if(path==='order'&&body.no&&!await permit(Object.values(body.items).some(q=>q>0)?'আগে সেভ করা এই অর্ডারটি বদলাবেন?':'আগে সেভ করা এই অর্ডারটি ডিলিট করবেন?'))return;
  const old=path==='product'&&!body.deleted?CUR.find(p=>p.code===body.code):undefined,was=old?.price;
  // changing a product also changes the saved receipts, so ask first
  if(old&&['bn','en','unit','price','cat'].some(k=>String(old[k]??'')!==String(body[k]??''))&&!await permit(`${name(body.code)} পণ্যের তথ্য বদলাবেন? আগে সেভ করা রিসিপ্টগুলোতেও এই পরিবর্তন হবে।`))return;
  try{
  let r=await go();
  if(r.status===401){const pass=await ask(warn);if(pass===null)return;r=await go(pass)}
  const text=r.ok?(done?done(await r.json()):'হয়ে গেছে।'):r.status===401?'পাসওয়ার্ড ভুল। কিছু বদলানো হয়নি।':'সেভ হয়নি। তথ্য ঠিক আছে কিনা দেখুন।';
  if(r.ok&&was!==undefined&&+body.price!==+was){Object.keys(RATES).filter(k=>k.endsWith('|'+body.code)).forEach(k=>delete RATES[k]);saveRates()}
  if(r.ok)await load();toast(text,r.ok);
  }catch{toast('সেভ হয়নি। সফটওয়্যারটি চালু আছে কিনা দেখুন।',false)}
}
function permit(text){
  const d=document.createElement('dialog');
  d.innerHTML=`<form method="dialog"><p>${text}</p><button class="btn main" value="ok">হ্যাঁ</button> <button class="btn" value="" autofocus>না</button></form>`;
  document.body.append(d);d.showModal();
  return new Promise(res=>d.onclose=()=>{res(d.returnValue==='ok');d.remove()});
}
let toastTimer;
function toast(text,ok){
  $('toast')?.remove();clearTimeout(toastTimer);
  const t=document.createElement('div');t.id='toast';t.className=ok?'':'bad';t.setAttribute('role','status');
  t.innerHTML=`<i>${ok?IC.check:'!'}</i><span>${text}</span><button aria-label="বন্ধ করুন">×</button>`;
  t.querySelector('button').onclick=()=>t.remove();
  document.body.append(t);toastTimer=setTimeout(()=>t.remove(),3000);
}
function ask(warn='বদলাতে বা মুছতে পাসওয়ার্ড দিন'){
  const d=document.createElement('dialog');
  d.innerHTML=`<form method="dialog"><p>${IC.lock} ${warn}</p><input autocomplete="off" type="text" class="secret" spellcheck="false" inputmode="numeric" autofocus> <button class="btn main" value="ok">ঠিক আছে</button> <button class="btn" value="">বাতিল</button></form>`;
  document.body.append(d);d.showModal();
  return new Promise(res=>d.onclose=()=>{res(d.returnValue?d.querySelector('input').value:null);d.remove()});
}
const day=d=>new Date(d+'T00:00').toLocaleDateString('bn-BD',{day:'numeric',month:'long'});
const card=(icon,label,value,cls='')=>`<div class="card ${cls}"><i>${icon}</i><br>${label}<b>${value}</b></div>`;
const table=(h,rows)=>`<div class="card scroll"><table><tr>${h.map(x=>`<th>${x}`).join('')}</tr>${rows.join('')||'<tr><td colspan="9">এখনো কিছু নেই</tr>'}</table></div>`;
function show(){
  const t=today(),total=sum(t,'code');
  checkBranch();
  $('title').textContent=PAGES[page];$('msg').textContent='';$('bndate').textContent=day($('date').value);
  const v=$('view');if(v.dataset.p!==page){v.dataset.p=page;v.classList.remove('in');void v.offsetWidth;v.classList.add('in')}
  $('menu').innerHTML=Object.entries(PAGES).map(([k,v])=>`<button data-go="${k}" class="${k===page?'on':''}">${v}</button>`).join('');
  const h={dash:dashPage,order:orderPage,list:factoryPage,supply:supplyPage,memo:showroomPage,prods:productsPage,branches:branchesPage}[page](t,total);
  $('view').innerHTML=h;
  if(page==='memo')fill();
  if(page==='order')side();
}
