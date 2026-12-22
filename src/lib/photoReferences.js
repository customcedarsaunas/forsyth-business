// iOS may move the app's sandbox on update. Store managed photos by name,
// never by the absolute, installation-specific Documents directory.
export function managedPhotoName(uri){
 const value=String(uri||'');
 if(!value.startsWith('file://')&&!value.startsWith('forsyth-photo://'))return null;
 const name=value.split('/').pop();
 return /^forsyth-photo-[0-9]+-[a-z0-9]+\.[a-z0-9]{1,10}$/i.test(name||'')?name:null;
}
export const managedPhotoReference=name=>'forsyth-photo://'+name;
