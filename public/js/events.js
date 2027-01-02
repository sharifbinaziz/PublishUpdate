document.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset,date=$('date').value;
  if(d.go){page=d.go;show();if(page==='order')$('find').focus()}
  if(d.reset)send('reset',{},'সব অর্ডার, নতুন পণ্য ও বদলানো দাম মুছে যাবে। রিসেট করতে পাসওয়ার্ড দিন',()=>{Object.keys(RATES).forEach(k=>delete RATES[k]);saveRates();return 'হয়ে গেছে।'});
  if(d.cm)setQty(d.cm,items[d.cm]-1);
  if(d.cp)setQty(d.cp,items[d.cp]+1);
  if(d.cx)setQty(d.cx,0);
  if(d.mx){removed.add(key(memoRows()[d.mx]));show()}
  if(d.undo){ordered().forEach(r=>removed.delete(key(r)));show()}
  if(b.id==='emode'){autoNext=!autoNext;localStorage.setItem('autoNext',autoNext?'1':'');show();if(autoNext)document.querySelector('#view .row input')?.focus();else $('find').focus()}
  if(b.id==='save')saveOrder(cur);
  if(b.id==='msave')saveMemo();
  if(d.slip!==undefined){cur=+d.slip;pick();show();$('find').focus()}
  if(d.pe){const p=CUR.find(p=>p.code==d.pe);for(const k of['code','bn','en','unit','price','cat'])$(k).value=p[k]??'';scrollTo(0,0)}
  if(d.pd)permit(`${name(+d.pd)} পণ্যটি মুছবেন?`).then(ok=>ok&&send('product',{...CUR.find(p=>p.code==d.pd),deleted:1,keep:CUR}));
  if(b.id==='addp')send('product',{code:+$('code').value,bn:$('bn').value,en:$('en').value,unit:$('unit').value,price:$('price').value,cat:+$('cat').value,keep:CUR});
};
document.oninput=e=>{
  const m=e.target.dataset.mq;
  if(m!==undefined){typed[key(memoRows()[m])]=e.target.value===''?'':+e.target.value;fill()}
  if(e.target.id==='find')search(e.target.value);
  if(e.target.id==='find')document.querySelectorAll('.cat').forEach(c=>{let r=c.nextElementSibling;while(r&&!r.classList.contains('cat')&&r.hidden)r=r.nextElementSibling;c.hidden=!r||r.classList.contains('cat')});
};
// new order: search, Enter, amount, Enter
const commit=i=>{if(i.value==='')return;items[i.dataset.c]=+i.value;drafts.set(draftKey(),{...items});i.value='';side()};
const toSearch=()=>{const f=$('find');f.value='';f.dispatchEvent(new Event('input',{bubbles:true}));f.focus({preventScroll:true})};
// numpad types numbers even when Num Lock is off (it would otherwise move the cursor)
let pad=null;
addEventListener('keydown',e=>{
  pad=null;
  const m=/^Numpad(\d|Decimal)$/.exec(e.code);
  if(!m||e.key.length===1||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
  const ch=m[1]==='Decimal'?'.':m[1];
  e.preventDefault();Object.defineProperty(e,'key',{value:ch}); // the shortcuts below see a number
  pad={ch,dialog:document.querySelector('dialog[open]')};
},true);
addEventListener('keydown',()=>{ // runs last, after search has taken the focus
  if(!pad||(pad.dialog&&!pad.dialog.open))return;
  if(document.activeElement.matches('input:not([type=date])'))document.execCommand('insertText',false,pad.ch);
});
const SAVE_ID={order:'save',prods:'addp',memo:'msave',supply:'ssave',branches:'addbr'};
document.onkeydown=e=>{
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.code==='KeyS'){
    e.preventDefault(); // Ctrl+S saves the order or the product
    if(e.shiftKey){if(page==='order'&&!e.repeat&&!document.querySelector('dialog[open]')){const t=document.activeElement;if(t.dataset.c)commit(t);saveTo()}return}
    const b=$(SAVE_ID[page]);
    if(b&&!e.repeat&&!document.querySelector('dialog[open]')){const t=document.activeElement;if(t.dataset.c)commit(t);b.click()}
    return;
  }
  if(page!=='order'||!$('find')||document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
  const t=e.target;
  if(e.key==='Enter'){
    if(t.dataset.c&&autoNext){ // auto select: Enter goes to the next product, with or without an amount
      e.preventDefault();
      const rows=[...document.querySelectorAll('#view .row')],next=rows[rows.indexOf(t.closest('.row'))+1];
      commit(t);toSearch(); // clears the search, so every product shows again
      if(next){const i=next.querySelector('input');i.focus({preventScroll:true});i.scrollIntoView({block:'center'})}
    }
    else if(t.dataset.c){ // stay where you are: keep this row at the same place on screen
      e.preventDefault();const y=t.getBoundingClientRect().top;commit(t);toSearch();scrollBy({top:t.getBoundingClientRect().top-y,behavior:'instant'})}
    else if(t.id==='find'){
      e.preventDefault();
      const q=t.value.trim().toLowerCase().replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d));if(!q)return;
      const rows=[...document.querySelectorAll('#view .row')].filter(r=>!r.hidden);
      const r=rows.find(r=>r.dataset.s.split(' ')[0]===q)||rows.sort((a,b)=>a.dataset.score-b.dataset.score)[0];
      if(r){const i=r.querySelector('input');i.focus({preventScroll:true});i.scrollIntoView({block:'center'})}
    }
    return;
  }
  // typing anywhere else goes to search; an amount box keeps numbers
  if(e.key.length===1&&e.key!==' '&&t.id!=='find'&&!(t.dataset.c&&/[\d.]/.test(e.key)))toSearch();
};
document.onchange=e=>{if(e.target.dataset.c)commit(e.target);if(e.target.id==='br'){branch=+e.target.value;cur=memoNo=0;pick();show()}if(e.target.id==='slip'){memoNo=+e.target.value;show()}if(e.target.id==='fbr'){listBr=+e.target.value;listNo=-1;show()}if(e.target.id==='fslip'){listNo=+e.target.value;show()}if(e.target.id==='date'){cur=memoNo=0;listNo=listBr=-1;load()}};
const tick=()=>$('clock').textContent=new Date().toLocaleString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true}).toUpperCase();tick();setInterval(tick,1000);
// menu row: File, Edit, View, Help
const go=k=>document.querySelector(`#menu [data-go="${k}"]`).click();
const printBtn=()=>document.querySelector('#view button[onclick="print()"]');
function help(){
  const d=document.createElement('dialog');
  d.innerHTML='<form method="dialog"><p>Enter: পণ্য বাছাই ও পরিমাণ যোগ<br>Ctrl+S: সেভ<br>Ctrl+Shift+S: শাখা বেছে সেভ</p><button class="btn main">ঠিক আছে</button></form>';
  d.onclose=()=>d.remove();document.body.append(d);d.showModal();
}
const onOrder=()=>page==='order';
const MENUS={
  File:[['নতুন অর্ডার',()=>go('order')],['সেভ',()=>$(SAVE_ID[page]).click(),'Ctrl+S',()=>$(SAVE_ID[page])&&!$(SAVE_ID[page]).disabled],['শাখা বেছে সেভ',()=>saveTo(),'Ctrl+Shift+S',onOrder],['প্রিন্ট',()=>printBtn().click(),'',printBtn]],
  Edit:[['পণ্য খুঁজুন',()=>{go('order');toSearch()}],['নতুন পণ্য যোগ',()=>{go('prods');$('code').focus()}]],
  View:[...Object.entries(PAGES).map(([k,v])=>[v,()=>go(k)]),['ফুল স্ক্রিন',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()]],
  Help:[['কিবোর্ড শর্টকাট',help]]};
