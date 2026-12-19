import React from 'react';
// next/link without the router, for the optional browser harnesses (the image stub has the same job).
export default function Link({href,children,className,style,...rest}:any){return <a href={typeof href==='string'?href:'#'} className={className} style={style} {...rest}>{children}</a>;}
