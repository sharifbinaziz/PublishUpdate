// showroom receipts changed on this date, for the admin
const editRows=()=>(data.edits||[]).map(e=>`<tr><td>${B[e.branch-1]}<td>নং ${bn(e.bno??e.no)}<td>${new Date(e.updated).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}<td>${JSON.parse(e.detail).map(([c,a,b])=>`${name(c)}: ${bn(a)} → <strong>${bn(b)}</strong> ${unit(c)}`).join('<br>')}`);
// A4 report for the chosen date (print window: choose "Save as PDF")
// one row per showroom: its receipts and money. Used by the dashboard and the A4 report
function shopSummary(t){
  const slips=data.slips.filter(x=>x.date===$('date').value);
  return shownIds().map(id=>{const i=id-1,n=B[i],r=t.filter(o=>o.branch===i+1),mine=slips.filter(x=>x.branch===i+1);
    const list=[...new Set(mine.map(x=>x.no))].sort((a,b)=>a-b).map(no=>{const x=mine.filter(y=>y.no===no);return `নং ${bn(x[0].bno??no)}: ৳${bn(money(x))}`});
    return{n,i,count:r.length,m:money(r),list}});
}
// every receipt of the date, one row each
const receiptRows=()=>Object.values(data.slips.filter(x=>x.date===$('date').value).reduce((a,x)=>((a[x.no]??=[]).push(x),a),{})).sort((a,b)=>a[0].branch-b[0].branch||a[0].bno-b[0].bno).map(r=>`<tr><td>${B[r[0].branch-1]}<td>নং ${bn(r[0].bno??r[0].no)}<td>${new Date(r[0].updated).toLocaleTimeString('bn-BD',{hour:'numeric',minute:'2-digit'})}<td class="n">${bn(r.length)} টি<td class="n">৳${bn(money(r))}`);
function printReport(){
  const t=today(),total=sum(t,'code'),shops=shopSummary(t),sent=shops.filter(x=>x.count);
  const now=new Date().toLocaleString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true}).toUpperCase();
  let el=$('report');if(!el){el=document.createElement('div');el.id='report';document.body.append(el)}
  el.innerHTML=`<header><div><img src="report-logo.png" alt="Bagdad Bread Factory">দৈনিক অর্ডার রিপোর্ট</div><div>অর্ডারের তারিখ: ${dmy($('date').value)}<br>প্রিন্ট: ${now}</div></header>
  <h2>১. কোন শোরুমের কত টাকা</h2><table><thead><tr><th>শোরুম<th>রিসিপ্ট<th class="n">পণ্য<th class="n">টাকা</thead>${shops.map(x=>`<tr><td>${x.n}<td>${x.list.join('<br>')||'অর্ডার আসেনি'}<td class="n">${x.count?bn(x.count)+' টি':'—'}<td class="n">${x.count?'৳'+bn(x.m):'—'}`).join('')}<tr><th colspan="3">সর্বমোট<th class="n">৳${bn(money(t))}</table>
  <h2>২. রিসিপ্ট</h2><table><thead><tr><th>শোরুম<th>রিসিপ্ট নং<th>সময়<th class="n">পণ্য<th class="n">টাকা</thead>${receiptRows().join('')||'<tr><td colspan="5">কোনো রিসিপ্ট নেই'}</table>
  <h2>৩. কোন পণ্য কত লাগবে</h2><table><thead><tr><th>পণ্য${sent.map(x=>`<th class="n">${x.n}`).join('')}<th class="n">মোট পরিমাণ<th class="n">টাকা</thead>${P.filter(p=>total[p.code]).map(p=>`<tr><td>${esc(p.bn||p.en)}${sent.map(x=>{const o=t.find(o=>o.code===p.code&&o.branch===x.i+1);return `<td class="n">${o?bn(o.qty):'—'}`}).join('')}<td class="n"><b>${bn(total[p.code])} ${unit(p.code)}</b><td class="n">${p.price!=null?'৳'+bn(money(t.filter(o=>o.code===p.code))):'—'}`).join('')||'<tr><td colspan="3">এই দিনে কোনো অর্ডার নেই'}</table>${CREDIT}`;
  const size=document.createElement('style');size.textContent='@page{size:A4;margin:0}';document.head.append(size);
  document.body.classList.add('report');
  addEventListener('afterprint',()=>{size.remove();document.body.classList.remove('report')},{once:true});
  el.querySelector('img').decode().catch(()=>{}).then(()=>print());
}
function dashPage(t,total){
  let h='';
    const shops=shopSummary(t),sent=shops.filter(x=>x.count),head=x=>`<h3 style="margin:18px 0 8px">${x}</h3>`;
    h=`<div class="bar" style="justify-content:flex-end"><a class="btn" style="text-decoration:none" href="google.html">Google Sync</a><button class="btn main" onclick="printReport()">${IC.print} রিপোর্ট প্রিন্ট (A4)</button></div>`+
      (editRows().length?head('⚠ শোরুম রিসিপ্টে বদল হয়েছে')+table(['শোরুম','রিসিপ্ট নং','বদলের সময়','কী বদলেছে (আগে → এখন)'],editRows()):'')+
      head('১. কোন শোরুমের কত টাকা')+
      table(['শোরুম','রিসিপ্ট','পণ্য','টাকা'],shops.map(x=>`<tr><td>${x.n}<td>${x.list.join('<br>')||'অর্ডার আসেনি'}<td>${x.count?bn(x.count)+' টি':'—'}<td>${x.count?'৳'+bn(x.m):'—'}`).concat(`<tr><th colspan="3">সর্বমোট<th>৳${bn(money(t))}`))+
      head('২. রিসিপ্ট')+
      table(['শোরুম','রিসিপ্ট নং','সময়','পণ্য','টাকা'],receiptRows())+
      head('৩. কোন পণ্য কত লাগবে')+
      table(['পণ্য','দাম / একক',...sent.map(x=>x.n),'মোট পরিমাণ','মোট টাকা'],grouped(P.filter(p=>total[p.code]),p=>`<tr><td>${name(p.code)}<td>${price(p.code)}`+sent.map(x=>`<td>${(q=>q?bn(q):'—')(t.find(o=>o.code===p.code&&o.branch===x.i+1)?.qty)}`).join('')+`<td><strong>${bn(total[p.code])} ${unit(p.code)}</strong><td>${p.price!=null?'৳'+bn(money(t.filter(o=>o.code===p.code))):'—'}`,sent.length+4).concat(t.length?`<tr><th colspan="${sent.length+3}">সর্বমোট<th>৳${bn(money(t))}`:[]))+
      `<div class="bar" style="margin-top:16px;justify-content:flex-end"><button class="btn" data-reset="1" style="color:#c4242b">${IC.trash} পুরো সফটওয়্যার রিসেট</button></div>`;
  return h;
}
