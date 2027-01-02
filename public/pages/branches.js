// branch (showroom) list, edited on the “শাখা” page and saved in the database by the server.
// id is the number saved with every order, so it never changes and is never reused.
const BRANCH_DEF=['বাগদাদ ব্রেড ফ্যাক্টরি','অক্সিজেন','নয়ারহাট','গুলবাগ','ফিয়েস্তা','জামশেদ শাহ রোড'];
let BRANCHES=[];
function setBranches(list){
  BRANCHES=list?.length?list:BRANCH_DEF.map((name,i)=>({id:i+1,name}));
  B.length=0;BRANCHES.forEach(b=>B[b.id-1]=esc(b.name)); // B[id-1] is what every page prints
}
setBranches();
// branches that can take a new order
const activeIds=()=>BRANCHES.filter(b=>!b.off).map(b=>b.id);
// active ones, plus removed ones that still have a receipt on the chosen date
const shownIds=()=>BRANCHES.filter(b=>!b.off||data.slips.some(s=>s.branch===b.id&&s.date===$('date').value)).map(b=>b.id);
const branchOptions=(ids,sel)=>ids.map(id=>`<option value="${id}" ${id===sel?'selected':''}>${B[id-1]}</option>`).join('');
// keeps the chosen branch valid for the page that is open
function checkBranch(){
  const ids=page==='order'||page==='supply'?activeIds():page==='memo'?shownIds():null;
  if(ids&&!ids.includes(branch)){branch=ids[0];cur=memoNo=0;pick()}
  if(listBr>0&&!shownIds().includes(listBr))listBr=listNo=-1;
}
const cleanName=v=>v.trim().replace(/\s+/g,' ');
function nameError(name,id){
  if(!name)return 'শাখার নাম লিখুন।';
  if(BRANCHES.some(b=>b.id!==id&&cleanName(b.name).normalize()===name.normalize()))return 'এই নামে একটি শাখা আগে থেকেই আছে।';
}
// after saving, every page is loaded again with the new list
const sendBranch=(body,text)=>send('branch',body,undefined,()=>text);
function saveBranch(id){
  const input=id?document.querySelector(`[data-bname="${id}"]`):$('newbr'),name=cleanName(input.value),err=nameError(name,id);
  if(err)return toast(err,false);
  const off=!!BRANCHES.find(b=>b.id===id)?.off;
  sendBranch({id,name,off},id?'শাখার নাম বদলেছে।':'নতুন শাখা যোগ হয়েছে।');
}
async function setBranchOff(id,off){
  if(off&&activeIds().length<2)return toast('অন্তত একটি শাখা থাকতে হবে।',false);
  if(off&&!await permit(`${B[id-1]} শাখাটি মুছবেন? পুরোনো রিসিপ্ট থেকে যাবে।`))return;
  sendBranch({id,name:BRANCHES.find(b=>b.id===id).name,off},off?'শাখা মোছা হয়েছে।':'শাখা ফেরত এসেছে।');
}
function branchesPage(){
  const rows=(off,row)=>BRANCHES.filter(b=>!!b.off===off).map((b,i)=>`<tr><td>${bn(i+1)}${row(b)}`);
  const removed=rows(true,b=>`<td>${B[b.id-1]}<td><button class="btn" data-bback="${b.id}">${IC.undo} ফেরত আনুন</button>`);
  return `<div class="bar"><input autocomplete="off" id="newbr" maxlength="40" placeholder="নতুন শাখার নাম"><button class="btn main" id="addbr">শাখা যোগ করুন</button></div>`+
    table(['ক্রম','শাখার নাম',''],rows(false,b=>`<td><input autocomplete="off" maxlength="40" data-bname="${b.id}" value="${B[b.id-1]}"><td><button class="btn main" data-bsave="${b.id}">নাম সেভ</button> <button class="btn" data-boff="${b.id}">${IC.trash} মুছুন</button>`))+
    (removed.length?'<h3>মোছা শাখা</h3>'+table(['ক্রম','শাখার নাম',''],removed):'');
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(b.id==='addbr')saveBranch(0);
  if(d.bsave)saveBranch(+d.bsave);
  if(d.boff)setBranchOff(+d.boff,true);
  if(d.bback)setBranchOff(+d.bback,false);
});
document.addEventListener('keydown',e=>{
  if(page!=='branches'||e.key!=='Enter'||e.isComposing||!e.target.matches('input:not([type=date])'))return;
  e.preventDefault();saveBranch(+e.target.dataset.bname||0);
});
