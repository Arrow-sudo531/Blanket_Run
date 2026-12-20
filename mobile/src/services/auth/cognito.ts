import 'react-native-get-random-values'
import { Amplify } from 'aws-amplify'
import {
  confirmResetPassword,
  confirmSignIn,
  confirmSignUp,
  fetchAuthSession,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from 'aws-amplify/auth'
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito'
import { env } from '@/config/env'
import { secureStorage } from '@/services/secureStorage'
import type { AuthService } from './types'

Amplify.configure({
  Auth: { Cognito: { userPoolId: env.cognitoUserPoolId, userPoolClientId: env.cognitoClientId } },
})
cognitoUserPoolsTokenProvider.setKeyValueStorage(secureStorage)

export const authService: AuthService = {
  async signIn(email, password) {
    const { nextStep } = await signIn({ username: email, password })
    switch (nextStep.signInStep) {
      case 'DONE':
        return 'signedIn'
      case 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED':
        return 'newPasswordRequired'
      case 'CONFIRM_SIGN_UP':
        return 'confirmEmail'
      case 'RESET_PASSWORD':
        throw new Error('Your password has to be changed. Use "Forgot password".')
      default:
        throw new Error('This account needs a sign-in step that WarmMesh does not support yet. Contact a coordinator.')
    }
  },
  async completeNewPassword(password) {
    const { isSignedIn } = await confirmSignIn({ challengeResponse: password })
    if (!isSignedIn) throw new Error('The new password was not accepted. Sign in again.')
  },
  async signUp(name, email, password) {
    const { isSignUpComplete } = await signUp({ username: email, password, options: { userAttributes: { email, name } } })
    return isSignUpComplete ? 'done' : 'confirmEmail'
  },
  async confirmEmail(email, code) {
    await confirmSignUp({ username: email, confirmationCode: code })
  },
  async resendCode(email) {
    await resendSignUpCode({ username: email })
  },
  async requestPasswordReset(email) {
    await resetPassword({ username: email })
  },
  async resetPassword(email, code, password) {
    await confirmResetPassword({ username: email, confirmationCode: code, newPassword: password })
  },
  async signOut() {
    await signOut()
  },
  async getAccessToken(renew = false) {
    const session = await fetchAuthSession({ forceRefresh: renew })
    return session.tokens?.accessToken.toString() ?? null
  },
}
