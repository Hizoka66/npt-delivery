var DeliveryDomain = (() => {
  'use strict';
  const labels={PENDING:'รอดำเนินการ',IN_TRANSIT:'กำลังส่ง',DONE:'ส่งงานแล้ว',FAILED:'ส่งไม่สำเร็จ'};
  const returns={FULL:'ได้รับเอกสารครบ',PARTIAL:'ได้รับเอกสารบางส่วน',HANDOFF:'ส่งต่อให้พนักงานขับรถอื่น'};
  const schema={
    Shipments:['id','customer','date','archivedAt'],
    Jobs:['id','shipment','customer','invoice','date','driverId','status','returnStatus','receiverId','note','createdAt','startedAt','endedAt','closedAt','archivedAt','trackingToken'],
    Customers:['id','name','code','documents','route','remark','active'],
    Users:['id','role','name','phone','supplier','plate','vehicleType','active','pinMac'],
    Events:['id','jobId','type','actorId','at','detail'],
    GPS:['id','lat','lng','accuracy','at']
  };
  const clean=(x,n=160)=> typeof x==='string'?x.trim().slice(0,n):'';
  const numeric=x=>{x=clean(x,30); if(!/^[0-9]{1,30}$/.test(x)) throw Error('เลข Shipment หรือ Invoice ต้องเป็นตัวเลข');return x;};
  const date=x=>{x=clean(x,10);if(!/^\d{4}-\d\d-\d\d$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x) throw Error('กรุณาระบุวันที่ให้ถูกต้อง');return x;};
  const isActive=x=>x&&x.active==='yes';
  const safeUser=u=>{const {pinMac,...safe}=u;return safe;};
  const fail=x=>{throw Error(x);};
  const empty=()=>Object.fromEntries(Object.keys(schema).map(x=>[x,[]]));
  function execute(db, actor, command, body, ctx){
    const now=ctx.now; const find=(kind,id)=>db[kind].find(r=>r.id===id);
    const changed={};
    const put=(kind, record)=>{const ix=db[kind].findIndex(r=>r.id===record.id);if(ix>=0)db[kind][ix]=record;else db[kind].push(record);(changed[kind]||=new Map()).set(record.id,record);return record;};
    const output=data=>({data,changed});
    const role=actor?.role;
    const admin=()=>{if(role!=='admin')fail('ไม่มีสิทธิ์ผู้ดูแลระบบ');};
    const driver=()=>{if(role!=='driver')fail('ไม่มีสิทธิ์พนักงานขับรถ');};
    const customer=id=>db.Customers.find(c=>c.id===id&&isActive(c));
    const job=(id)=>{const j=find('Jobs',clean(id));if(!j||j.archivedAt)fail('ไม่พบงาน');return j;};
    const log=(j,type,detail='')=>put('Events',{id:ctx.id(),jobId:j.id,type,actorId:actor.id,at:now,detail});
    const checkTruck=(id)=>{const u=find('Users',id);if(!isActive(u)||u.role!=='driver')fail('ไม่พบพนักงานขับรถที่เลือก');return u;};
    const liveJobs=()=>db.Jobs.filter(j=>!j.archivedAt);
    const watchInfo=j=>({invoice:j.invoice,customer:find('Customers',j.customer)?.name||j.customer,date:j.date,status:j.status,createdAt:j.createdAt,startedAt:j.startedAt,endedAt:j.endedAt});
    switch (command){
      case 'track': {
        const token=clean(body.token,96), inv=clean(body.invoice,30);
        const j=token?liveJobs().find(x=>x.trackingToken===token&&(inv===''||x.invoice===inv)):
         ctx.demo&&inv?liveJobs().find(x=>x.invoice===inv):null;
        if(!j)fail('ไม่พบรายการ กรุณาเปิดจากลิงก์ติดตามที่ได้รับ');return output(watchInfo(j));
      }
      case 'read': {
        if(role==='admin') return output({me:safeUser(actor),users:db.Users.map(safeUser),customers:db.Customers,shipments:db.Shipments.filter(s=>!s.archivedAt),jobs:liveJobs(),gps:db.GPS});
        driver(); const jobs=liveJobs().filter(j=>j.driverId===actor.id||j.receiverId===actor.id).map(({trackingToken,...j})=>j);
        const ids=new Set(jobs.map(j=>j.customer));
        const drivers=db.Users.filter(u=>isActive(u)&&u.role==='driver').map(({id,name,plate})=>({id,name,plate}));
        return output({me:safeUser(actor),users:drivers,customers:db.Customers.filter(c=>ids.has(c.id)).map(({id,name,code,documents,route})=>({id,name,code,documents,route})),jobs,gps:db.GPS.filter(r=>r.id===actor.id)});
      }
      case 'scan': {
        driver(); const pairs=DeliveryQR.parse(body.raw);
        const sv=find('Shipments',pairs[0].shipment);
        if(sv?.archivedAt)fail('Shipment นี้ถูกเก็บถาวรแล้ว');
        const day=sv?.date||ctx.today;const results={read:pairs.length,created:0,assigned:0,existing:0,blocked:0};
        for(const p of pairs){
          const item=db.Jobs.find(j=>j.invoice===p.invoice&&j.shipment===p.shipment);
          if(item){
            if(item.archivedAt || item.customer!==p.customer || item.closedAt || (item.driverId&&item.driverId!==actor.id)){results.blocked++;continue;}
            if(!item.driverId&&item.status==='PENDING'){
              const j=put('Jobs',{...item,driverId:actor.id,status:'IN_TRANSIT',startedAt:now});
              log(j,'SCAN_ASSIGN');results.assigned++;continue;
            }
            if(item.driverId===actor.id){results.existing++;continue;}
            results.blocked++;continue;
          }
          if(!sv&&!find('Shipments',p.shipment))put('Shipments',{id:p.shipment,customer:'',date:day,archivedAt:''});
          const j=put('Jobs',{...p,id:ctx.id(),date:day,driverId:actor.id,status:'IN_TRANSIT',createdAt:now,startedAt:now,trackingToken:ctx.id()});
          log(j,'SCAN_CREATE');results.created++;
        }
        return output(results);
      }
      case 'finish': {
        driver();const j=job(body.id);
        if(j.driverId!==actor.id||j.closedAt||j.status!=='IN_TRANSIT')fail('งานนี้ปิดแล้วหรือเปลี่ยนผลไม่ได้');
        const status=body.outcome==='DONE'?'DONE':body.outcome==='FAILED'?'FAILED':fail('กรุณาเลือกผลจัดส่ง');
        const ret=status==='DONE'?clean(body.returnStatus,10):'';
        if(status==='DONE'&&!Object.prototype.hasOwnProperty.call(returns,ret))fail('กรุณาเลือกสถานะเอกสาร');
        const note=clean(body.note,1000), rid=ret==='HANDOFF'?clean(body.receiverId):'';
        if((status==='FAILED'||ret==='PARTIAL')&&!note)fail(status==='FAILED'?'กรุณาระบุเหตุผลที่ส่งไม่สำเร็จ':'กรุณาระบุหมายเหตุ');
        if(ret==='HANDOFF'){checkTruck(rid);if(rid===actor.id)fail('กรุณาเลือกพนักงานขับรถคนอื่น');}
        const out=put('Jobs',{...j,status,returnStatus:ret,receiverId:rid,note,endedAt:now,closedAt:now});
        log(out,status,ret||'');const {trackingToken,...safe}=out;return output(safe);
      }
      case 'gps': {
        driver(); if(!liveJobs().some(j=>j.driverId===actor.id&&j.status==='IN_TRANSIT'))fail('ต้องมีงานกำลังส่งจึงจะบันทึก GPS ได้');
        const {lat,lng,accuracy}=body; if(typeof lat!=='number'||typeof lng!=='number'||typeof accuracy!=='number'||!Number.isFinite(lat+lng+accuracy)||Math.abs(lat)>90||Math.abs(lng)>180||accuracy<0)fail('พิกัดไม่ถูกต้อง');
        return output(put('GPS',{id:actor.id,lat:String(lat),lng:String(lng),accuracy:String(accuracy),at:now}));
      }
      case 'saveCustomer': {
        admin();const id=clean(body.id,24).toUpperCase(); if(!/^[A-Z0-9][A-Z0-9_-]{0,23}$/.test(id)||!clean(body.name)||!clean(body.code))fail('กรุณาระบุรหัสย่อ ชื่อ และรหัสลูกค้า');
        if(db.Customers.some(c=>isActive(c)&&c.id!==id&&c.code===clean(body.code)))fail('รหัสลูกค้าซ้ำ');
        return output(put('Customers',{id,name:clean(body.name),code:clean(body.code),documents:clean(body.documents,400),route:clean(body.route),remark:clean(body.remark,500),active:'yes'}));
      }
      case 'saveUser': {
        admin();const old=clean(body.id)?find('Users',clean(body.id)):null;const r=old?.role||body.role;
        if(!['driver','admin'].includes(r)||!clean(body.name)||!/^\d{8,15}$/.test(clean(body.phone)))fail('ตรวจสอบชื่อ เบอร์โทร และบทบาท');
        if(db.Users.some(u=>u.role===r&&u.phone===clean(body.phone)&&u.id!==old?.id&&isActive(u)))fail('เบอร์โทรนี้ถูกใช้แล้ว');
        const id=old?.id||ctx.id(), pass=typeof body.pin==='string'?body.pin:'';
        if(!old&&!pass)fail('กรุณาระบุรหัสผ่าน');
        if(pass&&!(r==='driver'?/^\d{4}$/.test(pass):(ctx.demo?pass.length>=4:pass.length>=12&&pass.length<=128)))fail(r==='driver'?'PIN ต้องมี 4 หลัก':'รหัสผู้ดูแลต้องยาวอย่างน้อย 12 ตัวอักษร');
        const record={...old,id,role:r,name:clean(body.name),phone:clean(body.phone),supplier:clean(body.supplier),plate:clean(body.plate),vehicleType:clean(body.vehicleType),active:'yes',pinMac:pass?ctx.mac(id,pass):old.pinMac};
        return output(safeUser(put('Users',record)));
      }
      case 'saveShipment': {
        admin();const id=numeric(body.id), old=find('Shipments',id), cust=clean(body.customer);
        if(cust&&!customer(cust))fail('ไม่พบลูกค้า');if(old?.archivedAt)fail('เลข Shipment นี้ถูกเก็บถาวรแล้ว');
        return output(put('Shipments',{id,customer:cust,date:date(body.date),archivedAt:''}));
      }
      case 'addInvoice': {
        admin();const s=find('Shipments',numeric(body.shipment)); if(!s||s.archivedAt)fail('ไม่พบ Shipment');
        const inv=numeric(body.invoice), cust=clean(body.customer)||s.customer; if(!customer(cust))fail('กรุณาเลือกลูกค้า');
        if(db.Jobs.some(j=>j.shipment===s.id&&j.invoice===inv))fail('Invoice นี้อยู่ใน Shipment แล้ว');
        const j=put('Jobs',{id:ctx.id(),shipment:s.id,invoice:inv,customer:cust,date:date(body.date||s.date),status:'PENDING',createdAt:now,trackingToken:ctx.id()});
        log(j,'ADMIN_CREATE');return output(j);
      }
      case 'closeJob': {
        admin();const j=job(body.id);if(j.closedAt)return output(j);
        const out=put('Jobs',{...j,status:'DONE',endedAt:now,closedAt:now});
        log(out,'ADMIN_CLOSE');return output(out);
      }
      case 'archive': {
        admin();const k=clean(body.kind), id=clean(body.id);if(!['Users','Customers','Shipments','Jobs'].includes(k))fail('ประเภทข้อมูลไม่ถูกต้อง');const item=find(k,id);
        if(!item)fail('ไม่พบรายการ');
        if(k==='Users'){
          if(actor.id===id)fail('ปิดบัญชีตัวเองไม่ได้');
          if(liveJobs().some(j=>j.driverId===id&&j.status==='IN_TRANSIT'))fail('ยังมีงานกำลังส่ง');
          put(k,{...item,active:'no'});
        }else if(k==='Customers'){put(k,{...item,active:'no'});}
        else if(k==='Shipments'){
          if(liveJobs().some(j=>j.shipment===id))fail('Shipment ยังมี Invoice กรุณาจัดการ Invoice ก่อน');
          put(k,{...item,archivedAt:now});
        }else if(k==='Jobs'){
          put(k,{...item,archivedAt:now});log(item,'ADMIN_ARCHIVE');
        }else fail('ประเภทข้อมูลไม่ถูกต้อง');
        return output({archived:true});
      }
    }
    fail('ไม่พบคำสั่ง');
  }
  return {schema,empty,labels,returns,execute};
})();
if(typeof module==='object'&&module.exports)module.exports=DeliveryDomain;
