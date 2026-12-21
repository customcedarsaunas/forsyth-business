// Owner-scoped private profile defaults: never hardcode customer information in the app.
// Existing local settings and consciously edited profiles take precedence.
const names={jfe:'J. Forsyth Enterprises',sauna:'Custom Cedar Saunas'};
const columns={phone:'phone',address:'address',gstNumber:'tax_number',email:'email'};
const clean=value=>typeof value==='string'?value.trim():'';
export function mergeBusinessProfileDefaults(state,rows,userId){
 if(!state||!userId||!Array.isArray(rows))return state;
 const owners=[state.assistantSyncUserId,state.cloudBackupUserId,state.expenseInboxUserId,state.profileDefaultsUserId].filter(Boolean);
 if(owners.some(owner=>owner!==userId))return state;
 let changed=false;
 const brands=state.brands.map(brand=>{
  if(brand.profileDefaultsImported||!names[brand.id])return brand;
  const matches=rows.filter(row=>row.user_id===userId&&row.name===names[brand.id]);
  if(matches.length!==1)return brand;
  const row=matches[0],next={...brand};
  for(const [field,column] of Object.entries(columns)){
   if(!(brand.profileEditedFields||[]).includes(field)&&!clean(next[field])&&clean(row[column]))next[field]=clean(row[column]);
  }
  // Mark only after a valid, unique owner's record is found. Never re-fill a later edit.
  next.profileDefaultsImported=true;changed=true;return next;
 });
 return changed?{...state,brands,profileDefaultsUserId:userId,assistantSyncUserId:state.assistantSyncUserId||userId}:state;
}
