// The app only schedules *local* notifications (weekly check-in, plan reminders), which need no
// entitlement. expo-notifications always adds the APNs `aps-environment` entitlement, and that
// "Push Notifications" capability can't be signed by a free Apple personal team. Remove it.
// If remote push is ever added (it needs a server), delete this plugin from app.json.
// Order matters: list it BEFORE "expo-notifications" in app.json. Mods on the same file run in
// reverse order, so being earlier makes this run after the notifications plugin adds the key.
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = function withoutPushEntitlement(config) {
  return withEntitlementsPlist(config, (config) => {
    delete config.modResults['aps-environment'];
    return config;
  });
};
