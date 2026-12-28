// R8, Room veritabanı sınıflarının boş kurucusunu siliyor; WorkManager (AdMob kullanıyor)
// açılışta "Failed to create an instance of androidx.work.impl.WorkDatabase" ile çöküyordu.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const MARKER = '# mesai-pusulasi: room/workmanager keep rules';
const RULES = `
${MARKER}
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }
-keep class androidx.work.impl.** extends androidx.room.RoomDatabase { *; }
`;

module.exports = function withAndroidKeepRules(config) {
  return withDangerousMod(config, ['android', async (cfg) => {
    const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (!current.includes(MARKER)) fs.writeFileSync(file, current + RULES);
    return cfg;
  }]);
};
