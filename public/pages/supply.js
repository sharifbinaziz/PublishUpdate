// supply of outside (bought-in, barcoded) products from factory to showroom. Our own products are not used here.
// Saved on this computer.  ITEMS: barcode -> {name, price}
const stored=(k,def)=>JSON.parse(localStorage.getItem(k))||def,keep=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const ITEMS=stored('outsideItems',{}),DRAFTS=stored('supplyDrafts',{}),SLIPS=stored('supplyReceipts',[]);
const supplyKey=()=>$('date').value+'|'+branch;
const draft=()=>DRAFTS[supplyKey()]||[]; // [{code, qty}] in the order scanned
const daySlips=()=>SLIPS.filter(s=>s.date===$('date').value&&s.branch===branch);
let sel=0,lastScan='';
const focusScan=()=>$('scan')?.focus({preventScroll:true});
const digits=v=>v.trim().replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d));
function setDraft(rows){DRAFTS[supplyKey()]=rows;keep('supplyDrafts',DRAFTS)}
function addScan(code){
  const rows=draft(),r=rows.find(r=>r.code===code);
  r?r.qty=+(r.qty+1).toFixed(3):rows.push({code,qty:1});
  setDraft(rows);lastScan=code;sel=0;show();focusScan();
}
function scanned(text){
  const t=digits(text);if(!t)return;
  if(ITEMS[t])return addScan(t);
  if(P.some(p=>String(p.code)===t))return toast('এটি আমাদের পণ্যের কোড। এখানে শুধু বাইরের পণ্য।',false);
  newItem(t);
}
// a barcode seen for the first time: name and price are asked once
function newItem(t){
  const d=document.createElement('dialog');
  d.innerHTML=`<form method="dialog"><p>নতুন বারকোড <b>${esc(t)}</b></p><p><input autocomplete="off" name="n" placeholder="পণ্যের নাম" required autofocus> <input autocomplete="off" name="p" type="number" min="0" step="any" placeholder="দাম (৳)" required></p><button class="btn main" value="ok">ঠিক আছে</button> <button class="btn" value="" formnovalidate>বাতিল</button></form>`;
  d.onclose=()=>{
    const f=d.querySelector('form'),name=f.n.value.trim(),price=+f.p.value,ok=d.returnValue==='ok';d.remove();focusScan();
    if(!ok||!name)return;
    ITEMS[t]={name,price};keep('outsideItems',ITEMS);addScan(t);
  };
  document.body.append(d);d.showModal();
}
function saveSupply(){
  const rows=draft().filter(r=>r.qty>0);
  if(!rows.length)return toast('আগে পণ্য স্ক্যান করুন।',false);
  const no=SLIPS.reduce((m,s)=>Math.max(m,s.no),0)+1;
  // names and prices are copied, so a later price change leaves this receipt as it was
  SLIPS.push({no,date:$('date').value,branch,items:rows.map(r=>({...ITEMS[r.code],qty:r.qty}))});
  keep('supplyReceipts',SLIPS);setDraft([]);sel=no;show();print();focusScan();
}
const words=n=>{
  const a='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '),b='- - twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  if(n<20)return a[n];
  if(n<100)return b[n/10|0]+(n%10?' '+a[n%10]:'');
  for(const[v,w]of[[1e7,'crore'],[1e5,'lakh'],[1e3,'thousand'],[100,'hundred']])if(n>=v)return words(Math.floor(n/v))+' '+w+(n%v?' '+words(n%v):'');
};
const taka=v=>{const p=Math.round(v*100);return words(Math.floor(p/100))+(p%100?' and '+words(p%100)+' paisa':'')};
const ADDRESS={'গুলবাগ':'Gulbag RA Mor, Koilarghar, Chattogram'};
function supplyReceipt(s){
  const total=s.items.reduce((t,x)=>t+x.qty*x.price,0),shop=BRANCHES.find(b=>b.id===s.branch)?.name;
  return `<div class="receipt supply"><img src="receipt-logo.png?v=2" alt="Bagdad Bread Factory"><p>${esc(ADDRESS[shop]||shop||'')}</p><p>Hot-Line : 02-41380278</p>
<div class="dash">INVOICE NO : ${s.no}<br>INVOICE DATE : ${s.date.split('-').reverse().join('/')}</div>
<table><tr><th>Qty<th>Item<th>Price<th>Total</tr>${s.items.map(x=>`<tr><td>${x.qty}<td class="nm">${esc(x.name)}<td>${x.price}<td>${+(x.qty*x.price).toFixed(2)}`).join('')}</table>
<div class="amt"><span>Sub-Total:</span><span>${total.toFixed(2)}</span></div><div class="amt"><span>Net Amount:</span><span>${total.toFixed(2)}</span></div>
<div>In Word: Taka. ${taka(total)} only.</div>${CREDIT}</div>`;
}
function supplyPage(){
  const rows=draft(),slips=daySlips();
  const shown=slips.find(s=>s.no===sel);
  const total=rows.reduce((t,r)=>t+r.qty*ITEMS[r.code].price,0);
  return `<div class="bar"><select id="br">${branchOptions(activeIds(),branch)}</select><input autocomplete="off" id="scan" placeholder="বাইরের পণ্যের বারকোড স্ক্যান করুন" style="flex:1;min-width:230px"><button class="btn main" id="ssave">রিসিপ্ট সেভ ও প্রিন্ট</button></div>`+
    table(['পণ্য','বারকোড','দাম','পরিমাণ','টাকা',''],rows.map((r,i)=>{const x=ITEMS[r.code];return `<tr class="${r.code===lastScan?'last':''}"><td>${esc(x.name)}<td>${esc(r.code)}<td><input autocomplete="off" type="number" min="0" step="any" data-sp="${i}" value="${x.price}" aria-label="দাম"><td><input autocomplete="off" type="number" min="0" step="any" data-sq="${i}" value="${r.qty}" aria-label="পরিমাণ"><td>৳${bn(+(r.qty*x.price).toFixed(2))}<td><button class="btn" data-sx="${i}">${IC.x} বাদ দিন</button>`}).concat(rows.length?`<tr><th colspan="4">মোট<th>৳${bn(+total.toFixed(2))}<th>`:[]))+
    (slips.length?`<div class="bar"><select id="sslip"><option value="0">সেভ করা রিসিপ্ট (${bn(slips.length)} টি)</option>${slips.map(s=>`<option value="${s.no}" ${s.no===sel?'selected':''}>রিসিপ্ট নং ${bn(s.no)}</option>`).join('')}</select>${shown?`<button class="btn main" onclick="print()">${IC.print} আবার প্রিন্ট</button><button class="btn" id="sdel">${IC.trash} ডিলিট</button>`:''}</div>`:'')+
    (shown?supplyReceipt(shown):'');
}
document.addEventListener('click',e=>{
  if(page!=='supply')return;
  if(e.target.closest('[data-go="supply"]'))return focusScan();
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.sx){const rows=draft();rows.splice(+b.dataset.sx,1);setDraft(rows);show();focusScan()}
  if(b.id==='ssave')saveSupply();
  if(b.id==='sdel')permit(`রিসিপ্ট নং ${bn(sel)} ডিলিট করবেন?`).then(ok=>{if(!ok)return;SLIPS.splice(SLIPS.findIndex(s=>s.no===sel),1);keep('supplyReceipts',SLIPS);sel=0;show()});
});
document.addEventListener('change',e=>{
  const {sq,sp}=e.target.dataset,v=e.target.value;
  if(sq!==undefined||sp!==undefined){
    const rows=draft();
    if(v!==''&&+v>=0){
      if(sq!==undefined){rows[sq].qty=+(+v).toFixed(3);setDraft(rows)}
      else{ITEMS[rows[sp].code].price=+v;keep('outsideItems',ITEMS)}
    }
    show();
  }
  if(e.target.id==='sslip'){sel=+v;show()}
  if(e.target.id==='br'||e.target.id==='date'){sel=0;setTimeout(focusScan)}
});
document.addEventListener('keydown',e=>{
  if(page!=='supply'||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]'))return;
  const t=e.target;
  if(e.key==='Enter'){
    if(t.id==='scan'){e.preventDefault();const v=t.value;t.value='';scanned(v)}
    else if(t.dataset.sq||t.dataset.sp){e.preventDefault();t.blur();focusScan()}
  }
  // a scan made while nothing is selected still goes into the scan box (P stays the print key)
  else if(/^\d$/.test(e.key)&&!t.matches('input,select'))focusScan();
});
