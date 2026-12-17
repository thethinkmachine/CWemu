// Reapply the native layer after Tauri generates its Gradle project.
import {cpSync,copyFileSync,readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
const app='src-tauri/gen/android/app';
const main=join(app,'src/main');
const activity=readdirSync(main,{recursive:true}).find(file=>file.endsWith('MainActivity.kt'));
if(!activity)throw Error('Run npm run android:init first.');
copyFileSync('android/MainActivity.kt',join(main,activity));
cpSync('src-tauri/gen/mobile-icons/android',join(main,'res'),{recursive:true});
const gradle=join(app,'build.gradle.kts');
const build=readFileSync(gradle,'utf8');
if(!build.includes('core-splashscreen')){
  writeFileSync(gradle,build.replace('dependencies {','dependencies {\n    implementation("androidx.core:core-splashscreen:1.0.1")'));
}
const manifest=join(main,'AndroidManifest.xml');
const xml=readFileSync(manifest,'utf8');
if(!xml.includes('@style/CWLaunch')){
  writeFileSync(manifest,xml.replace('<activity','<activity android:theme="@style/CWLaunch"'));
}
const values=join(main,'res/values');
mkdirSync(values,{recursive:true});
const theme=xml.match(/android:theme="@style\/(Theme\.[^"]+)"/)[1];
writeFileSync(join(values,'launch.xml'),`<resources>
  <style name="CWLaunch" parent="Theme.SplashScreen">
    <item name="windowSplashScreenBackground">#141b20</item>
    <item name="windowSplashScreenAnimatedIcon">@drawable/cw_launcher</item>
    <item name="postSplashScreenTheme">@style/${theme}</item>
  </style>
</resources>`);
mkdirSync(join(main,'res/drawable'),{recursive:true});
copyFileSync('app-icon.png',join(main,'res/drawable/cw_launcher.png'));
