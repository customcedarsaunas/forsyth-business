import AsyncStorage from "@react-native-async-storage/async-storage";
import {validateAccountingArrays} from './migrate';
import {SEED} from "../data/seed";
const KEY="forsyth-business-v2";
export async function loadState(){
  const raw=await AsyncStorage.getItem(KEY);
  if(!raw) return JSON.parse(JSON.stringify(SEED));
  const d=JSON.parse(raw);
  if(!d||typeof d!=='object'||Array.isArray(d))throw Error('Invalid saved business data.');
  if(d.schemaVersion>SEED.schemaVersion)throw Error('Saved data requires a newer app version.');
  const merged={...JSON.parse(JSON.stringify(SEED)),...d,schemaVersion:SEED.schemaVersion};
  for(const key of ['brands','customers','jobs','documents','expenses','mileage','catalog','vendors'])if(!Array.isArray(merged[key]))throw Error('Invalid saved '+key+'.');
  if(!merged.brands.length||!merged.settings)throw Error('Missing business settings.');
  if(!merged.brands.some(b=>b.id===merged.activeBrandId))merged.activeBrandId=merged.brands[0].id;
  return validateAccountingArrays(merged);
}
let saveQueue=Promise.resolve();
export function saveState(state){const snapshot=JSON.stringify(state);const write=saveQueue.catch(()=>{}).then(()=>AsyncStorage.setItem(KEY,snapshot));saveQueue=write;return write;}
export async function resetState(){ await AsyncStorage.removeItem(KEY); }

export async function preserveRecoveryCopy(state){await AsyncStorage.setItem('forsyth-business-recovery',JSON.stringify(state));}
