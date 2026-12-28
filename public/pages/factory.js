function factoryPage(t,total){
  let h='';
    // factory slip: showroom, then receipt, like the showroom page. listBr: 0 = all showrooms, -1 = latest.
    // listNo: 0 = all receipts together, -1 = latest
    const day=data.slips.filter(s=>s.date===$('date').value);
    if(listBr<0){const last=day.reduce((a,s)=>!a||s.no>a.no?s:a,null);listBr=last?last.branch:0;listNo=-1}
    const mine=day.filter(s=>s.branch===listBr),nos=[...new Set(mine.map(s=>s.no))].sort((a,b)=>a-b);
    if(listNo&&!nos.includes(listNo))listNo=nos.at(-1)||0;
    const part=listNo?sum(mine.filter(s=>s.no===listNo),'code'):listBr?sum(mine,'code'):total;
    h=`<div class="receipt"><img src="receipt-logo.png" alt="বাগদাদ ব্রেড ফ্যাক্টরি"><p>Phone: 02-41380278<br>bagdadbreadfactory.com</p>
<div class="line"><span id="ptime"></span><span>কারখানার অর্ডার</span></div><p style="font-size:25px">${listNo?`রিসিপ্ট নং: ${bn(num(listNo))}`:'সব রিসিপ্টের মোট'}</p>${listBr?`<p>শোরুম: ${B[listBr-1]}</p>`:''}
<table><tr><th>পণ্য<th>পরিমাণ</tr>${P.filter(p=>part[p.code]).map(p=>`<tr><td><div class="lead"><span>${esc(p.bn||p.en)}</span></div><td><div class="lead q"><span>${bn(part[p.code])}</span><span class="u">${unit(p.code)}</span></div>`).join('')}</table>
<div class="line total" style="border:0"><span>মোট পণ্য</span><span>${bn(Object.keys(part).length)} টি</span></div><p class="end">ধন্যবাদ!</p>${CREDIT}</div><div class="bar"><select id="fbr"><option value="0">সব শোরুম</option>${B.map((n,i)=>`<option value="${i+1}" ${i+1===listBr?'selected':''}>${n}</option>`).join('')}</select><select id="fslip">${nos.map(n=>`<option value="${n}" ${n===listNo?'selected':''}>রিসিপ্ট নং ${bn(num(n))}</option>`).join('')}<option value="0" ${listNo?'':'selected'}>${listBr&&!nos.length?'রিসিপ্ট নেই':'সব রিসিপ্ট একসাথে (মোট)'}</option></select><button class="btn main" onclick="print()">`+IC.print+' কারখানার জন্য প্রিন্ট</button></div>'+
    table(['পণ্য','দাম / একক',...B,'মোট'],grouped(P.filter(p=>total[p.code]),p=>`<tr><td>${name(p.code)}<td>${price(p.code)}`+B.map((_,i)=>`<td>${(q=>q?bn(q):'')(t.find(o=>o.code===p.code&&o.branch===i+1)?.qty)}`).join('')+`<td><strong>${bn(total[p.code])}</strong>`,B.length+3));
  return h;
}
