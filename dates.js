(function(root){
  'use strict';
  // Reused from v34 talk-store-v33.js addMonthsClamped; validate inputs at the new boundary.
  function addMonths(date,months){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isInteger(months)||months<0||months>120)throw Error('날짜와 기간을 확인해주세요.');
    const [y,m,d]=date.split('-').map(Number),check=new Date(Date.UTC(y,m-1,d));
    if(check.getUTCFullYear()!==y||check.getUTCMonth()!==m-1||check.getUTCDate()!==d)throw Error('올바른 날짜를 입력해주세요.');
    const total=y*12+m-1+months,ny=Math.floor(total/12),nm=total%12;
    const last=new Date(Date.UTC(ny,nm+1,0)).getUTCDate();
    return `${ny}-${String(nm+1).padStart(2,'0')}-${String(Math.min(d,last)).padStart(2,'0')}`;
  }
  const api={addMonths};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.DumpDates=api;
})(typeof window!=='undefined'?window:globalThis);