$('mbar').innerHTML=Object.entries(MENUS).map(([m,list])=>`<div><button data-top>${m}</button><ul>${list.map((x,i)=>`<li><button data-m="${m}" data-i="${i}">${x[0]}<small>${x[2]||''}</small></button>`).join('')}</ul></div>`).join('');
// desktop window: title, menus and window buttons share this one bar
addEventListener('pywebviewready',()=>{
  const api=window.pywebview.api,bar=$('mbar');if(!api.win_close||bar.querySelector('.wc'))return;
  bar.insertAdjacentHTML('afterbegin','<span class="wt pywebview-drag-region"><img src="icon-192.png" alt="">BBF Supply Chain Management</span>');
  bar.insertAdjacentHTML('beforeend','<span class="wd pywebview-drag-region"></span><span class="wc"><button title="Minimize">–</button><button title="Maximize">❐</button><button title="Close">✕</button></span>');
  const [min,max,close]=bar.querySelectorAll('.wc button'),drag=bar.querySelectorAll('.wt,.wd');
  const size=async()=>{const big=await api.win_max();max.textContent=big?'❐':'□';drag.forEach(e=>e.classList.toggle('pywebview-drag-region',!big))};
  min.onclick=()=>api.win_min();max.onclick=size;close.onclick=()=>api.win_close();
  drag.forEach(e=>{e.classList.remove('pywebview-drag-region');e.ondblclick=size});
});
const closeMenus=()=>document.querySelectorAll('#mbar .open').forEach(e=>e.classList.remove('open'));
const openMenu=box=>{closeMenus();box.classList.add('open');box.querySelectorAll('[data-m]').forEach(b=>{const t=MENUS[b.dataset.m][b.dataset.i][3];b.disabled=!!t&&!t()})};
$('mbar').onmouseover=e=>{const t=e.target.closest('[data-top]');if(t&&document.querySelector('#mbar .open'))openMenu(t.parentNode)};
document.addEventListener('click',e=>{
  const t=e.target.closest('#mbar [data-top]'),m=e.target.closest('#mbar [data-m]');
  if(t){t.parentNode.classList.contains('open')?closeMenus():openMenu(t.parentNode);return}
  if(!e.target.closest('#mbar ul')||m)closeMenus();
  if(m)MENUS[m.dataset.m][m.dataset.i][1]();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus()});
