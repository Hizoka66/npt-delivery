var DeliveryDomain = (() => {
  'use strict';
  const labels={PENDING:'รอดำเนินการ',IN_TRANSIT:'กำลังส่ง',DONE:'ส่งงานแล้ว',FAILED:'ส่งไม่สำเร็จ'};
  const returns={FULL:'ได้รับเอกสารครบ',PARTIAL:'ได้รับเอกสารบางส่วน',HANDOFF:'ส่งต่อให้พนักงานขับรถอื่น'};
  return {labels,returns};
})();
if(typeof module==='object'&&module.exports)module.exports=DeliveryDomain;
