import React from 'react';
import {View,Text} from 'react-native';
// Small native outline icons. No font or remote asset dependency.
export function NavIcon({name,color}){
 const box={width:22,height:22,alignItems:'center',justifyContent:'center'};
 const line={height:1.6,backgroundColor:color,borderRadius:1};
 const outline={borderWidth:1.7,borderColor:color,borderRadius:2};
 if(name==='Search')return <View accessible={false} style={box}><View style={{position:'absolute',top:2,left:2,width:14,height:14,borderWidth:1.8,borderColor:color,borderRadius:7}}/><View style={{position:'absolute',bottom:3,right:2,width:8,height:1.8,borderRadius:1,backgroundColor:color,transform:[{rotate:'45deg'}]}}/></View>;
 if(name==='Close')return <View accessible={false} style={box}>{['45deg','-45deg'].map(r=><View key={r} style={[line,{position:'absolute',width:19,transform:[{rotate:r}]}]}/>)}</View>;
 if(name==='Filter')return <View accessible={false} style={[box,{gap:4}]}>{[18,13,7].map(w=><View key={w} style={[line,{width:w}]}/>)}</View>;
 if(name==='Home')return <View accessible={false} style={box}><View style={{position:'absolute',top:1,width:14,height:14,borderTopWidth:1.7,borderLeftWidth:1.7,borderColor:color,transform:[{rotate:'45deg'}]}}/><View style={{position:'absolute',bottom:1,width:16,height:13,borderWidth:1.7,borderColor:color,borderTopWidth:0,borderBottomLeftRadius:2,borderBottomRightRadius:2}}/><View style={{position:'absolute',bottom:2,width:5,height:7,borderWidth:1.5,borderBottomWidth:0,borderColor:color}}/></View>;
 if(name==='More')return <View accessible={false} style={[box,{flexDirection:'row',gap:3}]}>{[0,1,2].map(i=><View key={i} style={{width:4,height:4,borderRadius:2,backgroundColor:color}}/>)}</View>;
 if(name==='Bookkeeping')return <View accessible={false} style={box}><View style={[outline,{width:18,height:19,flexDirection:'row'}]}><View style={{width:5,borderRightWidth:1.5,borderColor:color}}/><View style={{flex:1,justifyContent:'center',gap:3,paddingHorizontal:2}}><View style={line}/><View style={line}/><View style={line}/></View></View></View>;
 return <View accessible={false} style={box}><View style={[outline,{width:16,height:20,padding:3,gap:3,justifyContent:'center'}]}><View style={[line,{width:6}]}/><View style={line}/><View style={line}/></View>{name==='Estimates'&&<View style={{position:'absolute',bottom:2,right:1,width:4,height:14,borderRadius:1,backgroundColor:color,transform:[{rotate:'35deg'}]}}/>}</View>;
}
