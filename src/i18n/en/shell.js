/** The frame around every page: navigation, footer, notices, the language control. */
export default {
  loading: 'Loading Paws&Found…',
  offline: "You're offline. Reconnect to submit or refresh live report data.",
  skipLink: 'Skip to main content',
  language: {
    // Both languages in the name, so a person who does not read the one
    // showing can still find the control.
    label: 'Language (Wika)',
  },
  workspace: {
    myAccount: 'My account',
    staff: 'Staff workspace',
    admin: 'Administration',
    backToPublic: 'Back to the public site',
    signOut: 'Sign out',
    item: { one: 'item', other: 'items' },
    section: '{label} section: ',
    signedInHere:
      'Signed in on this device. For security, any previous session for this account is no longer valid.',
  },
  navbar: {
    demoControls: 'Demo controls',
    reportPet: 'Report a pet',
    reportPanel: 'Let’s bring them home',
    lostHint: 'I’m looking for my missing companion.',
    foundHint: 'I’ve found someone else’s companion.',
    reportGuide: 'Not sure what to do? View reporting guidance',
    getStarted: 'Get started',
    more: 'More',
    brand: 'Paws&Found',
    account: 'Account',
    accountMenu: ', account menu',
    profileSecurity: 'Profile & account security',
    profile: 'Profile',
    signOut: 'Sign out',
    signIn: 'Sign in',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    demo: 'Demo:',
  },
  footer: {
    tagline:
      'A community platform that helps lost pets and the people looking for them find each other.',
    explore: 'Explore',
    browseLost: 'Browse lost pets',
    browseFound: 'Browse found pets',
    searchAll: 'Search all reports',
    homeAgain: 'Pets back home',
    report: 'Report',
    reportLost: 'Report a lost pet',
    reportFound: 'Report a found pet',
    about: 'About',
    aboutUs: 'About Paws&Found',
    howItWorks: 'How it works',
    help: 'Help',
    helpSafety: 'Help & safety',
    safeHandovers: 'Safe handovers',
    privacy: 'Privacy Notice',
    disclaimer: 'Disclaimer',
    ctaTitle: 'Together, we can bring them home.',
    ctaBody: 'Every report helps somebody find the pet they are looking for.',
    ctaButton: 'Report or search now',
    copyright:
      '© 2026 Paws&Found. Academic project for ITS120P — Application Development and Emerging Technologies. All pets, people and reports shown are fictional demonstration data.',
    notice:
      'An academic, non-commercial project. Paws&Found does not process payments or financial transactions and is not affiliated with any government agency or animal welfare organisation. <link>Read the disclaimer</link>.',
  },
  session: {
    logout: 'You have been signed out.',
    idle_timeout: 'Your session expired due to inactivity. Please sign in again.',
    idle_timeout_body:
      'Nothing was done on Paws&Found for a while, so the session was ended to protect the account.',
    absolute_timeout: 'Your session has ended. Please sign in again.',
    absolute_timeout_body: 'For security, a session lasts a fixed time however active it is.',
    new_privileged_login: 'Your session ended because this account was signed in on another device.',
    new_privileged_login_body:
      'A Pet Coordinator or Administrator account stays signed in on one device at a time. If that was not you, sign in again and tell the Paws&Found Administrator.',
    password_reset: 'Your session ended because the account password was changed.',
    password_reset_body:
      'Every device signed in to this account was signed out. Sign in with the new password.',
    role_promoted: "Your session ended because this account's access level changed. Please sign in again.",
    privilege_changed:
      "Your session ended because this account's administrator privileges changed. Please sign in again.",
    privilege_changed_body:
      'A Super Administrator changed what this account may do in Administration. Signing in again shows the pages it now has.',
    account_locked: 'Your account is locked.',
    account_locked_body:
      'It was locked after repeated failed sign-in attempts. An administrator must unlock it before you can sign in again.',
    account_suspended: 'Your account has been suspended.',
    account_suspended_body:
      'If you believe this was a mistake or need help restoring access, contact the Paws&Found Administrator.',
    unknown: 'You have been signed out.',
    unknown_body: 'This browser is no longer signed in to Paws&Found.',
    roleChangedTitle: 'Your access level changed',
    roleChangedBody:
      'An administrator changed this account from {from} to {to}. The pages available to you have changed to match.',
    dismiss: 'Dismiss this message',
  },
  privacyConsent: {
    title: 'Privacy Notice',
    description: 'Before you use Paws&Found, please read how it handles your information.',
    note: 'If you are signed in, your agreement is recorded with the date, time and network address. You can read the notice again at any time from the footer.',
    readFull: 'Read the full Privacy Notice',
    agree: 'I agree',
    saving: 'Saving…',
    failed: 'Your agreement could not be saved. Please try again.',
    reading: "You're reading the Privacy Notice. When you're ready, agree to continue using Paws&Found.",
  },
  access: {
    eyebrow: 'Administrator',
    title: 'No access',
    denied: "You don't have permission to access this page.",
    deniedBody:
      'Your administrator level does not include this part of Administration. If you need it, ask a Super Administrator.',
    back: 'Back to the Overview',
  },
}
