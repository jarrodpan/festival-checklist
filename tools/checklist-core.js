// Pure checklist operations; works in Node or a JS connector runtime.
function operate(data, request) {
  const copy=JSON.parse(JSON.stringify(data));
  const norm=s=>String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const find=q=>{const n=norm(q);if(!n)throw Error('Empty query');const exact=copy.items.filter(i=>i.id===n||norm(i.name)===n);return exact.length?exact:copy.items.filter(i=>norm(i.name).includes(n)||i.id.includes(n))};
  const one=q=>{const m=find(q);if(m.length!==1)throw Error(JSON.stringify({query:q,matches:m.map(i=>({id:i.id,name:i.name}))}));return m[0]};
  const summary=()=>({total:copy.items.length,have:copy.items.filter(i=>i.have).length,packed:copy.items.filter(i=>i.packed).length});
  if(request.op==='summary')return {summary:summary()};
  if(request.op==='search'||request.op==='list'){
    const items=(request.query?find(request.query):copy.items).filter(i=>(!request.category||norm(i.category)===norm(request.category))&&(!request.subcategory||norm(i.subcategory||'General')===norm(request.subcategory))&&(!request.status||({missing:!i.have,ready:i.have&&!i.packed,unpacked:!i.packed,packed:i.packed,have:i.have})[request.status]));
    return {items,summary:summary()};
  }
  if(request.op!=='batch'||!Array.isArray(request.changes)||!request.changes.length)throw Error('Expected nonempty batch');
  const changes=[];
  for(const c of request.changes){
    if(c.op==='add'){
      if(typeof c.name!=='string'||!c.name.trim()||typeof c.category!=='string'||!c.category.trim())throw Error('Name and category required');
      const id=norm(c.id||c.name);if(!id||copy.items.some(i=>i.id===id))throw Error('Duplicate or invalid ID: '+id);
      for(const k of ['have','packed'])if(k in c&&typeof c[k]!=='boolean')throw Error('Expected boolean '+k);
      const item={id,name:c.name.trim(),category:c.category.trim(),subcategory:c.subcategory?.trim()||'General',have:c.have??false,packed:c.packed??false};copy.items.push(item);changes.push({op:'add',item});
    }else if(c.op==='set'){
      const item=one(c.item),before={...item};let count=0;
      for(const k of ['have','packed','name','category','subcategory'])if(k in c){if(['have','packed'].includes(k)?typeof c[k]!=='boolean':typeof c[k]!=='string'||!c[k].trim())throw Error('Invalid '+k);item[k]=c[k];count++}
      if(!count)throw Error('No fields to set');changes.push({op:'set',before,after:{...item}});
    }else if(c.op==='remove'){
      const item=one(c.item);copy.items=copy.items.filter(i=>i.id!==item.id);changes.push({op:'remove',item});
    }else throw Error('Unknown change: '+c.op);
  }
  // Keep categories contiguous for the website renderer.
  const cats=[...new Set(copy.items.map(i=>i.category))];copy.items.sort((a,b)=>cats.indexOf(a.category)-cats.indexOf(b.category));
  return {data:copy,changes,summary:summary()};
}
