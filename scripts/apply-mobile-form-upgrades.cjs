// The mobile editor is now implemented directly in App.js and ui.js.
// Kept as a compatibility check for older build workflows; never rewrite source at build time.
const fs=require('fs');
const source=fs.readFileSync('App.js','utf8');
for(const marker of ['function DraftPreview','keyboardDismissMode','Line total','function DocForm']){if(!source.includes(marker))throw new Error('Missing mobile editor: '+marker);}
console.log('Mobile form features are implemented in source.');
