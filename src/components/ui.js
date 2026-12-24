import {formatDateInput} from "../lib/invoiceWorkflow";
import React,{createContext,useContext,useEffect,useRef,useState} from "react";
import {View,Text,TouchableOpacity,TextInput,StyleSheet,Keyboard,ScrollView,Platform,findNodeHandle} from "react-native";

export const C={ink:"#202833",accent:"#1B3454",muted:"#6D7888",line:"#E7EAF0",bg:"#F4F5F7",card:"#FFFFFF",soft:"#EDF1F6",green:"#29684C",amber:"#8C621B",red:"#A33D3D"};
export function H1({children}){return <Text style={s.h1}>{children}</Text>}
export function H2({children}){return <Text style={s.h2}>{children}</Text>}
export function Small({children,style}){return <Text style={[s.small,style]}>{children}</Text>}
export function Card({children,style}){return <View style={[s.card,style]}>{children}</View>}
export function Button({title,onPress,kind="dark",small=false,disabled=false}){
 return <TouchableOpacity accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={()=>{Keyboard.dismiss();onPress?.()}} style={[s.btn,kind==="soft"&&s.softBtn,kind==="danger"&&s.dangerBtn,small&&s.smallBtn,disabled&&{opacity:.4}]}><Text style={[s.btnText,kind==="soft"&&s.softText]}>{title}</Text></TouchableOpacity>;
}
const FocusedField=createContext(null);
export function KeyboardAwareScrollView({children,style,contentContainerStyle,...props}){
 const scroll=useRef(null),focused=useRef(null),timer=useRef(null);
 const [keyboardHeight,setKeyboardHeight]=useState(0);
 const reveal=()=>{
  clearTimeout(timer.current);
  timer.current=setTimeout(()=>{
   if(Platform.OS==="web"){focused.current?.scrollIntoView?.({block:"nearest"});return}
   if(!focused.current)return;
   const target=findNodeHandle(focused.current);
   if(target!=null)scroll.current?.scrollResponderScrollNativeHandleToKeyboard?.(target,140,true);
  },180);
 };
 useEffect(()=>{
  const onShow=event=>{setKeyboardHeight(Math.max(0,event?.endCoordinates?.height||0));reveal()};
  const onHide=()=>setKeyboardHeight(0);
  const shown=Keyboard.addListener("keyboardDidShow",onShow);
  const showing=Platform.OS==="ios"?Keyboard.addListener("keyboardWillShow",onShow):null;
  const hidden=Keyboard.addListener("keyboardDidHide",onHide);
  const hiding=Platform.OS==="ios"?Keyboard.addListener("keyboardWillHide",onHide):null;
  return ()=>{shown.remove();showing?.remove();hidden.remove();hiding?.remove();clearTimeout(timer.current)};
 },[]);
 // Make the page genuinely longer while typing. Native inset adjustments alone
 // do not always provide enough scroll range for the last input above the keyboard.
 const extraSpace=keyboardHeight>0?Math.max(180,keyboardHeight):0;
 return <FocusedField.Provider value={node=>{focused.current=node;reveal()}}><ScrollView ref={scroll} style={[{flex:1},style]} automaticallyAdjustKeyboardInsets={Platform.OS==="ios"} keyboardShouldPersistTaps="handled" {...props} contentContainerStyle={[contentContainerStyle,{paddingBottom:extraSpace}]}>{children}</ScrollView></FocusedField.Provider>;
}
export function Field({label,hideLabel=false,...p}){
 const focus=useContext(FocusedField),inputRef=useRef(null),customRef=useRef(null);
 const [unitPicker,setUnitPicker]=useState(false);
 const isUnit=label==="Unit";
 const isDate=label.includes("YYYY-MM-DD");
 const [calendar,setCalendar]=useState(false),[month,setMonth]=useState(()=>new Date());
 const year=month.getFullYear(),m=month.getMonth(),days=new Date(year,m+1,0).getDate(),offset=new Date(year,m,1).getDay();
 const dayValue=d=>[year,String(m+1).padStart(2,"0"),String(d).padStart(2,"0")].join("-");

 return <View style={{marginBottom:8}}>
  {!hideLabel&&<Text style={s.label}>{label}</Text>}
  {isUnit?<><TouchableOpacity accessibilityRole="button" accessibilityLabel="Unit" onPress={()=>{Keyboard.dismiss();setUnitPicker(!unitPicker)}} style={[s.input,s.unitButton]}><Text style={s.unitText}>{p.value||"Choose unit"}</Text><Text style={s.chevron}>⌄</Text></TouchableOpacity>
   {unitPicker&&<View style={{marginTop:8}}>{["ea","hours","days","km","sq ft","lin ft","job"].map(x=><TouchableOpacity accessibilityRole="button" key={x} onPress={()=>{p.onChangeText?.(x);setUnitPicker(false)}} style={s.pickerOption}><Text style={s.unitText}>{x}</Text>{p.value===x&&<Text style={s.check}>✓</Text>}</TouchableOpacity>)}<TextInput ref={customRef} onFocus={()=>focus?.(customRef.current)} accessibilityLabel="Custom unit" value={p.value} onChangeText={p.onChangeText} style={s.input} placeholder="Custom unit"/><Button title="Done" small kind="soft" onPress={()=>setUnitPicker(false)}/></View>}</>:
   <TextInput ref={inputRef} accessibilityLabel={label} placeholderTextColor="#727D83" returnKeyType={p.multiline?"default":"done"} blurOnSubmit={!p.multiline} onSubmitEditing={!p.multiline?Keyboard.dismiss:undefined} {...p} onFocus={event=>{focus?.(inputRef.current);p.onFocus?.(event)}} onChangeText={label.includes("YYYY-MM-DD")?v=>p.onChangeText?.(formatDateInput(v)):p.onChangeText} style={[s.input,p.multiline&&{minHeight:64,textAlignVertical:"top"}]}/>}
 {isDate&&<><Button title={calendar?"Close calendar":"▦ Choose date"} small kind="soft" onPress={()=>setCalendar(v=>!v)}/>{calendar&&<View style={{paddingVertical:8}}><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Button title="‹" small kind="soft" onPress={()=>setMonth(new Date(year,m-1,1))}/><Text style={s.label}>{month.toLocaleDateString("en-CA",{month:"long",year:"numeric"})}</Text><Button title="›" small kind="soft" onPress={()=>setMonth(new Date(year,m+1,1))}/></View><View style={{flexDirection:"row",flexWrap:"wrap"}}>{["S","M","T","W","T","F","S"].map((d,i)=><Text key={"h"+i} style={{width:"14.285%",textAlign:"center",padding:4,color:C.muted}}>{d}</Text>)}{Array.from({length:offset+days},(_,i)=>i<offset?<View key={i} style={{width:"14.285%"}}/>:<TouchableOpacity key={i} accessibilityRole="button" accessibilityLabel={dayValue(i-offset+1)} style={{width:"14.285%",minHeight:40,justifyContent:"center",alignItems:"center",backgroundColor:p.value===dayValue(i-offset+1)?C.soft:"transparent"}} onPress={()=>{p.onChangeText?.(dayValue(i-offset+1));setCalendar(false)}}><Text>{i-offset+1}</Text></TouchableOpacity>)}</View></View>}</>}
 </View>;
}
export function Chip({text,active,onPress}){return <TouchableOpacity accessibilityRole="button" accessibilityState={{selected:!!active}} onPress={()=>{Keyboard.dismiss();onPress?.()}} style={[s.chip,active&&s.chipOn]}><Text style={[s.chipText,active&&s.chipTextOn]}>{text}</Text></TouchableOpacity>}
export function Row({label,value,bold=false}){return <View style={s.row}><Text style={[bold?s.bold:s.small,{flex:1}]}>{label}</Text><Text style={[bold?s.bold:s.rowVal,{flexShrink:0,textAlign:"right"}]}>{value}</Text></View>}
export function Pill({text,tone="neutral"}){return <View style={[s.pill,tone==="good"&&{backgroundColor:"#E5F3EB"},tone==="warn"&&{backgroundColor:"#FFF1D9"}]}><Text style={s.pillText}>{text}</Text></View>}
export const s=StyleSheet.create({
 h1:{fontSize:24,fontWeight:"700",color:C.ink,letterSpacing:-.6},
 h2:{fontSize:19,fontWeight:"700",color:C.ink,marginTop:10,marginBottom:10},
 small:{fontSize:12,color:C.muted,lineHeight:17},
 card:{backgroundColor:C.card,borderWidth:1,borderColor:"#E5E8ED",borderRadius:16,padding:16,marginBottom:12},
 btn:{backgroundColor:C.accent,borderRadius:13,paddingHorizontal:16,paddingVertical:11,minHeight:48,alignItems:"center",justifyContent:"center"},
 softBtn:{backgroundColor:C.soft},dangerBtn:{backgroundColor:C.red},smallBtn:{paddingVertical:8,paddingHorizontal:11},
 btnText:{color:"#fff",fontWeight:"600",fontSize:14,textAlign:"center"},softText:{color:C.accent},
 label:{fontSize:14,fontWeight:"600",color:C.muted,marginBottom:7},
 input:{backgroundColor:"#fff",borderWidth:1,borderColor:"#D8DDE5",borderRadius:11,paddingHorizontal:13,paddingVertical:11,minHeight:48,fontSize:16,color:C.ink},
 unitButton:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},unitText:{fontSize:16,color:C.ink},chevron:{fontSize:18,color:C.muted,fontWeight:"700"},
 chip:{paddingHorizontal:10,paddingVertical:7,minHeight:44,borderRadius:7,backgroundColor:C.soft,marginRight:7,marginBottom:7,justifyContent:"center"},chipOn:{backgroundColor:C.accent},chipText:{fontWeight:"600",fontSize:13,color:C.ink},chipTextOn:{color:"#fff"},
 row:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:12,paddingVertical:6,borderBottomWidth:1,borderBottomColor:"#EEF0F2"},rowVal:{fontSize:14,color:C.ink,fontWeight:"600"},bold:{fontSize:14,color:C.ink,fontWeight:"700"},
 pill:{backgroundColor:C.soft,borderRadius:6,paddingHorizontal:8,paddingVertical:4},pillText:{fontSize:11,fontWeight:"600",color:C.ink},
 pickerOption:{minHeight:44,borderBottomWidth:1,borderBottomColor:C.line,flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:5},check:{fontSize:18,fontWeight:"800",color:C.green}
});

