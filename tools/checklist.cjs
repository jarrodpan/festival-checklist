const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const file=path.join(root,'checklist.json');
try {
  const args=process.argv.slice(2);
  if(!args[0]||args.slice(1).some(a=>a!=='--write'))throw Error('Usage: node tools/checklist.cjs <JSON request> [--write]');
  const request=JSON.parse(args[0]);
  const operate=vm.runInNewContext(fs.readFileSync(path.join(root,'planning.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'checklist-core.js'),'utf8')+'\noperate');
  const result=operate(JSON.parse(fs.readFileSync(file,'utf8')),request);
  const {data,...report}=result;
  if(data&&args.includes('--write')){
    const tmp=file+'.tmp-'+process.pid;
    fs.writeFileSync(tmp,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
    fs.renameSync(tmp,file);
  }
  console.log(JSON.stringify({...report,...(data?{written:args.includes('--write')}: {})},null,2));
} catch(e){console.error(e.message);process.exitCode=1;}
