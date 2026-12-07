/** Pixels the member scroll area must reserve so a floating bottom bar cannot cover the last row.
 *  The bar is a real footer row in the current layout; this only matters for a shell that paints it
 *  over the page, where the reserve has to cover the bar, its bottom offset and the system inset. */
export function bottomBarReserve(viewportHeight:number,barTop:number,gap=16){
 if(!Number.isFinite(viewportHeight)||!Number.isFinite(barTop))return 0;
 return Math.max(0,Math.round(viewportHeight-barTop))+Math.max(0,Math.round(gap));
}
