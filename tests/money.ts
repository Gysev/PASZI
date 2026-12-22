// Все суммы выражены в копейках. Округляем один раз на весь заказ.
export function totals(subtotal:number, promo:boolean) {
  const discount = promo && subtotal >= 200000 ? Math.floor((subtotal+5)/10) : 0;
  const delivery = subtotal-discount >= 300000 ? 0 : 30000;
  return {subtotal,discount,delivery,total:subtotal-discount+delivery};
}
export function parseMoney(text:string) {
  if (/бесплатно/i.test(text)) return 0;
  const match=text.replace(/\s/g,'').match(/(\d+)(?:[.,](\d{1,2}))?₽/);
  if(!match) throw Error('Не распознана цена '+text);
  return Number(match[1])*100+Number((match[2]||'').padEnd(2,'0'));
}
