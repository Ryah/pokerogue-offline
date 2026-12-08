const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const JSZip = require('../pokerogue-src/node_modules/jszip');
const root = path.resolve(__dirname,'..');
const game = path.join(root,'pokerogue-src');
const zip = new JSZip();
function gitFiles(cwd) {
  return cp.execFileSync('git',['ls-files','-z'],{cwd,encoding:'utf8'}).split('\0').filter(Boolean);
}
function add(file, name) {
  if (fs.existsSync(file) && fs.statSync(file).isFile()) zip.file(name,fs.readFileSync(file));
}
for(const file of gitFiles(root)) add(path.join(root,file),file);
for(const base of ['docs','scripts','patches','new-files']) {
  for(const entry of fs.readdirSync(path.join(root,base),{recursive:true,withFileTypes:true})) {
    if(!entry.isFile()||entry.name.endsWith('.pyc')) continue;
    const full=path.join(entry.parentPath,entry.name);
    add(full,path.relative(root,full).replaceAll('\\','/'));
  }
}
for(const file of gitFiles(game)) add(path.join(game,file),`pokerogue-src/${file}`);
for(const base of ['src','test']) {
  for(const entry of fs.readdirSync(path.join(game,base),{recursive:true,withFileTypes:true})) {
    if(!entry.isFile()) continue;
    const full=path.join(entry.parentPath,entry.name);
    add(full,`pokerogue-src/${path.relative(game,full).replaceAll('\\','/')}`);
  }
}
const revisions = {game:cp.execFileSync('git',['rev-parse','HEAD'],{cwd:game,encoding:'utf8'}).trim(),
  assets:cp.execFileSync('git',['rev-parse','HEAD'],{cwd:path.join(game,'assets'),encoding:'utf8'}).trim(),
  locales:cp.execFileSync('git',['rev-parse','HEAD'],{cwd:path.join(game,'locales'),encoding:'utf8'}).trim(),
  applicationId:'xyz.scooom.pkrtouch', version:'1.12.2.2-touch.2'};
zip.file('SOURCE-REVISIONS.json',JSON.stringify(revisions,null,2));
const outputDir=path.join(root,'release','android-touch-test.2');
fs.mkdirSync(outputDir,{recursive:true});
zip.generateNodeStream({type:'nodebuffer',streamFiles:true,compression:'DEFLATE',compressionOptions:{level:6}})
  .pipe(fs.createWriteStream(path.join(outputDir,'PokeRogue-Touch-Source.zip')))
  .on('finish',()=>console.log('Source archive ready.'));
