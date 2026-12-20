/**
 * `newPasswordRequired` happens on the first sign-in of an account an operator created, `confirmEmail`
 * when somebody signed up but has not entered the code from the email.
 */
export type SignInResult = 'signedIn' | 'newPasswordRequired' | 'confirmEmail'

export interface AuthService {
  signIn(email: string, password: string): Promise<SignInResult>
  completeNewPassword(password: string): Promise<void>
  /** Creates an account without any access. `confirmEmail` means that a code was sent. */
  signUp(name: string, email: string, password: string): Promise<'confirmEmail' | 'done'>
  confirmEmail(email: string, code: string): Promise<void>
  resendCode(email: string): Promise<void>
  /** Sends a code with which the password can be changed. */
  requestPasswordReset(email: string): Promise<void>
  resetPassword(email: string, code: string, password: string): Promise<void>
  signOut(): Promise<void>
  /**
   * The current access token, refreshed if necessary, or null when signed out.
   *
   * @param renew asks for a new one, which a role granted since the last one needs
   */
  getAccessToken(renew?: boolean): Promise<string | null>
}
