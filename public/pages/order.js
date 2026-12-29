// what Enter does in an amount box: go back to search, or select the next product
let autoNext=!!localStorage.getItem('autoNext');
// saves a new receipt (no = 0) or changes an old one
function saveOrder(no){
  if(saving)return;
  if(!no&&!Object.values(items).some(q=>q>0))return toast('আগে পরিমাণ দিন।',false);
  saving=true;const key0=draftKey();
  send('order',{date:$('date').value,branch,no,items:Object.fromEntries(inOrder().map(c=>[' '+c,items[c]]))},no?`রিসিপ্ট নং ${bn(no)} বদলাতে পাসওয়ার্ড দিন`:undefined,j=>{
    drafts.delete(key0);seqs.delete(key0);if(no)forgetTyped(key0+'|');
    const empty=!Object.values(items).some(q=>q>0);cur=0;memoNo=empty?0:j.no;listNo=empty?-1:j.no;listBr=empty?-1:branch;
    return empty?`রিসিপ্ট নং ${bn(j.bno)} বাতিল হয়েছে।`:`রিসিপ্ট নং ${bn(j.bno)} সেভ হয়েছে।`;
  }).then(()=>$('find')?.focus()).finally(()=>saving=false);
}
// deletes one receipt only: saving it with no products cancels it
function deleteSlip(no){
  if(saving)return;
  saving=true;const date=$('date').value,br=branch,n=bn(num(no)),key=date+'|'+br+'|'+no;
  send('order',{date,branch:br,no,items:{}},`${B[br-1]}-এর রিসিপ্ট নং ${n} ডিলিট করতে পাসওয়ার্ড দিন`,()=>{
    drafts.delete(key);seqs.delete(key);forgetTyped(key+'|');
    Object.keys(RATES).filter(k=>k.startsWith(key+'|')).forEach(k=>delete RATES[k]);saveRates();
    if(cur===no)cur=0;
    if(memoNo===no)memoNo=0;
    if(listNo===no){listNo=-1;listBr=-1}
    return `রিসিপ্ট নং ${n} ডিলিট হয়েছে।`;
  }).finally(()=>saving=false);
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-dslip]');if(b)deleteSlip(+b.dataset.dslip)});
// Ctrl+Shift+S: choose the branch to save this order to (click, or press 1-6)
function saveTo(){
  if(cur)return toast(`এটি পুরোনো রিসিপ্ট নং ${bn(num(cur))}। “রিসিপ্ট আপডেট” বোতাম চাপুন।`,false);
  if(!Object.values(items).some(q=>q>0))return toast('আগে পরিমাণ দিন।',false);
  const d=document.createElement('dialog');
  d.innerHTML=`<form method="dialog"><p>কোন শাখায় সেভ করবেন?</p>${B.map((n,i)=>`<button class="btn pick" value="${i+1}">${bn(i+1)}. ${n}${slipNos(i+1).length?` (রিসিপ্ট ${bn(slipNos(i+1).length)} টি)`:''}</button>`).join('')}<button class="btn pick" value="">বাতিল</button></form>`;
  d.onkeydown=e=>{const n='123456'.indexOf(e.key);if(e.key.length===1&&n>=0){e.preventDefault();d.close(String(n+1))}};
  d.onclose=()=>{const n=+d.returnValue;d.remove();if(!n)return;const s=inOrder();branch=n;seqs.set(draftKey(),s);show();saveOrder(0)};
  document.body.append(d);d.showModal();
}
// Search: matches the spelling, the sound (Banglish: "batar bon") and small typos
const BN='কkখkগgঘgঙngচcছcজjঝjঞnটtঠtডdঢdণnতtথtদdধdনnপpফfবbভbমmযjরrলlশsষsসsহhড়rঢ়rয়yৎtংng';
const latin=w=>w.normalize('NFC').replace(/[\u0980-\u09ff]/g,c=>{const i=BN.indexOf(c);return i<0?(/[অ-ঔা-ৌ]/.test(c)?'a':''):BN.slice(i+1).match(/^[a-z]*/)[0]});
const sound=w=>{const t=latin(w).replace(/ph/g,'f').replace(/x/g,'ks').replace(/[cq]/g,'k').replace(/v/g,'b').replace(/z/g,'j').replace(/(?!^)h/g,'').replace(/(.)\1+/g,'$1');
  return (/^[aeiou]/.test(t)?'a':'')+t.replace(/[aeiouwy]/g,'')};
