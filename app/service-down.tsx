import Link from 'next/link';

/**
 * The one outage screen a server component shows when the auth server cannot be reached.
 *
 * It says what is true (the service is not answering, nothing was changed), offers one action,
 * and never sends a signed-in person to /sign-in: being signed out is a different fact.
 */
export default function ServiceDown({en=false}:{en?:boolean}){
  const title=en?'Service unavailable':'الخدمة مش متاحة';
  const body=en
    ?'We cannot reach the server right now. Nothing was changed. Try again in a moment.'
    :'تعذّر الوصول إلى السيرفر الآن. لم يتغيّر شيء. حاول مرة أخرى بعد لحظة.';
  const action=en?'Try again':'حاول تاني';
  return <main dir={en?'ltr':'rtl'} style={{minHeight:'100dvh',display:'grid',placeItems:'center',padding:24,background:'var(--bg, #0b0f14)',color:'var(--fg, #e8eef5)',fontFamily:'system-ui, sans-serif'}}>
    <div style={{maxWidth:460,textAlign:'center',display:'grid',gap:12}}>
      <h1 style={{fontSize:22,margin:0}}>{title}</h1>
      <p style={{margin:0,lineHeight:1.6,opacity:.85}}>{body}</p>
      <Link href={en?'/?lang=en':'/'} style={{justifySelf:'center',padding:'10px 18px',borderRadius:10,border:'1px solid currentColor',textDecoration:'none',color:'inherit'}}>{action}</Link>
    </div>
  </main>;
}
