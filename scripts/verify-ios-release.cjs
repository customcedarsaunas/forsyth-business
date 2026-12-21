// Fail before an EAS build consumes quota or uploads to a different listing.
const assert = require('node:assert/strict');
const fs = require('node:fs');
function verifyReleaseConfig(expo, eas) {
  assert.equal(expo.ios?.bundleIdentifier, 'com.johnforsyth.forsythbusiness',
    'Wrong iOS bundle identifier: existing TestFlight listing must be preserved.');
  assert.equal(String(eas.submit?.production?.ios?.ascAppId), '6817920131',
    'Wrong App Store Connect listing.');
  assert.equal(expo.owner, 'jforsythents-team', 'Wrong Expo account.');
  assert.equal(expo.extra?.eas?.projectId, 'db4b5a21-0328-4b9f-ba57-834bd14ad5ae', 'Wrong EAS project.');
  assert.equal(eas.build?.production?.distribution, 'store', 'Use the existing store distribution.');
  assert.equal(eas.build?.production?.autoIncrement, true, 'Use an incremented build number.');
  assert.equal(eas.cli?.appVersionSource, 'remote', 'Use remote version tracking.');
}
if (require.main === module) {
  const app = JSON.parse(fs.readFileSync('app.json', 'utf8')).expo;
  const eas = JSON.parse(fs.readFileSync('eas.json', 'utf8'));
  verifyReleaseConfig(app, eas);
  console.log('PASS: pinned original iOS application, Apple listing and EAS project.');
}
module.exports = { verifyReleaseConfig };
