import {Platform} from 'react-native';
import {File,Paths} from 'expo-file-system';
export async function keepPhoto(uri){
 if(Platform.OS==='web'){
  const img=await new Promise((resolve,reject)=>{const el=new Image();el.onload=()=>resolve(el);el.onerror=()=>reject(Error('Unable to read photo.'));el.src=uri});
  const scale=Math.min(1,1280/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.78);
 }
 if(uri.startsWith('data:'))return uri;
 const source=new File(uri),extension=uri.split('.').pop().split('?')[0]||'jpg';
 const destination=new File(Paths.document,`forsyth-photo-${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`);
 await source.copy(destination);return destination.uri;
}
export async function photoData(uri){
 if(!uri||uri.startsWith('data:'))return uri;
 if(Platform.OS==='web'){const res=await fetch(uri);if(!res.ok)throw Error('Unable to read photo.');const blob=await res.blob();return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)});}
 const file=new File(uri);return `data:${file.type||'image/jpeg'};base64,${await file.base64()}`;
}
export async function portableBackup(state){
 const brands=await Promise.all(state.brands.map(async b=>({...b,logoUri:await photoData(b.logoUri)})));
 const portableItems=items=>Promise.all((items||[]).map(async i=>({...i,receiptUri:await photoData(i.receiptUri)})));
 const documents=await Promise.all(state.documents.map(async d=>({...d,photos:await Promise.all((d.photos||[]).map(photoData)),items:await portableItems(d.items),...(d.editorDraft?{editorDraft:{...d.editorDraft,photos:await Promise.all((d.editorDraft.photos||[]).map(photoData)),items:await portableItems(d.editorDraft.items)}}:{})})));
 const expenses=await Promise.all(state.expenses.map(async e=>({...e,receiptUri:await photoData(e.receiptUri)})));
 return {...state,brands,documents,expenses,cloudBackupUserId:null};
}
