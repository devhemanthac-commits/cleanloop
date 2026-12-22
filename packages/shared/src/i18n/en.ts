export const enCatalog = {
  brand: {
    name: 'CleanLoop',
    version: '2.0',
    tagline: 'Small actions. Cleaner communities.',
    mission: 'An NSS project that actually creates a real, measurable impact.',
  },
  nav: {
    home: 'Home',
    howItWorks: 'How It Works',
    impact: 'Our Impact',
    team: 'Our Team',
    map: 'Waste Heatmap',
    innovations: 'Innovations',
    support: 'Support',
    github: 'GitHub',
    getStarted: 'Get Started',
    signIn: 'Sign In',
    dashboard: 'Dashboard',
    reportWaste: 'Report Waste',
    myReports: 'My Reports',
    sponsor: 'Sponsor & Volunteer',
    account: 'My Account',
    more: 'More',
    signOut: 'Sign Out',
  },
  hero: {
    badge: 'Community + NSS Verified Cleanups',
    headline: 'Small actions. Cleaner communities.',
    subheadline:
      'CleanLoop connects neighbourhood citizens with college National Service Scheme (NSS) volunteers and faculty coordinators to report waste, organize verified cleanups, track public bins, and share sustainable innovations.',
    primaryCta: 'Get Started',
    secondaryCta: 'Explore How It Works',
    exploreMap: 'Explore Public Heatmap',
  },
  home: {
    problemTitle: 'Why CleanLoop exists',
    problemBody:
      'Local waste spots often sit unreported or uncoordinated, while student volunteers want meaningful field work whose outcomes are transparent and verified. CleanLoop turns a single citizen photo into a tracked cleanup loop with faculty verification.',
    loopTitle: 'How the cleanup loop works',
    impactTitle: 'Verified environmental progress',
    impactEmpty:
      'Verified community impact figures will appear here once approved reports and cleanups are recorded.',
    rolesTitle: 'Built for every contributor',
    supportTitle: 'Sponsor bins or volunteer locally',
    innovationsTitle: 'Approved student innovations',
    innovationsEmpty:
      'Faculty-approved and moderated student sustainability innovations will be showcased here as units publish them.',
    teamTitle: 'Meet the CleanLoop team',
    teamCta: 'Meet Our Team',
  },
  steps: {
    report: 'Report',
    verify: 'Verify',
    assign: 'Assign',
    clean: 'Clean',
    recheck: 'Recheck',
    close: 'Close the loop',
  },
  roles: {
    contributor: 'Local Contributor',
    student: 'NSS Student',
    faculty: 'NSS Faculty',
    admin: 'Administrator',
  },
  statuses: {
    queued: 'Queued for review',
    verified: 'Verified',
    rejected: 'Declined',
    duplicate: 'Duplicate',
    assigned: 'Assigned to team',
    in_progress: 'Cleanup in progress',
    evidence_submitted: 'Evidence submitted',
    completed: 'Verified complete',
    rechecked: 'Rechecked',
    closed: 'Closed',
    reopened: 'Reopened',
    pending: 'Pending approval',
    approved: 'Approved',
    revoked: 'Access revoked',
  },
  wasteTypes: {
    plastic: 'Plastic',
    organic: 'Organic / Wet waste',
    paper: 'Paper & Cardboard',
    metal: 'Metal',
    glass: 'Glass',
    e_waste: 'E-waste',
    mixed: 'Mixed waste',
    other: 'Other non-hazardous',
  },
  reportForm: {
    title: 'Report Waste Spot',
    subtitle:
      'Help NSS volunteers locate non-hazardous waste safely. Photos are stripped of EXIF location tags and stored privately.',
    stepPhoto: '1. Photo Evidence',
    stepDetails: '2. Waste Type & Details',
    stepLocation: '3. Location Pin',
    stepConsent: '4. Privacy Consent & Review',
    useGps: 'Use My GPS (One-time)',
    manualPinHint: 'Tap the map or drag the marker to place the pin manually.',
    gpsAccuracy: 'GPS accuracy',
    photoConsentLabel:
      'I confirm this photo avoids identifiable faces, private home interiors, and license plates, and I consent to private review upload.',
    aiOptInLabel:
      'Optional: Run advisory AI waste-category screening (never used as proof or automated rejection).',
    hazardWarning:
      'Safety reminder: Never handle medical syringes, chemical drums, broken glass hazards, or industrial waste. Flag hazards instead.',
    submit: 'Submit Waste Report',
    submitting: 'Uploading safely...',
    resumeDraftTitle: 'Unfinished draft found on this device',
    resumeDraft: 'Resume Draft',
    discardDraft: 'Discard Draft',
  },
  common: {
    loading: 'Loading...',
    retry: 'Retry',
    save: 'Save Changes',
    cancel: 'Cancel',
    back: 'Back',
    search: 'Search',
    filter: 'Filter',
    all: 'All',
    noResults: 'Nothing matches your filters yet.',
    offlineTitle: 'You appear to be offline',
    offlineBody:
      'CleanLoop needs a network connection to submit reports or load fresh verification records. Unsaved form drafts remain safely stored on your device until you reconnect.',
    errorGeneric: 'Something went wrong. Please try again.',
    themeLight: 'Light',
    themeDark: 'Dark',
    languageLabel: 'Language',
  },
} as const;

export type TranslationCatalog = typeof enCatalog;
export type DeepPartialTranslation = {
  [K in keyof TranslationCatalog]?: {
    [P in keyof TranslationCatalog[K]]?: string;
  };
};
