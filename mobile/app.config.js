const { existsSync } = require('node:fs')

/**
 * Everything fixed is in app.json. Only the Firebase file for push notifications depends on the machine:
 * it is not kept with the code, and a build without it works but receives no notifications.
 */
module.exports = ({ config }) => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? './google-services.json'
  if (existsSync(googleServicesFile)) config.android.googleServicesFile = googleServicesFile
  return config
}
