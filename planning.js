// Shared planning calculation for browser and CLI.
function festivalPlan(doc,event,patch={}) {
 const p={...doc.planningDefaults,...event?.planning,...patch};
 const integer=(v,fallback,min,max)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Math.floor(Number(v)))):fallback;
 const nights=integer(p.nights,3,0,60),people=integer(p.people,1,1,50),days=nights+1;
 const facility=k=>p[k]==='provided'||p[k]==='unavailable'?p[k]:p.offGrid?'unavailable':'unknown';
 const water=facility('water'),toilets=facility('toilets'),showers=facility('showers'),power=facility('power'),food=facility('food');
 const rate=(k,f)=>typeof p[k]==='number'&&Number.isFinite(p[k])&&p[k]>=0?p[k]:f;
 const drinking=rate('drinkingLitresPerDay',3),utility=rate('utilityLitresPerDay',2),shower=rate('showerLitresPerDay',5),capacity=Math.max(1,rate('jerryCanLitres',20));
 const carryDays=water==='provided'?1:days;
 const waterLitres=Math.ceil(people*carryDays*(drinking+utility+(showers==='provided'?0:shower)));
 return {nights,people,days,water,toilets,showers,power,food,offGrid:!!p.offGrid,waterLitres,jerryCans:Math.ceil(waterLitres/capacity),capacity};
}
function applyFestivalPlan(items,doc,event,patch={}){
 if(!event)return items;
 const p=festivalPlan(doc,event,patch),daily=p.days*p.people,spares=p.people;
 const q={
 'festival-outfits':daily+' outfits (adjust for reuse)',
 'underwear':(daily+spares)+' pairs',
 'socks':(daily+spares)+' pairs',
 'fresh-water-jerry-cans':p.waterLitres+' L starting supply · '+p.jerryCans+' × '+p.capacity+' L cans',
 'food':p.food==='provided'?'Backup snacks / meals':(daily*3)+' meal servings',
 'reusable-water-bottles':p.people+' bottles minimum',
 'towels':p.people+' towels minimum',
 'toilet-paper':Math.max(1,Math.ceil(daily/3))+' rolls (estimate)',
 'power-bank':p.power==='provided'?'Day-use backup':'Capacity for '+p.days+' days',
 'electrolyte-powder':daily+' person-days of supply',
 'extra-water':'Reserve for delays, heat and extra washing',
 'spare-clothes':spares+' spare changes (in addition to outfits)',
 'extra-power':p.power==='provided'?'Optional backup':'Plan charging for '+p.days+' days'
 };
 return items.filter(i=>i.facilityRequirement!=='toilets'||p.toilets==='unavailable').map(i=>({...i,quantityHint:q[i.id]||i.quantityHint,facilityNote:((['portable-shower','drainage-tray','greywater-pump','privacy-shelter'].includes(i.id)&&p.showers==='provided')?'On-site showers available; personal setup optional':i.id==='extra-power'&&p.power==='provided'?'On-site power available; verify access':undefined)}));
}
