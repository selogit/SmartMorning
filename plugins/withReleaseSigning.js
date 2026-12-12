// Podpisuje build release własnym kluczem z credentials/ (folder poza gitem).
// Bez pliku credentials/keystore.properties build release zostaje na kluczu debug, więc CI i inne komputery dalej działają.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// smartmorning-release-signing';

const SIGNING_BLOCK = `
        ${MARKER}
        release {
            def propsFile = rootProject.file('../credentials/keystore.properties')
            if (propsFile.exists()) {
                def props = new Properties()
                propsFile.withInputStream { props.load(it) }
                storeFile rootProject.file('../credentials/' + props['storeFile'])
                storePassword props['storePassword']
                keyAlias props['keyAlias']
                keyPassword props['keyPassword']
            }
        }`;

function applySigning(gradle) {
  if (gradle.includes(MARKER)) return gradle;
  gradle = gradle.replace(
    /(signingConfigs\s*\{\s*\n\s*debug\s*\{[\s\S]*?\n\s*\})/,
    `$1${SIGNING_BLOCK}`
  );
  gradle = gradle.replace(
    /(release\s*\{[^{}]*?)signingConfig signingConfigs\.debug/,
    "$1signingConfig rootProject.file('../credentials/keystore.properties').exists() ? signingConfigs.release : signingConfigs.debug"
  );
  return gradle;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, cfg => {
    cfg.modResults.contents = applySigning(cfg.modResults.contents);
    return cfg;
  });
};
module.exports.applySigning = applySigning;
