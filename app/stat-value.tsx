import type {ReactNode} from 'react';

// One place decides how a card value looks. The numeral keeps the card's value size, the unit
// rides in its own smaller span, and a word value renders at value size instead of headline size,
// so a sentence in a card built for a number never wraps like a title.
const NUMERAL=/^([\s\u200e\u200f]*[\d.,\u0660-\u0669]+)([\s\S]*)$/;

export function StatValue({value}:{value:string|number|null|undefined}):ReactNode{
  const text=value===null||value===undefined?'':String(value);
  const match=text.match(NUMERAL);
  if(!match) return <span className="stat-word">{text}</span>;
  const numeral=match[1].trim();
  const unit=match[2].trim();
  return <span className="stat-value"><bdi className="stat-num">{numeral}</bdi>{unit?<span className="stat-unit">{unit}</span>:null}</span>;
}
