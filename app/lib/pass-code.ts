/** Single source for the code on a membership pass: QR, barcode and the printed serial all use this exact string. */
export function passCode(member:{card?:string|null}):string{return (member.card??'').trim().toUpperCase();}
