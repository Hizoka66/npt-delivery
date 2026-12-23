var DeliveryXlsx=(()=>{
 'use strict';
 const en=new TextEncoder(), e=x=>String(x??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 function crc(a){let c=-1;for(const x of a){c^=x;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^-1)>>>0;}
 function zip(files){
  let offset=0, central=0;const bytes=[],idx=[];
  for(const [file,text] of Object.entries(files)){
   const name=en.encode(file),body=en.encode(text),sum=crc(body);
   const l=new Uint8Array(30),v=new DataView(l.buffer);
   v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint32(14,sum,true);v.setUint32(18,body.length,true);v.setUint32(22,body.length,true);v.setUint16(26,name.length,true);
   const r=new Uint8Array(46),d=new DataView(r.buffer);
   d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint32(16,sum,true);d.setUint32(20,body.length,true);d.setUint32(24,body.length,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);
   bytes.push(l,name,body);idx.push(r,name);offset+=l.length+name.length+body.length;central+=r.length+name.length;
  }
  const end=new Uint8Array(22),u=new DataView(end.buffer),count=idx.length/2;
  u.setUint32(0,0x06054b50,true);u.setUint16(8,count,true);u.setUint16(10,count,true);u.setUint32(12,central,true);u.setUint32(16,offset,true);
  const out=new Uint8Array(offset+central+22);let pos=0;for(const p of [...bytes,...idx,end]){out.set(p,pos);pos+=p.length;}return out;
 }
 function make(rows){
  const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships', pack='http://schemas.openxmlformats.org/package/2006/';
  return zip({
   '[Content_Types].xml':xml+'<Types xmlns="'+pack+'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
   '_rels/.rels':xml+'<Relationships xmlns="'+pack+'relationships"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
   'xl/workbook.xml':xml+'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="Delivery" sheetId="1" r:id="rId1"/></sheets></workbook>',
   'xl/_rels/workbook.xml.rels':xml+'<Relationships xmlns="'+pack+'relationships"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
   'xl/worksheets/sheet1.xml':xml+'<worksheet xmlns="'+main+'"><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map(c=>'<c t="inlineStr"><is><t xml:space="preserve">'+e(c)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>'
  });
 }
 function download(rows,name){const a=document.createElement('a');const u=URL.createObjectURL(new Blob([make(rows)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);}
 return {make,download};
})();
if(typeof module==='object'&&module.exports)module.exports=DeliveryXlsx;
