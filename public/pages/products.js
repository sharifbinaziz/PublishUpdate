function productsPage(){
  let h='';
  h=`<div class="bar"><input autocomplete="off" id="find" placeholder="নাম বা কোড খুঁজুন"></div><div class="bar"><input autocomplete="off" id="code" type="number" placeholder="কোড"><input autocomplete="off" id="bn" placeholder="বাংলা নাম"><input autocomplete="off" id="en" placeholder="ইংরেজি নাম (রিসিপ্টের জন্য)"><select id="unit"><option value="piece">পিস<option value="kg">কেজি<option value="pack">প্যাকেট<option value="litre">লিটার</select><input autocomplete="off" id="price" type="number" min="0" step="any" placeholder="দাম (টাকা)"><select id="cat">${CATS.map((c,i)=>`<option value="${i}">${c[0]}</option>`).join('')}</select><button class="btn main" id="addp">পণ্য সেভ করুন</button></div>`+
    table(['পণ্য','দাম / একক',''],grouped(CUR,p=>`<tr class="row" data-s="${p.code} ${esc((p.bn||'')+' '+(p.en||'')).toLowerCase()}"><td>${bn(p.code)} · ${esc(p.bn||p.en)}<td>${p.price!=null?`৳${bn(p.price)} / ${U[p.unit]}`:'—'}<td><button class="btn" data-pe="${p.code}">বদলান</button> <button class="btn" data-pd="${p.code}">মুছুন</button>`,3));
  return h;
}
// Enter in the search box: open the best match for editing, with the price selected
document.addEventListener('keydown',e=>{
  if(page!=='prods'||e.key!=='Enter'||e.target.id!=='find'||!e.target.value.trim()||e.isComposing)return;
  e.preventDefault();
  const q=e.target.value.trim(),rows=[...document.querySelectorAll('#view .row')].filter(r=>!r.hidden);
  const r=rows.find(r=>r.dataset.s.split(' ')[0]===q)||rows.sort((a,b)=>a.dataset.score-b.dataset.score)[0];
  if(r){r.querySelector('[data-pe]').click();$('price').select()}
});
