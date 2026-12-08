(()=>{
  'use strict';
  async function image(file,options={}){
    if(!file||!file.type.startsWith('image/'))throw Error('사진 파일을 골라주세요.');
    if(file.size>20*1024*1024)throw Error('20MB 이하의 사진을 골라주세요.');
    const url=URL.createObjectURL(file),img=new Image();
    try{
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('이 사진을 열지 못했어요. JPG나 PNG로 다시 골라주세요.'));img.src=url;});
      const ratio=Math.min(1,(options.maxSize||1800)/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
      const context=canvas.getContext('2d');if(!context)throw Error('사진을 준비하지 못했어요.');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(img,0,0,canvas.width,canvas.height);
      const limit=options.maxLength||2200000;let result;for(const quality of [.85,.72,.6,.48,.36]){result=canvas.toDataURL('image/jpeg',quality);if(result.length<=Math.min(limit,1500000))break;}if(result.length>limit)throw Error('이 사진은 용량이 커요. 작은 사진으로 다시 골라주세요.');return result;
    }finally{URL.revokeObjectURL(url)}
  }
  window.DumpMedia={image};
})();