// P = print the receipt at once, without the print window
let printing=false;
document.addEventListener('keydown',async e=>{
  if(e.code!=='KeyP'||e.ctrlKey||e.altKey||e.metaKey||e.repeat||printing)return;
  if(e.target.matches('textarea,input:not([type=number]):not([type=date])')||document.querySelector('dialog[open]'))return;
  const r=document.querySelector('#view .receipt');if(!r||!printBtn())return;
  e.preventDefault();
  const api=window.pywebview?.api;if(!api?.win_print)return print();
  onbeforeprint(); // refresh the receipt date
  printing=true;onbeforeprint();
  // paper length for this receipt; a long product name takes a second line
  const memo=r.classList.contains('memo'),wraps=[...r.querySelectorAll('td.nm')].filter(td=>td.textContent.length>11).length;
  const z=Math.max(1,getComputedStyle(document.documentElement).getPropertyValue('--rz')||1),mm=Math.max(77,92+r.querySelectorAll('tr').length*(memo?10:11)+wraps*9)*z*z;
  try{if(!await api.win_print(mm/25.4))print()}finally{printing=false}
});
load();

// receipt print settings: darkness, size, boldness (kept on this computer)
(()=>{
  const KEY='receiptSet2',DEF={dark:1,size:100,bold:0};
  let S={...DEF};
  try{S={...DEF,...JSON.parse(localStorage.getItem(KEY))}}catch{}
  // normal (darkness 1, size 100, boldness 0) is the original receipt
  const apply=()=>{
    const d=document.documentElement.style,g=(S.dark-1)*.07;
    d.setProperty('--rz',S.size/100);
    d.setProperty('--rline',2+Math.floor((S.dark-1)/3)+'px');
    d.setProperty('--rglow',g?[[1,0],[-1,0],[0,1],[0,-1]].map(([x,y])=>`${(x*g).toFixed(2)}px ${(y*g).toFixed(2)}px 0 #000`).join():'none');
    d.setProperty('--rstroke',S.bold/10+'px');
  };
  const row=(k,label,min,max,step)=>`<label>${label} <b data-v="${k}"></b><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}"></label>`;
  document.body.insertAdjacentHTML('beforeend',`<button type="button" id="rsbtn" class="btn">রিসিপ্ট সেটিং</button><dialog id="rsdlg"><h3>রিসিপ্ট প্রিন্ট সেটিং</h3>${row('dark','গাঢ় (Darkness)',1,10,1)}${row('size','সাইজ (Size)',80,120,5)}${row('bold','বোল্ড (Boldness)',0,8,1)}<div><button type="button" class="btn" id="rsreset">আগের মতো</button> <button type="button" class="btn" id="rsclose">ঠিক আছে</button></div></dialog>`);
  const dlg=document.getElementById('rsdlg');
  const show=()=>dlg.querySelectorAll('input').forEach(i=>{i.value=S[i.dataset.k];dlg.querySelector(`[data-v="${i.dataset.k}"]`).textContent=S[i.dataset.k]+(i.dataset.k==='size'?'%':'')});
  const save=()=>{apply();show();try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}};
  dlg.addEventListener('input',e=>{S[e.target.dataset.k]=+e.target.value;save()});
  document.getElementById('rsbtn').onclick=()=>{show();dlg.showModal()};
  document.getElementById('rsreset').onclick=()=>{S={...DEF};save()};
  document.getElementById('rsclose').onclick=()=>dlg.close();
  apply();
})();
