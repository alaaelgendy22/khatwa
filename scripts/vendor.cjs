const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const sdk=path.join(root,'node_modules','@supabase','supabase-js');
const version=JSON.parse(fs.readFileSync(path.join(sdk,'package.json'))).version;
if(version!=='2.121.0')throw Error('Unexpected SDK version');
fs.mkdirSync(path.join(root,'vendor'),{recursive:true});
fs.copyFileSync(path.join(sdk,'dist','umd','supabase.js'),path.join(root,'vendor','supabase-2.121.0.js'));
fs.copyFileSync(path.join(sdk,'LICENSE'),path.join(root,'vendor','SUPABASE-LICENSE.txt'));

const licensePaths=['@supabase/auth-js/LICENSE','@supabase/functions-js/LICENSE','@supabase/postgrest-js/LICENSE','@supabase/realtime-js/LICENSE','@supabase/storage-js/LICENSE','@supabase/phoenix/LICENSE.md','iceberg-js/LICENSE','tslib/LICENSE.txt'];
const notices=licensePaths.map(file=>file+'\n'+fs.readFileSync(path.join(root,'node_modules',file),'utf8')).join('\n\n-----\n\n');
fs.writeFileSync(path.join(root,'vendor','DEPENDENCY-LICENSES.txt'),notices);
