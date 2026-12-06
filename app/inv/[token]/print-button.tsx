'use client';
export default function PrintButton({label}:{label:string}){
 return <button type="button" className="no-print" onClick={()=>window.print()} style={{marginTop:24,padding:'12px 20px',minHeight:44,borderRadius:10,border:0,background:'#7C3AED',color:'#fff',fontSize:'1rem',cursor:'pointer'}}>{label}</button>;
}
