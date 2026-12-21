import {Alert,Platform} from 'react-native';
export const AppAlert={alert(title,message,buttons){
 if(Platform.OS!=='web')return Alert.alert(title,message,buttons);
 const text=[title,message].filter(Boolean).join('\n\n');
 if(!buttons||buttons.length<2){window.alert(text);buttons?.[0]?.onPress?.();return}
 const accept=buttons.find(b=>b.style!=='cancel');if(window.confirm(text))accept?.onPress?.();
}};
