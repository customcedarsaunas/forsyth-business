# Correct TestFlight release target

The original installed app (1.0.1 build 3) belongs to the existing App Store Connect listing 6817920131. Apple rejected 1.0.1 build 7 with 90053/90055 because its bundle identifier did not match the immutable identifier of that listing. Use the configured original bundle identifier `com.johnforsyth.forsythbusiness` and the existing EAS project, not another app or listing.

`node scripts/verify-ios-release.cjs` must pass before each release. The native workflow on this branch is intentionally manual, verifies the target before starting a build, and does not run project initialization. Do not create a new Apple application, change the bundle identifier, revoke existing signing credentials or use paid build quota to retry the wrong target.

The last non-interactive attempt using the correct identity failed because Expo had not validated its distribution certificate. An authorized owner must review/validate the existing distribution certificate and App Store provisioning profile for the original bundle in EAS. This is a signing prerequisite, not a code issue. Do not expose credentials in the repository or chat. Reuse valid credentials on the existing Apple team; do not revoke other certificates. Once validated, dispatch the native workflow for this branch, verify Apple actually processes the upload successfully, and assign the build to the existing TestFlight testing group if needed. Do not claim an upload alone is an installable update.

Keep the original installed app and its local records intact. Verify a fresh backup and perform a normal in-place TestFlight update, not deletion/reinstallation. The older duplicate listing is not required by this workflow and should not be removed while its records or role remain uncertain.
