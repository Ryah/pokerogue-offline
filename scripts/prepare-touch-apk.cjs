// Apply the existing native wrapper to an already-created Capacitor Android project.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.resolve(__dirname, '..');
const game = path.join(root, 'pokerogue-src');
const appId = 'xyz.scooom.pkrtouch';
function write(file, text) { fs.writeFileSync(file, text, 'utf8'); }
const config = JSON.parse(fs.readFileSync(path.join(root,'configs/android/capacitor/capacitor.config-dev.json'),'utf8'));
config.appId = appId;
config.appName = 'PokeRogue Touch Test';
write(path.join(game,'capacitor.config.json'),JSON.stringify(config,null,2)+'\n');
const javaRoot = path.join(game,'android/app/src/main/java');
const destination = path.join(javaRoot,...appId.split('.'));
fs.mkdirSync(destination,{recursive:true});
// Keep an older generated Activity unused; .MainActivity resolves against the new namespace.
for (const name of ['MainActivity.java','OtaBridgePlugin.java']) {
  const source=fs.readFileSync(path.join(root,'configs/android/java',name),'utf8').replace('package xyz.scooom.pkr;',`package ${appId};`);
  write(path.join(destination,name),source);
}
const gradle=path.join(game,'android/app/build.gradle');
let text=fs.readFileSync(gradle,'utf8');
text=text.replace(/namespace\s*=\s*"[^"]+"/,`namespace = "${appId}"`)
  .replace(/applicationId "[^"]+"/,`applicationId "${appId}"`)
  .replace(/versionCode \d+/, 'versionCode 2')
  .replace(/versionName "[^"]+"/,'versionName "1.12.2.2-touch.2"');
write(gradle,text);
const strings=path.join(game,'android/app/src/main/res/values/strings.xml');
text=fs.readFileSync(strings,'utf8').replace(/(<string name="(?:package_name|custom_url_scheme)">)[^<]+/g,`$1${appId}`)
  .replace(/(<string name="(?:app_name|title_activity_main)">)[^<]+/g,'$1PokeRogue Touch Test');
write(strings,text);
for(const name of ['android-manifest-keyboard-fix.js','android-manifest-storage-permissions.js','android-manifest-install-permission.js'])
  cp.execFileSync(process.execPath,[path.join(root,'patches/android/node',name)],{cwd:game,stdio:'inherit'});
fs.copyFileSync(path.join(root,'configs/android/res/xml/file_paths.xml'),path.join(game,'android/app/src/main/res/xml/file_paths.xml'));
const manifest=path.join(game,'android/app/src/main/AndroidManifest.xml');
text=fs.readFileSync(manifest,'utf8').replace(/<intent-filter>[\s\S]*?<\/intent-filter>/g,filter=>filter.includes('android:scheme=')?'':filter);
let hasProvider=false;
text=text.replace(/<provider\b[\s\S]*?<\/provider>/g,provider=>{
  if(!provider.includes('androidx.core.content.FileProvider')) return provider;
  if(hasProvider) return '';
  hasProvider=true; return provider;
});
write(manifest,text);
const resources=path.join(game,'android/app/src/main/res');
for (const density of ['mdpi','hdpi','xhdpi','xxhdpi','xxxhdpi']) {
  for(const name of ['ic_launcher.png','ic_launcher_round.png']) fs.copyFileSync(path.join(root,'docs/appIcon-dev.png'),path.join(resources,`mipmap-${density}`,name));
  fs.copyFileSync(path.join(root,'docs/appIcon-adaptive.png'),path.join(resources,`mipmap-${density}/ic_launcher_foreground.png`));
}
for(const name of ['ic_launcher.xml','ic_launcher_round.xml']) fs.copyFileSync(path.join(root,'configs/android/res/mipmap-anydpi-v26',name),path.join(resources,'mipmap-anydpi-v26',name));
console.log(`Prepared isolated test app ${appId}`);
