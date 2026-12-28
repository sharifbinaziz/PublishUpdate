function productsPage(){
  let h='';
  h=`<div class="bar"><input autocomplete="off" id="code" type="number" placeholder="কোড"><input autocomplete="off" id="bn" placeholder="বাংলা নাম"><input autocomplete="off" id="en" placeholder="ইংরেজি নাম (রিসিপ্টের জন্য)"><select id="unit"><option value="piece">পিস<option value="kg">কেজি<option value="pack">প্যাকেট<option value="litre">লিটার</select><input autocomplete="off" id="price" type="number" min="0" step="any" placeholder="দাম (টাকা)"><select id="cat">${CATS.map((c,i)=>`<option value="${i}">${c[0]}</option>`).join('')}</select><button class="btn main" id="addp">পণ্য সেভ করুন</button></div>`+
    table(['পণ্য','দাম / একক',''],grouped(CUR,p=>`<tr><td>${bn(p.code)} · ${esc(p.bn||p.en)}<td>${p.price!=null?`৳${bn(p.price)} / ${U[p.unit]}`:'—'}<td><button class="btn" data-pe="${p.code}">বদলান</button> <button class="btn" data-pd="${p.code}">মুছুন</button>`,3));
  return h;
}
