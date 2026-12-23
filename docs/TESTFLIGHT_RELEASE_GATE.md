# TestFlight release gate — December 2026

## Confirm app identity before building
- app.json currently uses iOS bundle ID `com.jforsyth.ent.forsyth-business`.
- README currently says `com.johnforsyth.forsythbusiness`. **These disagree.** Check the installed TestFlight app and Apple listing; do not change identifiers or submit until reconciled.
- EAS project ID: `db4b5a21-0328-4b9f-ba57-834bd14ad5ae`; App Store Connect app ID: `6817920131`.
- Verify EAS owner/team, signing credentials and current remote build number.

## Required release checks
- Identify deployed invoice-link screen and its source: the screenshot's tracking actions are absent from current main `App.js`.
- Implement and verify owner-preview exclusion, separate bot link fetches from customer opens, and simplify bottom actions.
- Implement customer-facing branded link preview and editable send note.
- Validate invoice number, totals, GST, payment recording, partial installments, link revocation and recipient display.
- Verify editing does not lose data; keyboard avoids inputs; contact import includes selected phone/email.
- Run `npm ci`, `npm test`, `npm run test:ui`, and iOS export; record results.
- Verify migration and restoration of existing installed records; backup before upgrade.
- Test on real iPhone: preview, SMS/email share, open tracking, link unfurl, PDF and history.
- Check app permissions, privacy disclosure and customer data separation.

## Release only after gates pass
```sh
npx eas build --platform ios --profile production
npx eas submit --platform ios --profile production
```
These commands require the authorized Expo/Apple signing environment. Do not claim submission without build and App Store Connect confirmation.
