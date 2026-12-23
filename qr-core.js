var DeliveryQR = (() => {
  'use strict';
  const id = /^[0-9]{1,30}$/;
  const alias = /^[A-Z0-9][A-Z0-9_ &-]{0,23}$/;
  function parse(raw) {
    if (typeof raw !== 'string' || raw.length > 8192) throw Error('QR ไม่ถูกต้องหรือยาวเกินกำหนด');
    const v = raw.trim().split('$');
    if (v.shift() !== '' || v.pop() !== '' || !id.test(v[0] || '') || v.length < 3 || v.length % 2 !== 1)
      throw Error('รูปแบบ QR ต้องมี Shipment และคู่รหัสลูกค้า / Invoice');
    if (v.length > 201) throw Error('QR มีเกิน 100 Invoice');
    const shipment = v[0], unique = new Map();
    for (let i = 1; i < v.length; i += 2) {
      const customer = v[i].trim().toUpperCase(), invoice = v[i + 1];
      if (!alias.test(customer) || !id.test(invoice)) throw Error('พบรหัสลูกค้าหรือ Invoice ไม่ถูกต้อง');
      if (unique.has(invoice) && unique.get(invoice).customer !== customer)
        throw Error('Invoice เดียวมีรหัสลูกค้าขัดกัน');
      if (!unique.has(invoice)) unique.set(invoice, {shipment,customer,invoice});
    }
    return [...unique.values()];
  }
  const key = item => item.shipment + ':' + item.invoice;
  function plan(raw, driverId, rows, now) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(driverId || '')) throw Error('ไม่พบพนักงานขับรถที่ยืนยันตัวตนแล้ว');
    const byKey = new Map(rows.map(row => [key(row), row]));
    const items = parse(raw), created = [], existing = [], blocked = [];
    for (const item of items) {
      const old = byKey.get(key(item));
      if (!old) { created.push({...item,driverId,status:'IN_TRANSIT',createdAt:now}); continue; }
      if (old.driverId !== driverId || old.customer !== item.customer) { blocked.push(item.invoice); continue; }
      existing.push(item.invoice);
    }
    return {read: items.length,created,existing,blocked};
  }
  return {parse,plan};
})();
if (typeof module === 'object' && module.exports) module.exports = DeliveryQR;
