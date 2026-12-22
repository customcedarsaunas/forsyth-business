import {Platform} from 'react-native';
import {File,Paths} from 'expo-file-system';
import {managedPhotoName,managedPhotoReference} from './photoReferences';
export function resolvePhotoUri(uri){
 if(!uri||Platform.OS==='web'||uri.startsWith('data:'))return uri;
 const name=managedPhotoName(uri);
 if(name){
  const current=new File(Paths.document,name);
  if(current.exists||uri.startsWith('forsyth-photo://'))return current.uri;
  // Older absolute references may still be valid on the current installation.
 }
 return uri;
}
export function isPhotoAvailable(uri){
 if(!uri)return false;
 if(Platform.OS==='web'||uri.startsWith('data:')||/^https?:/.test(uri))return true;
 try{return new File(resolvePhotoUri(uri)).exists}catch{return false;}
}
export async function keepPhoto(uri){
 if(Platform.OS==='web'){
  const img=await new Promise((resolve,reject)=>{const el=new Image();el.onload=()=>resolve(el);el.onerror=()=>reject(Error('Unable to read photo.'));el.src=uri});
  const scale=Math.min(1,1280/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.78);
 }
 if(uri.startsWith('data:'))return uri;
 const source=new File(resolvePhotoUri(uri)),extension=(uri.match(/\.([a-z0-9]{1,10})(?:\?|$)/i)||[])[1]||'jpg';
 const name=`forsyth-photo-${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
 const destination=new File(Paths.document,name);
 await source.copy(destination);
 if(!destination.exists)throw Error('Could not save the attachment. Please select it again.');
 return managedPhotoReference(name);
}
export async function photoData(uri){
 if(!uri||uri.startsWith('data:'))return uri;
 if(Platform.OS==='web'){const res=await fetch(uri);if(!res.ok)throw Error('Unable to read photo.');const blob=await res.blob();return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)});}
 const file=new File(resolvePhotoUri(uri));
 if(!file.exists)throw Error('The attached photo is no longer available on this device. Replace or remove it in the original record.');
 try{return `data:${file.type||'image/jpeg'};base64,${await file.base64()}`}catch{throw Error('The attached photo could not be read. Replace it in the original record.');}
}
export async function portableBackup(state){
 const brands=await Promise.all(state.brands.map(async b=>({...b,logoUri:await photoData(b.logoUri)})));
 const portableItems=items=>Promise.all((items||[]).map(async i=>({...i,receiptUri:await photoData(i.receiptUri)})));
 const documents=await Promise.all(state.documents.map(async d=>({...d,photos:await Promise.all((d.photos||[]).map(photoData)),items:await portableItems(d.items),...(d.editorDraft?{editorDraft:{...d.editorDraft,photos:await Promise.all((d.editorDraft.photos||[]).map(photoData)),items:await portableItems(d.editorDraft.items)}}:{})})));
 const expenses=await Promise.all(state.expenses.map(async e=>({...e,receiptUri:await photoData(e.receiptUri)})));
 return {...state,brands,documents,expenses,cloudBackupUserId:null};
}
