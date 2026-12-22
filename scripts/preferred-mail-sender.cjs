// Expo MailComposer 57: use the document's business account as the preferred iOS From.
// Apple Mail can fall back to the default account if the preferred account is missing;
// the compose screen must still be reviewed by the user.
const fs=require('node:fs'),path=require('node:path');
const root=path.dirname(require.resolve('expo-mail-composer/package.json'));
function patch(file,needle,replacement){
 const p=path.join(root,'ios',file),s=fs.readFileSync(p,'utf8');
 if(s.includes(replacement))return;
 if(!s.includes(needle))throw Error('Expo MailComposer changed: review preferred sender patch for '+file);
 fs.writeFileSync(p,s.replace(needle,replacement));
}
patch('MailComposerOptions.swift','  @Field\n  var recipients: [String]?','  @Field\n  var preferredSendingEmailAddress: String?\n\n  @Field\n  var recipients: [String]?');
patch('MailComposingSession.swift','    composeController.setToRecipients(options.recipients)','    if let preferred = options.preferredSendingEmailAddress, !preferred.isEmpty {\n      composeController.setPreferredSendingEmailAddress(preferred)\n    }\n    composeController.setToRecipients(options.recipients)');
console.log('Preferred sender patch ready for iOS MailComposer.');
