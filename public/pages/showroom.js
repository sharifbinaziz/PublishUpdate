// showroom memo: only products in this showroom's saved order; removing affects the receipt only
const typed={},removed=new Set(),no=i=>bn(i+1).padStart(2,'০');
const key=r=>$('date').value+'|'+branch+'|'+memoNo+'|'+r.c;
const ordered=()=>{const o=slipItems(memoNo);
  const list=P.filter(p=>p.code in o).map(p=>({c:p.code,n:p.bn||p.en,r:p.price??'',b:p.price??''}));
  Object.keys(o).forEach(c=>{if(!list.some(x=>x.c===+c))list.push({c:+c,n:bn(c),r:'',b:''})});
  return list.map(x=>({...x,q:typed[key(x)]??o[x.c],r:RATES[key(x)]??x.r}))};
const forgetTyped=prefix=>Object.keys(typed).filter(k=>k.startsWith(prefix)).forEach(k=>delete typed[k]);
const memoRows=()=>ordered().filter(r=>!removed.has(key(r)));
function fill(){
  let sumTk=0,sl=0;
  const lines=memoRows().map((r,i)=>{
    const a=r.q!==''&&r.r!==''?+(r.q*r.r).toFixed(2):0;sumTk+=a;
    $('amt'+i).textContent=a?bn(a):'';
    return r.q?`<tr><td>${no(sl++)}<td class="nm">${esc(r.n)}<td>${bn(r.q)}<td>${r.r!==''?bn(r.r):''}<td>${a?bn(a):''}`:'';
  });
  const total=sumTk?bn(+sumTk.toFixed(2)):'';
  $('mtotal').textContent=total;
  const save=$('msave'),old=slipItems(memoNo);if(save)save.disabled=!ordered().some(r=>r.q!==''&&+r.q!==old[r.c]);
  $('memo').innerHTML=`<img src="receipt-logo.png" alt="বাগদাদ ব্রেড ফ্যাক্টরি"><p>Phone: 02-41380278<br>bagdadbreadfactory.com</p>
<div class="line"><span id="ptime">${stamp()}</span><span>শোরুম রিসিপ্ট</span></div><p style="font-size:30px">রিসিপ্ট নং: ${memoNo?bn(num(memoNo)):'—'}</p><p>শোরুম: ${B[branch-1]}</p>
<table class="box"><tr><th>সংখ্যা<th>বিবরণ<th>পরিমাণ<th>দর<th>টাকা</tr>${lines.join('')}<tr class="sum"><th colspan="4">মোট<td>৳${total||bn(0)}</tr></table><p class="end">ধন্যবাদ!</p>${CREDIT}`;
}
// saves the quantities changed on the showroom receipt page; the server notes the change for the dashboard
function saveMemo(){
  if(saving||!memoNo)return;
  const no=memoNo,old=slipItems(no),q={};
  ordered().forEach(r=>q[r.c]=r.q===''?old[r.c]:+r.q);
  if(Object.values(q).some(v=>v<0))return toast('পরিমাণ ০-এর কম হতে পারে না।',false);
  if(!Object.values(q).some(v=>v>0))return toast('সব পণ্যের পরিমাণ ০ দেওয়া যাবে না।',false);
  const codes=data.slips.filter(s=>s.no===no&&s.branch===branch&&s.date===$('date').value).map(s=>s.code);
  const date=$('date').value,draft=date+'|'+branch+'|'+no,mine=draft+'|';
  saving=true;
  send('order',{date,branch,no,memo:1,items:Object.fromEntries(codes.map(c=>[' '+c,q[c]]))},`রিসিপ্ট নং ${bn(num(no))} বদলাতে পাসওয়ার্ড দিন`,j=>{
    forgetTyped(mine);drafts.delete(draft);seqs.delete(draft);
    return `রিসিপ্ট নং ${bn(j.bno)} সেভ হয়েছে।`;
  }).finally(()=>saving=false);
}
// changing a rate saves it at once; emptying the box brings back the product's price
document.addEventListener('input',e=>{
  const i=e.target.dataset.mr;if(i===undefined)return;
  const r=memoRows()[i],k=key(r),v=e.target.value;
  if(v===''||+v<0||+v===r.b)delete RATES[k];else RATES[k]=+v;
  saveRates();fill();
});
document.addEventListener('change',e=>{if(e.target.dataset.mr!==undefined)show()});
function showroomPage(){
  let h='';
    const nos=slipNos();if(!nos.includes(memoNo))memoNo=nos.at(-1)||0;
    const rows=memoRows();
    h=`<div class="bar"><select id="br">${B.map((n,i)=>`<option value="${i+1}" ${i+1===branch?'selected':''}>${n}</option>`).join('')}</select><select id="slip">${nos.map(n=>`<option value="${n}" ${n===memoNo?'selected':''}>রিসিপ্ট নং ${bn(num(n))}</option>`).join('')||'<option value="0">রিসিপ্ট নেই</option>'}</select><button class="btn main" onclick="print()">${IC.print} রিসিপ্ট প্রিন্ট</button><button class="btn main" id="msave" disabled>পরিবর্তন সেভ করুন</button>${ordered().length>rows.length?`<button class="btn" data-undo="1">${IC.undo} বাদ দেওয়া পণ্য ফেরত আনুন</button>`:''}</div>`+
    table(['সংখ্যা','বিবরণ','পরিমাণ','দর','টাকা',''],rows.map((r,i)=>`<tr><td>${no(i)}<td>${esc(r.n)}<td><input autocomplete="off" type="number" min="0" step="any" data-mq="${i}" value="${r.q}"><td><input autocomplete="off" type="number" min="0" step="any" data-mr="${i}" value="${r.r}" aria-label="দর"><td id="amt${i}"><td><button class="btn" data-mx="${i}">${IC.x} বাদ দিন</button>`).concat('<tr><th colspan="4">মোট<th id="mtotal"><th>'))+'<div class="receipt memo" id="memo"></div>';
  return h;
}
