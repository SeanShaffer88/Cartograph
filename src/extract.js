// Executed in a sandboxed store page. No app capabilities or credentials are exposed.
(() => {
  const text=s=>document.querySelector(s)?.textContent?.trim();
  if(/robot check|verify you are human|access denied|captcha/i.test(document.title+' '+document.body?.innerText?.slice(0,1500))) return {error:'The store requires a human check. Open this product in a shopping tab.'};
  const all=[];
  const walk=o=>{if(!o||typeof o!=='object')return;if(Array.isArray(o)){o.forEach(walk);return;}if([o['@type']].flat().some(t=>t==='Product'))all.push(o);if(o['@graph'])walk(o['@graph']);if(o.mainEntity)walk(o.mainEntity);};
  document.querySelectorAll('script[type="application/ld+json"]').forEach(s=>{try{walk(JSON.parse(s.textContent));}catch{}});
  if(all.length>1)return {name:document.title,url:location.href,price:null,currency:null,error:'Multiple products were found. Save the exact variant and price manually.'};
  const product=all[0];
  const offers=[product?.offers].flat().filter(Boolean);
  if(offers.length>1)return {name:product?.name||document.title,url:location.href,price:null,currency:null,error:'Multiple offers were found. Save the exact seller and price manually.'};
  const offer=offers.find(o=>o.price!==undefined&&o.priceCurrency==='USD');
  const meta=document.querySelector('meta[property="product:price:amount"]')?.content;
  const currency=offer?.priceCurrency||document.querySelector('meta[property="product:price:currency"]')?.content;
  const raw=offer?.price??meta;
  const price=typeof raw==='string'&&raw.trim()!==''?Number(raw.replace(/,/g,'')):typeof raw==='number'?raw:null;
  return {name:product?.name||text('#productTitle')||text('h1')||document.title,url:location.href,price:Number.isFinite(price)&&price>=0?price:null,currency:currency||null,seller:offer?.seller?.name||'',variant:product?.sku||'',description:String(product?.description||'').slice(0,1000),error:!Number.isFinite(price)||currency!=='USD'?'No unambiguous USD offer was found. Enter or verify the price manually.':null};
})()
