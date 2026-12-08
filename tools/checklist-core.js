// Schema v2: master items, reusable profiles and event overrides.
function resolveFestival(data,id) {
  const event=id==='base'?null:data.festivals?.[id];
  if(id!=='base'&&!event)throw Error('Unknown festival: '+id);
  const map=new Map(data.items.map(i=>[i.id,{...i}]));
  for(const layer of [...(event?.profiles||[]).map(p=>{if(!data.profiles[p])throw Error('Unknown profile '+p);return data.profiles[p]}),...(event?[event]:[])]){
    for(const i of layer.add||[])map.set(i.id,{...i});
    for(const [k,v] of Object.entries(layer.overrides||{}))if(map.has(k))map.set(k,{...map.get(k),...v,id:k});
    for(const k of layer.exclude||[])map.delete(k);
  }
  return {title:event?.name||data.title,items:applyFestivalPlan([...map.values()].map(i=>({...i,have:data.owned?.[i.id]??i.have??false,packed:event?.packed?.[i.id]??false})),data,event)};
}
function operate(data,request){
  if(data.schemaVersion!==2)return operateItems(data,request);
  const id=request.festival||'base';
  if(request.op==='plan'||request.op==='configure'){
    if(id==='base'||!data.festivals?.[id])throw Error('Select a festival');
    if(request.op==='plan')return {planning:festivalPlan(data,data.festivals[id])};
    const copy=JSON.parse(JSON.stringify(data)),event=copy.festivals[id],patch=request.planning;
    if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('Expected planning settings');
    const bounds={nights:[0,60],people:[1,50],drinkingLitresPerDay:[0,Infinity],utilityLitresPerDay:[0,Infinity],showerLitresPerDay:[0,Infinity],jerryCanLitres:[1,Infinity]};
    for(const [k,v] of Object.entries(patch)){
      if(k in bounds){if(typeof v!=='number'||!Number.isFinite(v)||v<bounds[k][0]||v>bounds[k][1]||(['nights','people'].includes(k)&&!Number.isInteger(v)))throw Error('Invalid '+k)}
      else if(k==='offGrid'){if(typeof v!=='boolean')throw Error('Invalid '+k)}
      else if(['water','toilets','showers','power','food'].includes(k)){if(!['unknown','provided','unavailable'].includes(v))throw Error('Invalid '+k)}
      else throw Error('Unknown setting '+k);
    }
    event.planning={...event.planning,...patch};
    return {data:copy,planning:festivalPlan(copy,event)};
  }
  const view=resolveFestival(data,id);
  if(request.op!=='batch')return operateItems(view,request);
  const copy=JSON.parse(JSON.stringify(data));
  const changes=[];
  for(const ch of request.changes||[]){
    const before=resolveFestival(copy,id);
    const report=operateItems(before,{op:'batch',changes:[ch]});
    const delta=report.changes[0];
    if(ch.op==='add'){
      const item=delta.item;
      if(id==='base'){if(item.packed)throw Error('Packing requires a festival');copy.items.push(item)}
      else{const event=copy.festivals[id];if(copy.items.some(i=>i.id===item.id)||Object.values(copy.profiles).some(p=>(p.add||[]).some(i=>i.id===item.id))||Object.values(copy.festivals).some(e=>(e.add||[]).some(i=>i.id===item.id)))throw Error('ID already exists; override existing item');(event.add??=[]).push({...item,packed:false});if(item.packed)(event.packed??={})[item.id]=true}
    }else if(ch.op==='set'){
      const key=delta.after.id;
      if('have' in ch)(copy.owned??={})[key]=ch.have;
      if('packed' in ch){if(id==='base')throw Error('Packing requires a festival');(copy.festivals[id].packed??={})[key]=ch.packed}
      for(const field of ['name','category','subcategory'])if(field in ch){if(id==='base')copy.items.find(i=>i.id===key)[field]=ch[field];else{const event=copy.festivals[id];((event.overrides??={})[key]??={})[field]=ch[field]}}
    }else if(ch.op==='remove'){
      if(id==='base')throw Error('Master deletion requires explicit dependency review; use festival exclusion or edit master directly');
      const event=copy.festivals[id];if(!(event.exclude??=[]).includes(delta.item.id))event.exclude.push(delta.item.id);
    }
    changes.push(delta);
  }
  if(!changes.length)throw Error('Expected nonempty batch');
  return {data:copy,changes,summary:operateItems(resolveFestival(copy,id),{op:'summary'}).summary};
}
// Pure checklist operations; works in Node or a JS connector runtime.
function operateItems(data, request) {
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
