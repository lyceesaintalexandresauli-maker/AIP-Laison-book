import {createContext,useContext} from 'react';

export const ThemeCtx=createContext({theme:'light',setTheme(){}});
export const useTheme=()=>useContext(ThemeCtx);
export const initialTheme=()=>{
  try{
    const saved=localStorage.getItem('iapTheme');
    if(saved==='light'||saved==='dark')return saved;
  }catch(e){}
  return typeof window.matchMedia==='function'&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
};
