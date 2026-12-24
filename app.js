'use strict';
const root=document.getElementById('root'), dlg=document.getElementById('dialog');
const D=DeliveryDomain,$=(s,el=document)=>el.querySelector(s);
const E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const countryDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'});
function today(){const p=Object.fromEntries(countryDay.formatToParts().map(x=>[x.type,x.value]));return [p.year,p.month,p.day].join('-');}
function thai(x){if(!x)return '–';if(/^\d{4}-\d{2}-\d{2}$/.test(x)){const [a,b,c]=x.split('-');return c+'/'+b+'/'+(+a+543);}
 const t=new Date(x);return Number.isNaN(t.getTime())?'–':t.toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'});}
const C=window.DELIVERY_CONFIG||{};
const scope='delivery-v11:'+new URL('./',location.href).pathname+':'+C.apiUrl+':';
const store=(s,k,v)=>{try{if(v===undefined)return s.getItem(scope+k);if(v===null)s.removeItem(scope+k);else s.setItem(scope+k,v);}catch{ return null;}};
function persistent(k,v){try{return store(window.localStorage,k,v)}catch{return null}}
let token=store(sessionStorage,'token')||persistent('remember')||'';
let originFilter='',pg=0,historyQ='',seq=0;
const plantField=(label,name,v='',empty='เลือก Plant')=>sl(label,name,opt('',empty,v)+['BPK','WT','PTP'].map(x=>opt(x,x,v)).join(''));
const filterPlant=()=>plantField('ต้นทาง','filterPlant',originFilter,'ทุก Plant');
function positionNow(){return new Promise(resolve=>{
 if(!navigator.geolocation)return resolve(null);
 navigator.geolocation.getCurrentPosition(({coords:c})=>resolve({lat:c.latitude,lng:c.longitude,accuracy:c.accuracy}),()=>resolve(null),{enableHighAccuracy:true,timeout:10000,maximumAge:0});
})}
async function lookup(offset){
 const n=++seq,box=$('#historyRows');
 box.textContent='กำลังค้นหางานและประวัติ…';
 let res;
 try{res=await api('history',{q:historyQ,offset});}catch(e){if(n===seq)box.textContent=e.message;return;}
 if(n!==seq)return;
 if(!res.count){box.textContent='ไม่พบรายการที่ตรงกับ “'+historyQ+'” ลองตรวจเลข Invoice หรือค้นด้วยเลข Shipment';return;}
 if(page!=='History'||screen!=='admin')return;
 $('#historyRows').innerHTML='<div class="row">'+E(res.count)+' รายการ '+(offset?B('ก่อนหน้า','historyPage','',offset-50):'')+(offset+50<res.count?B('ถัดไป','historyPage','',offset+50):'')+'</div>'+grid(['ตาราง','วันที่','Plant','Shipment','Invoice','ลูกค้า','Code','คนขับ','สถานะ','เอกสาร','ชุดเอกสาร','Checklist','หมายเหตุ','Lat','Lng','เวลาส่ง'],res.rows.map(row=>row.map(E)),false);
}
let data={}, page='Dashboard', formMode='', selected='', roleWanted='driver', screen='home';
let dash={driver:'',mode:'day',date:today(),end:today()}, filters={}, trackResult=null,submittedInvoice='',scanToken='';
let videoStream=null,gpsWatch=null,busy=false, toastTimer, refreshTimer, installOffer=null;
const routeLabels={'History':'ประวัติ','Dashboard':'Dashboard','Jobs':'Jobs','Drivers':'Drivers','Customers':'Customers','Admins':'Admins','Shipments':'Shipments','Tracking':'Tracking','GPS Tracking':'GPS Tracking'};
const navIcons={'History':'◷','Dashboard':'▤','Jobs':'☷','Drivers':'▱','Customers':'◫','Admins':'♙','Shipments':'▦','Tracking':'↗','GPS Tracking':'⌖'};
function notice(txt){const t=$('#toast');t.textContent=txt;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),3800);}
function api(cmd,b={}){
 if(!['read','live','history','track'].includes(cmd))memo.clear();
 if(!C.apiUrl)return Promise.reject(Error('ยังไม่ได้ตั้งค่าการเชื่อมต่อระบบ กรุณาติดต่อผู้ดูแลระบบ'));
 const url=new URL(C.apiUrl);
 if(url.protocol!=='https:'||url.hostname!=='script.google.com'||!url.pathname.endsWith('/exec'))return Promise.reject(Error('กรุณาตรวจ URL Apps Script /exec ใน config.js'));
 if(location.protocol==='file:')return Promise.reject(Error('โหมดเชื่อมชีตต้องเปิดจาก URL ของเว็บ ไม่ใช่ไฟล์ในเครื่อง'));
 const c=new AbortController(), timer=setTimeout(()=>c.abort(),25000);
 return fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({command:cmd,token,body:b}),redirect:'follow',cache:'no-store',referrerPolicy:'no-referrer',signal:c.signal})
 .catch(e=>{throw Error(e.name==='AbortError'?'Apps Script ตอบช้าเกินไป ลองอีกครั้ง':'เชื่อม Apps Script ไม่ได้ ตรวจ URL /exec และสิทธิ์ Web App');})
 .then(async r=>{
   if(!r.ok)throw Error('เรียก Apps Script ไม่สำเร็จ (HTTP '+r.status+')');
   let v;try{v=await r.json();}catch{throw Error('Apps Script ส่งหน้าลงชื่อเข้าใช้หรือผลลัพธ์ที่ไม่ใช่ JSON ตรวจสิทธิ์ Web App');}
   if(!v.ok)throw Error(v.error||'ระบบตอบกลับผิดปกติ');return v.data;
 }).finally(()=>clearTimeout(timer));
}
const B=(text,action,cls='',arg='')=>'<button type="button" class="btn '+cls+'" data-act="'+E(action)+'" data-arg="'+E(arg)+'">'+E(text)+'</button>';
const tag=(s,txt)=>'<span class="tag '+E(s||'')+'">'+E(txt||D.labels[s]||'–')+'</span>';
const textField=(label,n,value='',attrs='')=>'<label>'+E(label)+'<input name="'+E(n)+'" value="'+E(value)+'" '+attrs+'></label>';
const opt=(id,label,sel)=>'<option value="'+E(id)+'"'+(String(sel??'')===String(id)?' selected':'')+'>'+E(label)+'</option>';
const sl=(label,n,opts)=>'<label>'+E(label)+'<select name="'+E(n)+'">'+opts+'</select></label>';
const txt=(label,n,v='',req='')=>'<label>'+E(label)+'<textarea name="'+E(n)+'" rows="3" '+req+'>'+E(v)+'</textarea></label>';
const blank=s=>'<div class="empty">'+E(s)+'</div>';
function groupDrivers(){return (data.users||[]).filter(u=>(!u.role||u.role==='driver')&&u.active!=='no');}
const cust=(id)=> (data.customers||[]).find(c=>c.id===id)||{name:id};
const user=(id)=> (data.users||[]).find(c=>c.id===id)||{};
function account(v,remember=false){memo.clear();seq++;token=v;persistent('remember',remember?v:null);store(sessionStorage,'token',v||null);}
function stopGps(){if(gpsWatch!==null)navigator.geolocation?.clearWatch(gpsWatch);gpsWatch=null;}
function brand(h='NPT Delivery Tracking',sub=''){return '<div class="row"><img class="logo" alt="NPT" src="./npt-v116-192.png"><div><h2>'+E(h)+'</h2>'+(sub?'<small>'+E(sub)+'</small>':'')+'</div></div>';}
let installedHere=false;
function installPanel(){
 if(installedHere||window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone)return '';
 return '<section class="banner stack" id="install-panel"><div><b style="font-size:16px">ติดตั้งแอป NPT Delivery Tracking</b><br>กดปุ่มด้านล่างเพื่อติดตั้ง หากไม่มีหน้าต่างขึ้น ให้เปิดเมนูเบราว์เซอร์แล้วเลือก “เพิ่มไปยังหน้าจอหลัก”</div>'+B('ติดตั้งแอป','install','primary wide')+'</section>';
}
function showHome(){
 root.innerHTML='<main class="home"><div class="stack"><div class="home-title"><img class="logo" alt="NPT" src="./npt-v116-512.png"><h1>NPT Delivery Tracking</h1></div>'+
 '<button class="launch" data-act="login-page" data-arg="driver"><i><svg width="25" height="25" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="M2 17V5h12v12H8m-4 0H2m12-9h4l4 5v4h-2m-4 0h-2m1-4h7"/><circle cx="6" cy="17" r="2"/><circle cx="18" cy="17" r="2"/></svg></i><b>พนักงานขับรถ</b></button><button class="launch" data-act="login-page" data-arg="admin"><i><svg width="25" height="25" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="M12 2 3 6v6q1 6 9 10 8-4 9-10V6Z"/><path d="m8 12 3 3 5-6"/></svg></i><b>ผู้ดูแลระบบ</b></button>'+
 installPanel()+
 '</div></main>';
}
function showLogin(){
 const a=roleWanted==='admin';
 root.innerHTML='<main class="home"><div class="stack">'+B('← กลับ','home')+'<section class="card stack"><div class="home-title"><img class="logo" alt="NPT" src="./npt-v116-512.png"><h2>'+E(a?'Admin Sign In':'เข้าสู่ระบบสำหรับพนักงานขับรถ')+'</h2><small>'+E(a?'ลงชื่อเข้าใช้บัญชีผู้ดูแล':'กรอกเบอร์โทรและ PIN 4 หลัก')+'</small></div>'+
 '<form id="login" class="stack">'+textField(a?'Phone Number *':'เบอร์โทรศัพท์ *','phone','','required inputmode="tel" autocomplete="username"')+
 '<label>'+E(a?'รหัสผ่าน *':'PIN (4 หลัก) *')+'<input type="password" name="pin" required '+(a?'':'inputmode="numeric" pattern="[0-9]{4}" maxlength="4" ')+'autocomplete="current-password"></label>'+
 '<label class="choice"><input type="checkbox" name="remember">จดจำบนเครื่องส่วนตัวจนกว่าเซสชันจะหมดอายุ (สูงสุด 6 ชม.)</label><button class="btn primary wide">'+(a?'Sign In':'เข้าสู่ระบบ')+'</button></form>'+
 '<output class="result error" id="login-error" aria-live="polite"></output></section></div></main>';
}
function showCustomer(){
 const t=trackResult;
 const state=['PENDING','IN_TRANSIT',t?.status==='FAILED'?'FAILED':'DONE'];
 const times=t?[t.createdAt,t.startedAt,t.endedAt]:[];
 root.innerHTML='<header class="top"><div class="row space"><div class="driver-title"><img class="logo" alt="NPT" src="./npt-v116-192.png"><h2>ติดตามการจัดส่ง</h2></div>'+B('หน้าหลัก','home')+'</div></header><main class="customer stack"><form class="card stack" id="track-form">'+textField('เลข Invoice'+(scanToken?'':' *'),'invoice',submittedInvoice,'inputmode="numeric" '+(scanToken?'':'required'))+
 '<button class="btn primary wide">⌕ ติดตาม</button></form>'+
 (t?'<section class="card stack"><div class="row space"><div><small>Invoice No.</small><h2>'+E(t.invoice)+'</h2></div>'+tag(t.status)+'</div><div class="row space"><p>ลูกค้า: '+E(t.customer)+'</p><p>วันที่ส่ง: '+thai(t.date)+'</p></div><details open><summary>สถานะการจัดส่ง</summary><ol class="timeline">'+state.map((s,i)=>'<li class="'+(times[i]?'on':'')+(times[i]&&s==='FAILED'?' fail':'')+'"><b>'+E(D.labels[s])+'</b><br><small>'+E(times[i]?thai(times[i]):'–')+'</small></li>').join('')+'</ol></details></section>':'')+'</main>';
}
function driverShell(html){
 const me=data.me||{};
 root.innerHTML='<header class="top"><div class="row space"><div class="driver-title"><img class="logo" alt="NPT" src="./npt-v116-192.png"><div><h2>Delivery Tracking</h2><small>'+E(me.name)+' • '+E(me.plate||'–')+'</small></div></div>'+B('ออก','logout')+'</div></header><main class="driver stack">'+html+'</main>';
}
function showDriver(){
 const all=data.jobs||[],me=data.me||{},j=all.find(x=>x.id===selected);
 if(!j){
 const buckets=[['IN_TRANSIT','กำลังส่ง',x=>x.driverId===me.id&&x.status==='IN_TRANSIT'],['FAILED','ส่งงานไม่สำเร็จ',x=>x.driverId===me.id&&x.status==='FAILED'],['DONE','เอกสารที่ได้รับมอบ',x=>x.receiverId===me.id],['DONE','ประวัติส่งสำเร็จ',x=>x.driverId===me.id&&x.status==='DONE']];
 driverShell((gpsWatch===null?'':B('หยุดแชร์ GPS','gps-live','wide'))+B('⌗  สแกน QR งาน','scan-open','primary wide')+B('ตั้งค่าสิทธิ์กล้องและ GPS','permissions','subtle wide')+B('⟳  รีเฟรชข้อมูล / เปิดงานล่าสุด','refresh','wide')+
 (all.length?buckets.map(([state,title,pred],i)=>{
   const list=all.filter(pred);if(!list.length)return '';
   const cards=list.map(x=>'<button type="button" class="card job" data-act="job" data-arg="'+E(x.id)+'"><span class="row space"><b>'+E(x.invoice)+'</b>'+tag(x.status)+'</span><small>'+E(x.plant||'ไม่ระบุ')+' · '+E(x.customerName||cust(x.customer).name)+' · '+E(x.customerCode||cust(x.customer).code||'–')+'<br>♧ '+thai(x.date)+'</small></button>').join('');
   return i===3?'<details class="card"><summary>'+E(title)+' ('+list.length+')</summary><div class="stack">'+cards+'</div></details>':'<section class="stack"><h3>'+E(title)+' ('+list.length+')</h3>'+cards+'</section>';
 }).join(''):blank('ยังไม่มีงานที่ได้รับมอบหมาย')));
 return;
 }
 const c=j.customerName?{name:j.customerName,documents:j.documents,route:j.route}:cust(j.customer), g=(data.gps||[]).find(x=>x.id===j.driverId);
 const docs=String(c.documents||'').split(/[,+\n]+/).map(x=>x.trim()).filter(Boolean);
 const editable=j.driverId===me.id&&j.status==='IN_TRANSIT'&&!j.closedAt;
 const items='<section class="card stack"><div class="row space"><div><small>Invoice No.</small><h2>'+E(j.invoice)+'</h2></div>'+tag(j.status)+'</div><p class="muted">Plant: '+E(j.plant||'ไม่ระบุ')+' · Shipment: '+E(j.shipment)+'<br>เส้นทาง: '+E(c.route||'–')+'</p><div class="detail-grid"><span>ลูกค้า</span><b>'+E(c.name||j.customer)+'</b><span>วันที่ส่ง</span><b>'+thai(j.date)+'</b><span>ทะเบียนรถ</span><b>'+E(j.driverId===me.id?j.plate||me.plate||'–':user(j.driverId).plate||'–')+'</b></div></section>'+
 '<section class="card stack"><h3>⌖ ตำแหน่ง GPS</h3><small>'+E(g?'บันทึกล่าสุด '+thai(g.at):'ยังไม่ได้บันทึกตำแหน่ง')+'</small>'+
 (editable?'<div class="row">'+B('บันทึกตำแหน่งตอนนี้','gps-once','subtle')+B(gpsWatch===null?'แชร์ GPS ขณะเปิดแอป':'หยุดแชร์ GPS','gps-live','subtle')+'</div>':'')+'</section>'+
 '<section class="card stack"><h3>▤ เอกสารที่ต้องนำกลับ</h3>'+(docs.length?docs.map((d,i)=>'<div class="doc">'+(j.checklist?(JSON.parse(j.checklist)[i]?.checked?'✓ ':'○ '):'')+E(d)+'</div>').join(''):'<small>ไม่ได้ระบุ</small>')+'</section>';
 let end='';
 if(!editable){end='<section class="card stack '+(j.status==='FAILED'?'failure-box':'success-box')+'"><h3>'+E(D.labels[j.status])+'</h3><p>'+E(D.returns[j.returnStatus]||'')+(j.note?'<br>หมายเหตุ: '+E(j.note):'')+'</p><small>เวลา: '+thai(j.endedAt)+'</small><small>งานถูกล็อก ติดต่อผู้ดูแลเพื่อแก้ไข</small></section>';}
 else if(!formMode)end=B('✓  ส่งงานสำเร็จ','finish-form','success-box wide','DONE')+B('⊗  ส่งงานไม่สำเร็จ','finish-form','failure-box wide','FAILED');
 else if(formMode==='FAILED')end='<form id="finish-failed" class="card stack"><div class="row space"><b class="danger">ส่งงานไม่สำเร็จ</b>'+B('← เปลี่ยน','finish-form')+'</div>'+txt('เหตุผลที่ส่งไม่สำเร็จ *','note','','required maxlength="1000"')+'<button class="btn red wide">ส่งงาน (ไม่สำเร็จ)</button></form>';
 else end='<form id="finish-ok" class="card stack"><div class="row space"><h3>สถานะการรับเอกสาร</h3>'+B('← เปลี่ยน','finish-form')+'</div>'+Object.entries(D.returns).map(([k,v])=>'<label class="choice"><input type="radio" name="returnStatus" value="'+k+'" required>'+E(v)+'</label>').join('')+'<div id="ret-extra"></div><button class="btn green wide">✓ ส่งงาน</button></form>';
 if(end.includes('<form')){
 const checklist=formMode==='DONE'?'<div id="doc-list" class="stack"><h3>เลือกเอกสารที่ได้รับจริง</h3>'+docs.map((d,i)=>'<label class="choice"><input type="checkbox" name="doc" value="'+i+'">'+E(d)+'</label>').join('')+(docs.length?'':'ยังไม่กำหนดชุดเอกสาร โปรดระบุในหมายเหตุ')+'</div>':'';
 end=end.replace(/<button class="btn (green|red) wide">/,m=>checklist+(!j.plant?plantField('ต้นทาง *','plant'):'')+'<small>เมื่อยืนยัน ระบบจะขอพิกัดสำหรับ Invoice นี้</small><div id="gpsMissing"></div>'+m);
}
driverShell(B('← กลับไปที่งาน','driver-back','subtle')+items+end);
}
function dstatus(rows){if(!rows.length||rows.every(j=>j.status==='PENDING'))return 'PENDING';if(rows.every(j=>j.closedAt||j.status==='DONE'||j.status==='FAILED'))return rows.some(j=>j.status==='FAILED')?'FAILED':'DONE';return 'IN_TRANSIT';}
const shortLink=j=>{const u=new URL(location.href);u.hash='track='+encodeURIComponent(j.trackingToken||'');return u.href;};
function grid(headers,rows,paging=true){
 const n=rows.length;let bar='';
 if(paging&&n>50){pg=Math.min(pg,Math.floor((n-1)/50));bar='<div class="row">'+(pg?B('ก่อนหน้า','pg','',pg-1):'')+E(pg*50+1)+'–'+E(Math.min(n,pg*50+50))+' / '+E(n)+(n>pg*50+50?B('ถัดไป','pg','',pg+1):'')+'</div>';rows=rows.slice(pg*50,pg*50+50)}
 return bar+ '<div class="scroll"><table><thead><tr>'+headers.map(x=>'<th>'+E(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(x=>'<tr>'+x.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(rows.length?'':blank('ไม่พบรายการ'))+'</div>';}
const matches=(query,...xs)=>!query||xs.join(' ').toLowerCase().includes(query.toLowerCase());
const search=(placeholder,q)=>'<input id="search" type="search" aria-label="ค้นหา" placeholder="'+E(placeholder)+'" value="'+E(q||'')+'">';
const actions=(...bs)=>'<span class="row small-actions">'+bs.join('')+'</span>';
function dashJobs(){return (data.jobs||[]).filter(j=>{
 if(originFilter&&j.plant!==originFilter)return false; if(dash.driver&&j.driverId!==dash.driver)return false;
 if(dash.mode==='month')return (j.date||'').slice(0,7)===dash.date.slice(0,7);
 if(dash.mode==='range')return j.date>=dash.date&&j.date<=dash.end;
 return j.date===dash.date;
});}
function viewDash(){
 const rows=dashJobs(), bucket=new Map();for(const j of rows){if(!bucket.has(j.shipment))bucket.set(j.shipment,[]);bucket.get(j.shipment).push(j)} const groups=[...bucket.values()];
 const s=Object.fromEntries(Object.keys(D.labels).map(k=>[k,groups.filter(g=>dstatus(g)===k).length]));
 const k=[['ทั้งหมด',groups.length],['ส่งสำเร็จ',s.DONE],['กำลังจัดส่ง',s.IN_TRANSIT],['ส่งงานไม่สำเร็จ',s.FAILED]];
 const pct=groups.length?Math.round(s.DONE/groups.length*100):0;
 return '<section class="card row space">'+brand('NPT Delivery Tracking','ติดตามและตรวจสอบผลการจัดส่ง')+
 '<div class="row fieldrow">'+filterPlant()+B('Export Excel','export','subtle')+'<select id="dash-driver" aria-label="พนักงานขับรถ">'+opt('','ทุกคน',dash.driver)+groupDrivers().map(u=>opt(u.id,u.name,dash.driver)).join('')+'</select>'+
 '<div class="tabs">'+[['day','รายวัน'],['month','รายเดือน'],['range','ช่วงวันที่']].map(([k,t])=>B(t,'date-mode',dash.mode===k?'primary':'',k)).join('')+'</div>'+
 '<input aria-label="วันที่" id="dash-date" type="'+(dash.mode==='month'?'month':'date')+'" value="'+E(dash.mode==='month'?dash.date.slice(0,7):dash.date)+'">'+(dash.mode==='range'?'<input aria-label="ถึงวันที่" id="dash-end" type="date" value="'+E(dash.end)+'">':'')+'</div></section>'+
 '<section class="card stack"><div class="row space"><h3>เส้นทางการจัดส่ง</h3>'+B('ดูรายละเอียดเส้นทาง →','nav','subtle','GPS Tracking')+'</div><div class="steps">'+[['PENDING','▤ รอจัดส่ง'],['IN_TRANSIT','▱ กำลังจัดส่ง'],['DONE','✓ ส่งสำเร็จ']].map(([k,v])=>'<div><b>'+v+'</b><br><small>'+s[k]+' เที่ยว</small></div>').join('')+'</div></section>'+
 '<section class="card row"><div class="donut" style="--ratio:'+pct+'%"><b>'+pct+'%</b></div><div class="grid4" style="flex:1">'+k.map(([n,v])=>'<div class="stat"><small>'+E(n)+'</small><br><strong>'+v+'</strong> <small>เที่ยว</small></div>').join('')+'</div></section>'+
 '<div class="cols"><section class="card stack"><h3>สถานะการจัดส่ง</h3>'+k.slice(1).map(([n,v])=>'<div class="row space"><span>'+E(n)+'</span><b>'+v+' เที่ยว</b></div>').join('')+'</section>'+
 '<section class="card stack"><h3>สถานะเอกสารคืน</h3>'+Object.entries(D.returns).map(([k,v])=>'<div class="row space"><span>'+E(v)+'</span><b>'+rows.filter(j=>j.returnStatus===k).length+' Invoice</b></div>').join('')+'</section></div>'+
 '<section class="card stack"><h3>Driver Performance</h3>'+grid(['พนักงานขับรถ','ทั้งหมด','สำเร็จ','ไม่สำเร็จ'],groupDrivers().filter(u=>rows.some(j=>j.driverId===u.id)).map(u=>[E(u.name),rows.filter(j=>j.driverId===u.id).length,rows.filter(j=>j.driverId===u.id&&j.status==='DONE').length,rows.filter(j=>j.driverId===u.id&&j.status==='FAILED').length]))+'</section>'+
 '<section class="card row space"><h3>▤ สถานะ Google Sheets</h3>'+tag('DONE','อ่านข้อมูลผ่าน Apps Script แล้ว')+'</section>';
}
function results(){
 const q=filters[page]||'', jobs=(data.jobs||[]);
 if(page==='Jobs'){
  const s=filters.jobStatus||'',rs=filters.jobReturn||'';
  return grid(['Plant','Shipment','Invoice','Customer','Driver','Delivery','Status','Return','GPS ส่งงาน','Action'],jobs.filter(j=>(!originFilter||j.plant===originFilter)&&matches(q,j.invoice,j.shipment,j.customer,j.customerCode,j.customerName,cust(j.customer).name,j.plate,j.driverName)&&(!s||j.status===s)&&(!rs||j.returnStatus===rs)).map(j=>[E(j.plant||'–'),E(j.shipment),E(j.invoice),E(j.customerName||cust(j.customer).name),E(j.driverName||user(j.driverId).name||'–'),thai(j.date),tag(j.status),E(D.returns[j.returnStatus]||'–'),j.gpsAt?'<a target="_blank" rel="noopener noreferrer" href="https://maps.google.com/?q='+encodeURIComponent(j.gpsLat+','+j.gpsLng)+'">ดูแผนที่</a>':E(j.gpsReason||'–'),actions(B('รายละเอียด','details','',j.id),j.closedAt&&j.driverId?B('ปลดล็อก','unlock','subtle',j.id):'',j.status==='PENDING'?B('เก็บ','archive','danger','Jobs:'+j.id):'')]));
 }
 if(page==='Drivers'||page==='Admins'){
  const admin=page==='Admins';const users=(data.users||[]).filter(u=>u.role===(admin?'admin':'driver')&&matches(q,u.name,u.phone,u.plate,u.supplier));
  return grid(admin?['Name','Phone','PIN','Actions']:['Name','Supplier','Vehicle','Type','Phone','PIN','Actions'],users.map(u=>[
   E((u.active==='no'?'[ปิด] ':'')+u.name+(u.id===data.me?.id?' (คุณ)':'')),...(admin?[]:[E(u.supplier),E(u.plate),E(u.vehicleType)]),E(u.phone),'••••',
   actions(B(u.active==='no'?'ตั้งรหัสและเปิดใช้':'แก้ไข','edit-user','subtle',u.id),u.id===data.me?.id||u.active==='no'?'':B('ปิดบัญชี','archive','danger','Users:'+u.id))]));
 }
 if(page==='Customers'){
  return grid(['Customer Name','Code','Returned Document','Plant เริ่มต้น','Route','Remark','Actions'],(data.customers||[]).filter(c=>c.active!=='no'&&matches(q,c.id,c.name,c.code)).map(c=>[E(c.name),E(c.code),E(c.documents),E(c.plant||'–'),E(c.route),E(c.remark),actions(B('แก้ไข','edit-customer','subtle',c.id),B('ลบ','archive','danger','Customers:'+c.id))]));
 }
 if(page==='Shipments'){const byTrip=new Map();for(const j of jobs){if(!byTrip.has(j.shipment))byTrip.set(j.shipment,[]);byTrip.get(j.shipment).push(j)}
  return grid(['Shipment No.','Plant','Customer','Code','Delivery','Invoices','Status','Actions'],(data.shipments||[]).filter(s=>matches(q,s.id,s.customer,cust(s.customer).name)).map(s=>{
   const jj=byTrip.get(s.id)||[],ss=dstatus(jj);
   return [E(s.id),E(s.plant||'–'),E(s.customer||'หลายลูกค้า / ไม่ระบุ'),E(cust(s.customer).code||'–'),thai(s.date),B(jj.filter(j=>j.closedAt).length+'/'+jj.length+' Invoice','invoices','subtle',s.id),tag(ss,({DONE:'Completed',IN_TRANSIT:'In Progress',PENDING:'Pending',FAILED:'Failed'})[ss]),actions(B('แก้ไข','edit-shipment','subtle',s.id),B('ลบ','archive','danger','Shipments:'+s.id))];
  }));
 }
 if(page==='Tracking'){
  return grid(['Invoice','Customer','Delivery','Status','Tracking Link'],jobs.filter(j=>matches(q,j.invoice,j.customer,cust(j.customer).name)).map(j=>[E(j.invoice),E(cust(j.customer).name),thai(j.date),tag(j.status),actions(B('คัดลอกลิงก์','copy-link','subtle',j.id),'<a class="btn" href="'+E(shortLink(j))+'" target="_blank" rel="noopener noreferrer">เปิด ↗</a>')]));
 }
 const drvs=groupDrivers().filter(u=>jobs.some(j=>j.status==='IN_TRANSIT'&&j.driverId===u.id)).filter(u=>matches(q,u.name,u.plate,...jobs.filter(j=>j.driverId===u.id).map(j=>j.shipment)));
 return '<div class="cols"><section class="card stack"><h3>แผนที่การจัดส่ง</h3><div class="map"><iframe referrerpolicy="no-referrer" title="แผนที่ภาพรวมกรุงเทพ" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=100.35%2C13.62%2C100.73%2C13.92&amp;layer=mapnik"></iframe></div><small>แผนที่ภาพรวม ไม่ส่งพิกัดคนขับไปยังแผนที่จนกดเปิดลิงก์รายคน</small></section><section class="card stack"><h3>Driver ที่กำลังจัดส่ง ('+drvs.length+')</h3>'+
 (drvs.length?drvs.map(u=>{const g=(data.gps||[]).find(g=>g.id===u.id);return '<div class="card stack"><div class="row space"><b>'+E(u.name)+'</b>'+tag(g?'DONE':'',g?'มี GPS':'รอ GPS')+'</div><small>'+E(u.plate)+' · '+E(g?.plant||'–')+' · '+E(jobs.filter(j=>j.driverId===u.id&&j.status==='IN_TRANSIT').map(j=>j.shipment).filter((x,i,a)=>a.indexOf(x)===i).join(', '))+'</small>'+(g?'<small>'+E(g.lat)+', '+E(g.lng)+' · '+thai(g.at)+'</small><a rel="noopener noreferrer" target="_blank" href="https://www.openstreetmap.org/?mlat='+encodeURIComponent(g.lat)+'&amp;mlon='+encodeURIComponent(g.lng)+'#map=15/'+encodeURIComponent(g.lat)+'/'+encodeURIComponent(g.lng)+'">เปิดตำแหน่งในแผนที่ ↗</a>':'')+'</div>';}).join(''):blank('ไม่พบ Driver ที่กำลังจัดส่ง'))+'</section></div>';
}
function adminContent(){
 if(page==='History')return '<section class="card stack"><h1>ค้นประวัติ</h1><small>ค้นทั้งงานปัจจุบัน ประวัติเดิม และงานที่เก็บหลัง 90 วัน</small><form class="stack" id="historyForm">'+textField('Shipment / Invoice / ลูกค้า / วันที่ YYYY-MM-DD','q',historyQ,'required minlength="2"')+'<button class="btn primary">ค้นหา</button><output></output></form><div id="historyRows"></div></section>';
 if(page==='Dashboard')return viewDash();
 const add={Drivers:['+ New Driver','edit-user'],Admins:['+ New Admin','edit-user'],Customers:['+ New Customer','edit-customer'],Shipments:['+ New Shipment','edit-shipment']}[page];
 const desc={Jobs:'ค้นหาและติดตามงานราย Invoice',Tracking:'แชร์ลิงก์ติดตามการจัดส่งให้ลูกค้า','GPS Tracking':'ตำแหน่งล่าสุดของพนักงานขับรถที่กำลังจัดส่ง'}[page]||'จัดการรายการและค้นหาข้อมูล';
 return '<section class="row space"><div><h1>'+E(page)+'</h1><small>'+E(desc)+'</small></div>'+ (add?B(...add,'primary'):'')+'</section>'+
 '<section class="card stack"><div class="row fieldrow">'+search(page==='GPS Tracking'?'ค้น Driver, ทะเบียน หรือ Shipment…':'ค้นหา…',filters[page])+
 (page==='Jobs'?filterPlant()+'<select id="job-status" aria-label="สถานะงาน">'+opt('','All statuses',filters.jobStatus)+Object.entries(D.labels).map(([k,v])=>opt(k,v,filters.jobStatus)).join('')+'</select><select id="job-return" aria-label="เอกสารคืน">'+opt('','All returns',filters.jobReturn)+Object.entries(D.returns).map(([k,v])=>opt(k,v,filters.jobReturn)).join('')+'</select>':'')+'</div><div id="results">'+results()+'</div></section>';
}
function showAdmin(){
 root.innerHTML='<div class="shell"><aside>'+brand('Delivery Admin')+'<nav>'+Object.entries(routeLabels).map(([k,v])=>'<button class="nav '+(page===k?'on':'')+'" data-act="nav" data-arg="'+E(k)+'">'+navIcons[k]+'  '+E(v)+'</button>').join('')+'</nav><small>'+E(data.me?.name||'')+'</small>'+B('Sign out','logout')+'</aside><main class="admin stack">'+(page==='History'?'':'<div class="row space"><small>แสดงข้อมูลล่าสุดที่โหลดใน 15 วินาทีเมื่อกลับมาเมนูเดิม</small>'+B('โหลดข้อมูลใหม่','refresh','subtle')+'</div>')+adminContent()+'</main></div>';
}
function render(){({home:showHome,login:showLogin,customer:showCustomer,driver:showDriver,admin:showAdmin}[screen]||showHome)();}
const memo=new Map();
async function refresh(redraw=true,reuse=false){
 const n=++seq, month=dash.date.slice(0,7);
 const key=JSON.stringify([page,dash.mode,dash.date,dash.end]),cached=memo.get(key);
 if(reuse&&cached&&Date.now()-cached.at<15000){data=cached.data;render();return;}
 const target=screen==='admin'&&redraw?$('main.admin'):null;
 if(target)target.innerHTML='<section class="card" role="status">กำลังโหลด '+E(routeLabels[page])+'…</section>';
 let result;
 try{result=await api('read',{mode:page,start:dash.mode==='month'?month+'-01':dash.date,end:dash.mode==='month'?month+'-31':dash.mode==='range'?dash.end:dash.date});
 }catch(e){if(target&&n===seq)target.innerHTML='<section class="card">'+E(e.message)+' '+B('ลองอีกครั้ง','refresh')+'</section>';throw e;}
 if(n!==seq)return;
 if(result.version!==121)throw Error('กรุณาอัปเดต Apps Script เป็น 1.2.1 ก่อนใช้งาน');
 data=result;
 if(result.me.role==='admin'&&['Drivers','Admins','Customers','Shipments','Jobs','Tracking','Dashboard'].includes(page)){
   if(memo.size>=8)memo.delete(memo.keys().next().value);
   memo.set(key,{at:Date.now(),data});
 }
 if(redraw)render();
}
function openDialog(title,body){dlg.innerHTML='<div class="stack"><div class="row space"><h2>'+E(title)+'</h2>'+B('ปิด','dialog-close')+'</div>'+body+'</div>';if(!dlg.open)dlg.showModal();}
const customerOpts=v=>opt('','เลือกลูกค้า / ไม่ระบุ',v)+(data.customers||[]).filter(c=>c.active!=='no').map(c=>opt(c.id,c.name+' ('+c.code+')',v)).join('');
function editUser(id){
 const u=user(id), r=u.role||(page==='Admins'?'admin':'driver'),isA=r==='admin';
 openDialog((id?'Edit ':'New ')+(isA?'Admin':'Driver'),'<form id="saveUser" class="stack"><input type="hidden" name="role" value="'+r+'"><input type="hidden" name="id" value="'+E(id)+'">'+
 textField(isA?'Admin Name *':'Driver Name *','name',u.name||'','required')+
 (!isA?'<div class="form-grid">'+plantField('Plant ประจำ (รับงานข้ามได้)','plant',u.plant,'ไม่ระบุ')+textField('Supplier','supplier',u.supplier||'')+textField('Vehicle Plate','plate',u.plate||'')+textField('Vehicle Type','vehicleType',u.vehicleType||'4 ล้อ')+'</div>':'')+
 textField('Phone Number *','phone',u.phone||'','required inputmode="tel" pattern="[0-9]{8,15}"')+
 '<label>'+E(id&&u.active!=='no'?'รหัสใหม่ (เว้นว่างถ้าไม่เปลี่ยน)':'PIN / Password *')+'<input name="pin" type="password" '+(id&&u.active!=='no'?'':'required')+' '+(isA?'minlength="12" maxlength="128"':'pattern="[0-9]{4}" maxlength="4" inputmode="numeric"')+' autocomplete="new-password"></label><button class="btn primary">บันทึก</button><output class="result error"></output></form>');
}
function editCustomer(id){
 const c=cust(id);
 openDialog(id?'Edit Customer':'New Customer','<form id="saveCustomer" class="stack">'+textField('ตัวย่อลูกค้า *','id',id,'required pattern="[a-zA-Z0-9][a-zA-Z0-9_\\x2D]{0,23}" '+(id?'readonly':''))+textField('Customer Name *','name',id?c.name:'','required')+textField('Code *','code',c.code||'','required')+textField('Returned Document','documents',c.documents||'','placeholder="เช่น ขาว,เหลือง,สำเนาชมพู"')+plantField('Plant เริ่มต้น (ไม่จำกัดต้นทาง)','plant',c.plant,'ไม่ระบุ')+textField('Route','route',c.route||'')+txt('Remark','remark',c.remark||'')+'<button class="btn primary">บันทึก</button><output class="result error"></output></form>');
}
function editShipment(id){
 const s=(data.shipments||[]).find(x=>x.id===id)||{};
 openDialog(id?'Edit Shipment':'New Shipment','<form id="saveShipment" class="stack">'+plantField('Plant ต้นทาง *','plant',s.plant)+textField('Shipment Number *','id',id,'required inputmode="numeric" pattern="[0-9]{1,30}" '+(id?'readonly':''))+sl('Customer','customer',customerOpts(s.customer))+textField('Delivery Date *','date',s.date||today(),'type="date" required')+'<button class="btn primary">บันทึก</button><output class="result error"></output></form>');
}
function showInvoices(id){
 const s=(data.shipments||[]).find(x=>x.id===id);if(!s)return;
 const jobs=(data.jobs||[]).filter(j=>j.shipment===id);
 openDialog('Invoices · '+id,'<section class="card"><div class="row space"><b>'+E(s.customer||'หลายลูกค้า / ไม่ระบุ')+'</b>'+tag(dstatus(jobs))+'</div><small>Delivery: '+thai(s.date)+'</small></section>'+
 '<form id="addInvoice" class="stack"><input type="hidden" name="shipment" value="'+E(id)+'"><h3>Add Invoice to Shipment</h3>'+textField('Invoice No. *','invoice','','required inputmode="numeric" pattern="[0-9]{1,30}"')+sl('Customer','customer',customerOpts(s.customer))+textField('วันที่ส่ง','date',s.date,'type="date" required')+
 '<button class="btn primary">+ เพิ่ม Invoice</button><output class="result error"></output></form>'+
 jobs.map(j=>'<div class="card row space"><div><b>'+E(j.invoice)+'</b><br>'+tag(j.status)+'</div>'+(j.status==='IN_TRANSIT'?'<small>กำลังจัดส่ง</small>':B('เก็บ','archive','danger','Jobs:'+j.id))+'</div>').join(''));
}
const permissionHelp='เปิดลิงก์ใน Chrome แล้วแตะไอคอนข้างแถบที่อยู่ → สิทธิ์ • ตรวจสิทธิ์ของ Chrome ในการตั้งค่ามือถือด้วย';
function cameraIssue(e){
 if(['NotAllowedError','SecurityError'].includes(e.name))return 'กล้องถูกปฏิเสธหรือถูกบล็อก '+permissionHelp;
 if(e.name==='NotReadableError')return 'กล้องอาจถูกใช้อยู่ ปิดแอปกล้องอื่นแล้วลองใหม่';
 if(e.name==='NotFoundError')return 'ไม่พบกล้อง ลองถ่ายรูปหรืออัปโหลดรูป QR';
 return 'เปิดกล้องไม่ได้ '+permissionHelp;
}
function locationIssue(e){
 return e.code===1?'ไม่ได้รับสิทธิ์ตำแหน่ง '+permissionHelp:e.code===3?'หมดเวลาหาตำแหน่ง ลองใหม่ในที่โล่ง':'เปิดตำแหน่งในมือถือแล้วลองอีกครั้ง';
}
async function getLens(){
 if(!navigator.mediaDevices?.getUserMedia)throw Error('camera unavailable');
 try{return await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});}
 catch(e){if(!['NotFoundError','OverconstrainedError','TypeError'].includes(e.name))throw e;
 return navigator.mediaDevices.getUserMedia({video:true,audio:false});}
}
function devicePanel(){
 if(screen!=='driver')return;
 openDialog('สิทธิ์ของคนขับ',`<div class="access stack">
 <section><h3>กล้อง</h3><p>ใช้สแกน QR รับงาน กล้องจะปิดทันทีหลังตรวจสิทธิ์</p>
 ${B('ขอสิทธิ์กล้อง','allow-camera','primary wide')}<output id="access-camera" aria-live="polite"></output></section>
 <section><h3>ตำแหน่ง GPS</h3><p>ตรวจสิทธิ์บนเครื่องโดยยังไม่ส่งพิกัด เมื่อต้องการส่งพิกัด ให้กดบันทึกหรือแชร์ในงานที่กำลังส่ง</p>
 ${B('ขอสิทธิ์ GPS','allow-gps','primary wide')}<output id="access-gps" aria-live="polite"></output></section>
 <small>หากเปิดจากแอปแชตแล้วไม่มีคำขอ ให้เปิดลิงก์นี้ใน Chrome</small>
 ${B('ไปหน้างาน','dialog-close','wide')}</div>`);
 for(const name of ['camera','gps']){
  const out=$('#access-'+name);
  if(navigator.permissions?.query)navigator.permissions.query({name:name==='gps'?'geolocation':'camera'}).then(p=>{
   if(!out.isConnected||out.textContent)return;
   if(p.state==='granted')out.textContent='อนุญาตแล้ว';
   if(p.state==='denied')out.textContent='ถูกบล็อก • '+permissionHelp;
  }).catch(()=>{});
 }
}
async function requestAccess(kind,button){
 if(screen!=='driver'||button.disabled)return;
 const out=$('#access-'+kind);if(!out)return;
 button.disabled=true;out.textContent='กำลังตรวจสอบ…';out.className='';
 try{
  if(kind==='camera'){
   const stream=await getLens();stream.getTracks().forEach(t=>t.stop());
   out.textContent='กล้องพร้อมใช้งาน • ปิดกล้องแล้ว';
  }else{
   if(!navigator.geolocation){out.textContent='ไม่พบ GPS • '+permissionHelp;return;}
   await new Promise((ok,fail)=>navigator.geolocation.getCurrentPosition(()=>ok(),fail,{timeout:15000,maximumAge:0,enableHighAccuracy:true}));
   out.textContent='อ่านตำแหน่งได้ • ยังไม่ได้แชร์พิกัด';
  }
 }catch(e){out.className='warn';out.textContent=kind==='camera'?cameraIssue(e):locationIssue(e);}
 finally{button.disabled=false;}
}
let lensRun=0;
function stopCamera(){lensRun++;
 const video=$('#camera');if(video){video.srcObject=null;video.hidden=true;}
 const hint=$('#camera-hint');if(hint)hint.hidden=false;
 if(videoStream){videoStream.getTracks().forEach(t=>t.stop());videoStream=null;}}
dlg.addEventListener('close',stopCamera);
function scanStatus(message,error=false){const el=$('#scan-status');if(el){el.textContent=message;el.classList.toggle('error',error);}}
function startScan(){
 openDialog('สแกน QR งาน','<div class="scan-view"><video id="camera" autoplay playsinline muted hidden></video><canvas id="canvas"></canvas><span id="camera-hint">กดเปิดกล้อง หรือเลือกรูป QR</span></div>'+
 '<div class="row">'+B('เปิดกล้อง','camera','subtle')+'<label class="btn">ถ่ายรูป QR<input id="qr-photo" type="file" accept="image/*" capture="environment" hidden></label><label class="btn">อัปโหลดรูป QR<input id="qr-file" type="file" accept="image/*" hidden></label></div>'+
 '<form id="scan-form" class="stack">'+plantField('Plant ที่รับสินค้าจริง *','plant')+(data.me.plant?'<small>Plant ประจำ '+E(data.me.plant)+' · รับงานข้ามได้</small>':'')+'<div id="choices" class="stack"></div>'+txt('ข้อความ QR / เครื่องสแกน','raw','','required maxlength="8192"')+
 '<button class="btn primary wide">รับงานจาก QR</button><output id="scan-status" class="result" aria-live="polite"></output></form>');
}
function decodeFrame(source){
 const cv=$('#canvas'), w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height;
 if(!cv||!w||!h)return null;
 const scale=Math.min(1,1500/Math.max(w,h));cv.width=Math.max(1,Math.round(w*scale));cv.height=Math.max(1,Math.round(h*scale));
 const cx=cv.getContext('2d',{willReadFrequently:true});cx.drawImage(source,0,0,cv.width,cv.height);
 const im=cx.getImageData(0,0,cv.width,cv.height);
 return window.jsQR(im.data,im.width,im.height,{inversionAttempts:'attemptBoth'})?.data||null;
}
async function scanRaw(raw){
 if(busy)return;busy=true;stopCamera();
 try{
  const form=$('#scan-form');form.elements.raw.value=raw;
  const plant=form.elements.plant.value;
  if(!plant)throw Error('เลือก Plant แล้วกดรับงานจาก QR');
  const choices=Object.fromEntries([...form.querySelectorAll('#choices select')].map(x=>[x.name,x.value]));
  // SAP pads unused invoice slots with trailing delimiters.
  if(raw.length<=8192)raw=raw.trim().replace(/[$]{2,}$/,'$');
  const o=await api('scan',{raw,plant,choices});
  if(o.choices){if(!Object.keys(choices).length)$('#choices').innerHTML=o.choices.map(c=>sl(c.alias+' · Invoice '+c.invoice,c.invoice,opt('','ยืนยันรหัสลูกค้า')+c.options.map(x=>opt(x.id,x.name+' · '+x.code)).join(''))).join('');scanStatus('ชื่อซ้ำ กรุณาเลือกรหัสให้ตรงใบส่งของ',true);return;}dlg.close();selected='';formMode='';await refresh();
  notice('อ่าน '+o.read+' • สร้างใหม่ '+o.created+' • รับงานเดิม '+o.assigned+' • มีแล้ว '+o.existing+' • ข้าม '+o.blocked);
 }catch(e){
  if(!dlg.open){startScan();const t=$('#scan-form textarea');if(t)t.value=raw;}
  scanStatus(e.message,true);
 }finally{busy=false;}
}
async function startCamera(){
 if(!window.jsQR){scanStatus('โหลดตัวอ่าน QR ไม่สำเร็จ ลองรีเฟรชหน้าเว็บ',true);return;}
 stopCamera();const run=lensRun;scanStatus('กำลังเปิดกล้อง…');
 try{
  const v=$('#camera'), h=$('#camera-hint');
  const stream=await getLens();
  if(run!==lensRun||!dlg.open||!v?.isConnected){stream.getTracks().forEach(x=>x.stop());return;}
  scanStatus('');videoStream=stream;v.srcObject=stream;v.hidden=false;h.hidden=true;await v.play();
  const tick=()=>{
   if(videoStream!==stream||!dlg.open||!v.isConnected)return;
   try{const raw=decodeFrame(v);if(raw){$('#choices').innerHTML='';v.hidden=true;h.hidden=false;h.textContent='อ่าน QR แล้ว';const t=$('#scan-form textarea');t.value=raw;scanRaw(raw);return;}}catch{}
   setTimeout(tick,240);
  };
  tick();
 }catch(e){if(run===lensRun){stopCamera();scanStatus(cameraIssue(e),true);}}
}
async function imageScan(file){
 if(!file||!window.jsQR)return;
 if(file.size>15*1024*1024){scanStatus('รูปใหญ่เกิน 15 MB',true);return;}
 stopCamera();const u=URL.createObjectURL(file);
 try{
  const im=new Image();im.src=u;await im.decode();const raw=decodeFrame(im);
  if(!raw){scanStatus('อ่าน QR จากรูปนี้ไม่ได้ ลองรูปที่เห็น QR ครบและคมชัด',true);return;}
  $('#scan-form textarea').value=raw;await scanRaw(raw);
 }catch{scanStatus('เปิดรูปไม่ได้ ลองไฟล์ PNG หรือ JPEG',true);}finally{URL.revokeObjectURL(u);}
}
function confirmAction(title,body,cmd,value){
 openDialog(title,'<p>'+E(body)+'</p><form id="confirm-action" class="stack"><input type="hidden" name="command" value="'+E(cmd)+'"><input type="hidden" name="value" value="'+E(value)+'"><button class="btn red">ยืนยัน</button><output class="result error"></output></form>');
}
async function gpsWrite(pos){
 const coord=await api('gps',{jobId:selected,lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy});if(screen==='driver')data.gps=[coord];
}
function gpsOnce(){
 if(!navigator.geolocation){notice('เบราว์เซอร์นี้ไม่มี GPS');return;}
 navigator.geolocation.getCurrentPosition(p=>!document.hidden&&screen==='driver'&&gpsWrite(p).then(()=>notice('บันทึก GPS แล้ว')).catch(e=>notice(e.message)),e=>notice(locationIssue(e)),{enableHighAccuracy:true,timeout:12000,maximumAge:30000});
}
function gpsLive(){
 if(gpsWatch!==null){stopGps();render();notice('หยุดแชร์ GPS แล้ว');return;}
 if(!navigator.geolocation){notice('เบราว์เซอร์นี้ไม่มี GPS');return;}
 let last=0;gpsWatch=navigator.geolocation.watchPosition(p=>{if(gpsWatch===null||document.hidden||Date.now()-last<25000)return;last=Date.now();gpsWrite(p).catch(e=>{stopGps();render();notice(e.message);});},e=>{stopGps();render();notice(locationIssue(e));},{enableHighAccuracy:true,maximumAge:15000,timeout:15000});
 render();notice('เปิด GPS เฉพาะขณะใช้งานหน้าแอป');
}
async function leave(){stopGps();stopCamera();try{await api('logout');}catch{} account(''); data={};historyQ='';originFilter='';selected='';formMode='';stopGps();screen='home';history.replaceState(null,'',location.pathname+location.search);render();}
function exportJobs(){
 const cols=['plant','shipment','invoice','date','customerName','customerCode','route','driverName','plate','supplier','status','documents','returnStatus','checklist','note','receiverId','startedAt','endedAt','gpsLat','gpsLng','gpsAccuracy','gpsAt','gpsReason'];
 const rows=[cols,...dashJobs().map(j=>cols.map(k=>j[k]??''))];
 DeliveryXlsx.download(rows,'Delivery_Tracking_'+today()+'.xlsx');
}
let processing=false;
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('button[data-act]');if(!b)return;
 const act=b.dataset.act,arg=b.dataset.arg||'';
 try{
  if(act==='home'){screen='home';history.replaceState(null,'',location.pathname+location.search);render();}
  else if(act==='login-page'){roleWanted=arg;screen='login';render();}
  else if(act==='logout'){await leave();}
  else if(act==='nav'){page=arg;pg=0;if(page==='History'){seq++;render()}else await refresh(true,true);}
  else if(act==='pg'){pg=Number(arg);if(page==='Dashboard')render();else $('#results').innerHTML=results();}
  else if(act==='historyPage')await lookup(Number(arg));
  else if(act==='details'){const j=data.jobs.find(x=>x.id===arg);openDialog('Invoice '+j.invoice, '<p>'+[j.plant,j.customerName,j.customerCode,j.driverName,j.plate,j.supplier,j.route,thai(j.endedAt),j.note,j.gpsReason,j.receiverId?user(j.receiverId).name:''].map(E).join(' · ')+'</p>'+E(j.documents||'')+(j.checklist?JSON.parse(j.checklist).map(x=>'<p>'+(x.checked?'✓ ':'○ ')+E(x.label)+'</p>').join(''):''));}
  else if(act==='unlock')confirmAction('ปลดล็อกงาน','เปิดให้คนขับเดิมส่งงานใหม่และบันทึกผลเก่าใน Events','unlock',arg);
  else if(act==='date-mode'){pg=0;dash.mode=arg;if(dash.end<dash.date)dash.end=dash.date;refresh().catch(e=>notice(e.message));}
  else if(act==='permissions')devicePanel();
  else if(act==='allow-camera'||act==='allow-gps')await requestAccess(act.slice(6),b);
  else if(act==='scan-open'){startScan();await startCamera();}
  else if(act==='camera')await startCamera();
  else if(act==='refresh'){await refresh();notice('อัปเดตแล้ว');}
  else if(act==='job'){selected=arg;formMode='';render();window.scrollTo(0,0);}
  else if(act==='driver-back'){selected='';formMode='';render();window.scrollTo(0,0);}
  else if(act==='finish-form'){formMode=arg;render();if(arg)requestAnimationFrame(()=>$('#finish-ok,#finish-failed')?.scrollIntoView({block:'nearest'}));}
  else if(act==='dialog-close')dlg.close();
  else if(act==='edit-user')editUser(arg);
  else if(act==='edit-customer')editCustomer(arg);
  else if(act==='edit-shipment')editShipment(arg);
  else if(act==='invoices')showInvoices(arg);
  else if(act==='archive'&&arg.startsWith('Users:'))confirmAction('ปิดบัญชี','บัญชีนี้จะเข้าสู่ระบบไม่ได้จนกว่าจะเปิดใช้อีกครั้ง','archive',arg);
  else if(act==='archive')confirmAction('เก็บรายการถาวร','รายการจะไม่แสดงในหน้าปัจจุบัน กดยืนยันเพื่อดำเนินการ','archive',arg);
  else if(act==='copy-link'){
   const j=(data.jobs||[]).find(j=>j.id===arg);if(!j)return;
   try{await navigator.clipboard.writeText(shortLink(j));notice('คัดลอกลิงก์ติดตามแล้ว');}
   catch{openDialog('คัดลอกลิงก์ติดตาม',textField('Tracking Link','tracking',shortLink(j),'readonly'));const field=$('#dialog input');field.select();}
  }
  else if(act==='export')exportJobs();
  else if(act==='gps-once')gpsOnce();
  else if(act==='gps-live')gpsLive();
  else if(act==='install'){if(installOffer){const offer=installOffer;installOffer=null;try{await offer.prompt();return;}catch{}}
   openDialog('วิธีติดตั้งแอป','<p><b>Android</b><br>เปิดใน Chrome กด ⋮ แล้วเลือก “เพิ่มไปยังหน้าจอหลัก” หรือ “ติดตั้งแอป”</p><p><b>iPhone / iPad</b><br>เปิดใน Safari กดปุ่มแชร์ แล้วเลือก “เพิ่มไปยังหน้าจอโฮม”</p>');}
 }catch(e){notice(e.message);}
});
document.addEventListener('input',ev=>{
 if(ev.target.name==='raw'&&$('#choices'))$('#choices').innerHTML='';if(ev.target.id!=='search')return;pg=0;filters[page]=ev.target.value;const node=$('#results');if(node)node.innerHTML=results();
});
document.addEventListener('change',ev=>{
 const el=ev.target;
 if(el.name==='filterPlant'){originFilter=el.value;pg=0;render();}
 else if(['qr-file','qr-photo'].includes(el.id)){imageScan(el.files[0]);el.value='';}
 else if(el.id==='dash-driver'){pg=0;dash.driver=el.value;render();}
 else if(el.id==='dash-date'&&el.value){dash.date=dash.mode==='month'?el.value+'-01':el.value;if(dash.end<dash.date)dash.end=dash.date;refresh().catch(e=>notice(e.message));}
 else if(el.id==='dash-end'&&el.value){dash.end=el.value<dash.date?dash.date:el.value;refresh().catch(e=>notice(e.message));}
 else if(el.id==='job-status'||el.id==='job-return'){pg=0;filters[el.id==='job-status'?'jobStatus':'jobReturn']=el.value;$('#results').innerHTML=results();}
 else if(el.name==='returnStatus'){
  const list=$('#doc-list',el.form), full=el.value==='FULL';
  const boxes=list.querySelectorAll('input[name="doc"]');
  if(full||list.hidden)boxes.forEach(box=>box.checked=full);
  list.hidden=full;
  list.style.display=full?'none':'';
  $('#ret-extra').innerHTML=el.value==='PARTIAL'?txt('หมายเหตุ *','note','','required maxlength="1000"'):el.value==='HANDOFF'?sl('พนักงานขับรถที่รับมอบ *','receiverId',opt('','เลือกพนักงานขับรถ')+groupDrivers().filter(u=>u.id!==data.me?.id).map(u=>opt(u.id,u.name+(u.plate?' · '+u.plate:''))).join('')):'';
  if(full)$('#ret-extra').textContent=boxes.length?'รับครบทั้ง '+boxes.length+' รายการ':'ยังไม่ได้กำหนดรายการเอกสาร กรุณาแจ้งผู้ดูแล';
  el.form.querySelector('button.green').disabled=full&&!boxes.length;
  const rece=$('#ret-extra select');if(rece)rece.required=true;
 }
});
document.addEventListener('submit',async ev=>{
 const f=ev.target,formId=f.getAttribute('id');if(!formId)return;ev.preventDefault();const b=Object.fromEntries(new FormData(f));const out=f.querySelector('output');
 if(formId==='scan-form'){await scanRaw(b.raw);return;}
 if(processing)return;processing=true; const submit=f.querySelector('button:not([type=button])');const label=submit?.textContent;
 if(submit){submit.disabled=true;submit.textContent='กำลังดำเนินการ…';}
 if(out)out.textContent='';
 let saved=false;
 try{
  if(formId==='historyForm'){historyQ=b.q;await lookup(0);}else if(formId==='login'){
   const r=await api('login',{phone:b.phone,pin:b.pin,role:roleWanted});account(r.token,!!b.remember);page='Dashboard';
   await refresh(false);screen=r.role==='admin'?'admin':'driver';selected='';formMode='';page='Dashboard';render();if(screen==='driver')devicePanel();
  }else if(formId==='track-form'){
   submittedInvoice=b.invoice.trim();trackResult=null;
   try{trackResult=await api('track',{invoice:submittedInvoice,token:scanToken});}finally{render();}
  }else if(formId==='finish-ok'||formId==='finish-failed'){
   const checked=new FormData(f).getAll('doc');
   const currentId=selected;const position=b.gpsReason?null:await positionNow();
   if(!f.isConnected||currentId!==selected)return; if(!position&&!b.gpsReason){$('#gpsMissing').innerHTML=txt('อ่าน GPS ไม่ได้ ระบุเหตุผลเพื่อส่งโดยไม่มีพิกัด หรือกดยืนยันเพื่อลองใหม่','gpsReason');return;}
   const v=await api('finish',{...b,checked,position,id:selected,outcome:formId==='finish-ok'?'DONE':'FAILED'});
   saved=true;if(v.status==='DONE')selected='';formMode='';await refresh();if(!data.jobs.some(j=>j.status==='IN_TRANSIT'))stopGps();notice(v.status==='DONE'?'บันทึกการส่งงานแล้ว':'บันทึกเหตุผลที่ส่งไม่สำเร็จแล้ว');
  }else if(formId==='confirm-action'){
   if(b.command==='archive'){const i=b.value.indexOf(':');await api('archive',{kind:b.value.slice(0,i),id:b.value.slice(i+1)});}
   else if(b.command==='unlock')await api('unlock',{id:b.value});
   saved=true;dlg.close();await refresh();notice('บันทึกแล้ว');
  }else if(['saveUser','saveCustomer','saveShipment','addInvoice'].includes(formId)){
   await api(formId,b);saved=true;
   if(formId==='saveUser'&&b.id===data.me?.id&&b.pin){dlg.close();await leave();notice('เปลี่ยนรหัสแล้ว กรุณาเข้าสู่ระบบใหม่');return;}
   if(formId==='addInvoice'){await refresh();if(dlg.open&&f.isConnected)showInvoices(b.shipment);}
   else {dlg.close();await refresh();}
   notice('บันทึกแล้ว');
  }
 }catch(err){
   if(saved){dlg.close();notice('บันทึกแล้ว แต่โหลดข้อมูลใหม่ไม่ได้ กรุณากดโหลดข้อมูลใหม่');return;}
   const target=out||(formId==='login'?$('#login-error'):null);
   if(target&&target.isConnected&&(!dlg.contains(f)||dlg.open))target.textContent=err.message;else notice(err.message);
 }finally{processing=false;if(submit){submit.disabled=false;submit.textContent=label;}}
});
window.addEventListener('appinstalled',()=>{installedHere=true;installOffer=null;document.getElementById('install-panel')?.remove();});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installOffer=e;});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(videoStream)stopCamera();if(gpsWatch!==null){stopGps();if(screen==='driver')render();}}else if(!document.hidden&&screen==='driver'&&!dlg.open&&!processing&&!selected)refresh().catch(()=>{});});
window.addEventListener('pagehide',()=>{stopGps();stopCamera();});
(async()=>{
 const h=new URLSearchParams(location.hash.slice(1));scanToken=h.get('track')||'';
 if(scanToken){screen='customer';render();try{trackResult=await api('track',{token:scanToken});submittedInvoice=trackResult.invoice;render();}catch(e){notice(e.message);}return;}
 if(token){try{await refresh(false);screen=data.me.role==='admin'?'admin':'driver';}catch{account('');}}
 render();
 refreshTimer=setInterval(()=>{if(token&&screen==='admin'&&page==='GPS Tracking'&&!document.hidden&&!dlg.open&&!processing)api('live').then(g=>{if(screen!=='admin')return;data.gps=g;if(page==='GPS Tracking'&&$('#results'))$('#results').innerHTML=results();}).catch(()=>{});},30000);
 if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();