function typos(a,b){ // how many letters differ
  let r=[...Array(b.length+1).keys()];
  for(let i=1;i<=a.length;i++){const n=[i];for(let j=1;j<=b.length;j++)n[j]=Math.min(n[j-1]+1,r[j]+1,r[j-1]+(a[i-1]!==b[j-1]));r=n}
  return r[b.length];
}
function match(q,w){ // lower is better, 9 is no match
  if(w.startsWith(q))return 0;
  if(w.includes(q))return 1;
  if(/\d/.test(q))return 9;
  const x=sound(q),y=sound(w);
  if(x.length>1&&x===y)return 2;
  if(x.length>1&&y.startsWith(x))return 3;
  if(q.length>3&&typos(q,w)<=(q.length>6?2:1))return 4;
  if(x.length>2&&x[0]===y[0]&&typos(x,y.slice(0,x.length))<=1)return 5;
  return 9;
}
function search(v){
  const q=v.toLowerCase().replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d)).split(/\s+/).filter(Boolean);
  const list=[...document.querySelectorAll('#view .row')].map(r=>{
    const w=r.dataset.s.split(/[^0-9a-z\u0980-\u09ff]+/).filter(Boolean);w.push(w.slice(1).join(''));
    const m=q.map(t=>Math.min(...w.map(x=>match(t,x))));
    return {r,hits:m.filter(n=>n<9).length,score:m.reduce((a,b)=>a+b,0)};
  });
  const best=Math.max(0,...list.map(o=>o.hits)); // all words if possible, else as many as match
  // the loosest "maybe" matches show only when nothing closer exists
  const loose=5*q.length,close=list.some(o=>o.hits===best&&o.score<loose);
  for(const o of list){o.r.hidden=q.length>0&&(!best||o.hits<best||(close&&o.score>=loose));o.r.dataset.score=o.score}
}
// the order chart keeps products in the order they were added: the newest one is last
const seqs=new Map();
function inOrder(){
  const k=draftKey(),old=seqs.get(k)??(cur?data.slips.filter(x=>x.no===cur&&x.branch===branch&&x.date===$('date').value).map(x=>x.code):[]);
  const s=[...old.filter(c=>items[c]>0),...Object.keys(items).map(Number).filter(c=>items[c]>0&&!old.includes(c))];
  seqs.set(k,s);return s;
}
function setQty(c,q){inOrder();items[c]=q>0?Math.round(q*1000)/1000:0;drafts.set(draftKey(),{...items});side()}
function side(){
  const list=inOrder().map(c=>P.find(p=>p.code===c)).filter(Boolean);
  $('side').innerHTML=table([`অর্ডার চার্ট · রিসিপ্ট নং ${bn(cur?num(cur):nextNum())}`,'পরিমাণ'],list.map(p=>`<tr><td>${name(p.code)}<td><div class="qc"><button class="btn" data-cm="${p.code}" aria-label="কমান">−</button><input autocomplete="off" type="number" min="0" step="any" data-cq="${p.code}" value="${items[p.code]}"><button class="btn" data-cp="${p.code}" aria-label="বাড়ান">+</button><span>${unit(p.code)}</span><button class="btn" data-cx="${p.code}" aria-label="বাদ দিন">×</button></div>`).concat(list.length?`<tr><th>মোট পণ্য<th>${bn(list.length)} টি`:[]));
}
document.addEventListener('change',e=>{const c=e.target.dataset.cq;if(c!==undefined)setQty(c,+e.target.value)});
function orderPage(){
  let h='';
  h=`<div class="osplit"><div><div class="bar"><select id="br">${B.map((n,i)=>`<option value="${i+1}" ${i+1===branch?'selected':''}>${n}</option>`).join('')}</select><input autocomplete="off" id="find" placeholder="নাম বা কোড খুঁজুন"><button class="btn main" id="save">${cur?`রিসিপ্ট নং ${bn(num(cur))} আপডেট করুন`:'অর্ডার সেভ করুন'}</button></div>`+
    `<div class="card slipbar${cur?' old':''}"><b>${cur?`পুরোনো রিসিপ্ট নং ${bn(num(cur))} বদলাচ্ছেন`:`নতুন অর্ডার — রিসিপ্ট নং ${bn(nextNum())}`}</b><div class="bar"><span>${B[branch-1]}-এর এই দিনের রিসিপ্ট:</span>${slipNos().map(n=>`<span class="slip"><button class="btn${n===cur?' main':''}" data-slip="${n}">রিসিপ্ট নং ${bn(num(n))}</button><button class="btn del" data-dslip="${n}" title="রিসিপ্ট নং ${bn(num(n))} ডিলিট" aria-label="রিসিপ্ট নং ${bn(num(n))} ডিলিট">${IC.trash}</button></span>`).join('')||'<span>এখনো নেই</span>'}<button class="btn${cur?'':' main'}" data-slip="0">+ নতুন অর্ডার</button><button class="btn" id="emode" title="চাপলে সিস্টেম বদলাবে">⇄ ${autoNext?'অটো সিলেক্ট সিস্টেম':'সার্চ সিস্টেম'}</button></div><small>${cur?'পরিমাণ বদলে “আপডেট” চাপুন। বাদ দিতে পরিমাণে ০ দিন।':'একই শোরুম থেকে আবার অর্ডার এলে নতুন রিসিপ্ট হিসেবে সেভ হবে। পুরোনোটা বদলাতে তার বোতাম চাপুন।'}</small></div>`+
    table(['পণ্য','দাম / একক','পরিমাণ'],[...P].sort((a,b)=>formPos(a)-formPos(b)).map(p=>`<tr class="row" data-s="${p.code} ${esc(p.bn+' '+p.en).toLowerCase()}"><td>${name(p.code)}<td>${price(p.code)}<td><input autocomplete="off" type="number" min="0" step="any" data-c="${p.code}">`))+'</div><aside id="side"></aside></div>';
  return h;
}
