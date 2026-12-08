# Schema v2 — read this first

The canonical checklist.json now contains master `items`, `profiles`, `festivals`, and shared `owned` (boolean map by stable ID). Each festival has `profiles` (ordered IDs), `add` (items), `overrides` (metadata by item ID), `exclude` (IDs), `packed` (boolean map), and notes. Resolve master, then each profile, then festival; each layer adds, overrides, then excludes. Shared owned overrides item.have; packed comes ONLY from the selected festival. Never write packed to master items. For generic additions edit master; for event-only additions or exclusions edit that festival. Never remove master items without reviewing dependencies. Use exact IDs and current blob SHA. CLI requests accept `festival` (default base), e.g. `{ "op":"summary", "festival":"tanglewood-2026" }`. The older examples below refer to schema v1; adapt status writes to the new maps. Do not emit the full data in connector calls.

# Checklist agent instructions

Canonical data: checklist.json. Do not manually scan or regenerate the item list. Use the GitHub connector in a single code-mode call to fetch, parse, resolve, and (for authorized edits) update the file. Emit only matches, changes and counts, never the full dataset unless requested.

The pure operation engine is tools/checklist-core.js. In a local checkout use the CLI below. In a restricted connector runtime that cannot execute downloaded code, implement the equivalent small operation using JSON.parse, array find/filter/map and the current blob SHA. Exact ID or normalized name first; otherwise unique substring. If ambiguous, report matches and make no changes. Validate all batch operations before committing. Preserve unknown fields, IDs, and unrelated statuses. Have and Packed are independent. Never infer ownership from a shopping discussion. Never overwrite unsaved browser edits; only committed data is visible to agents.

## Connector example (one call, no full file output)

```js
const repo = "jarrodpan/festival-checklist";
const {result:f} = await tools.mcp__GitHub__fetch_file({repository_full_name:repo,path:"checklist.json"});
const d = JSON.parse(f.content);
const requests = [{item:"gazebo",have:true}]; // replace with explicitly requested changes
const norm = s => s.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const changed = [];
for (const r of requests) {
  const q=norm(r.item);
  if (!q) throw Error("Empty query");
  const exact=d.items.filter(i=>i.id===q||norm(i.name)===q);
  const matches=exact.length?exact:d.items.filter(i=>i.id.includes(q)||norm(i.name).includes(q));
  if(matches.length!==1) throw Error(JSON.stringify({query:r.item,matches:matches.map(i=>i.name)}));
  const i=matches[0], before={...i};
  for(const k of ["have","packed"]) if(k in r){if(typeof r[k]!=="boolean")throw Error("Expected boolean");i[k]=r[k]}
  changed.push({before,after:{...i}});
}
const result=await tools.mcp__GitHub__update_file({repository_full_name:repo,path:"checklist.json",sha:f.sha,content:JSON.stringify(d,null,2)+"\n",message:"Update festival checklist"});
text({changed,commit:result.result.commit_sha,total:d.items.length,have:d.items.filter(i=>i.have).length,packed:d.items.filter(i=>i.packed).length});
```

For read-only requests filter or summarize in the same call and omit update_file. If the SHA is stale, fetch again, revalidate and retry once; do not blindly overwrite. For additions generate unique normalized IDs; for removals require unique matches. Keep categories contiguous.

## Local CLI
Run from the repository root:
- node tools/checklist.cjs '{"op":"summary"}'
- node tools/checklist.cjs '{"op":"search","query":"water"}'
- node tools/checklist.cjs '{"op":"list","status":"missing"}'
- node tools/checklist.cjs '{"op":"batch","changes":[{"op":"set","item":"gazebo","have":true}]}' --write

Without --write, mutations are dry runs. Commit and push local writes separately. No GitHub token needed for the local CLI itself.

## Subcategories
Items have a `subcategory` string within their `category`. Preserve both fields on status updates; choose an existing appropriate subcategory for additions or create a meaningful new one. The CLI supports `subcategory` on add/set and as a list filter. Items lacking a subcategory display under General.

## Duration and facilities
Each festival can set `planning` fields overriding `planningDefaults`: nights (0–60), people (1–50), offGrid (boolean), water/toilets/showers/power/food (`unknown`, `provided`, `unavailable`), drinkingLitresPerDay, utilityLitresPerDay, showerLitresPerDay, jerryCanLitres. CLI `plan` reads calculated values; `configure` accepts a `planning` patch and `festival` ID. The shared planning.js computes quantity hints and conditional toilet equipment after festival restrictions. Preserve all unrelated settings and statuses. Browser changes sync through existing GitHub save.
