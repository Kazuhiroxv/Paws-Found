/** Help — guided support (Help & About editorial pass, 2026-11-18). */
export default {
  title: 'How can we help?',
  lead: 'Practical guidance for reporting a pet, understanding a possible match, and arranging a safe handover.',
  searchLabel: 'Search help',
  placeholderLong: 'Search help, e.g. photo, match or handover',
  placeholderShort: 'Search help',
  resultsMatch: { one: '{count} answer matches “{query}”', other: '{count} answers match “{query}”' },
  resultsNone: 'No answers match “{query}”. Try another word, or browse the topics below.',
  clearSearch: 'Clear search',
  tasksLabel: 'Common tasks',
  tasks: {
    lost: 'Report a lost pet',
    found: 'Report a found pet',
    browse: 'Browse reports',
    mine: 'My reports',
  },
  topicsLabel: 'Help topics',
  rail: {
    reporting: 'Reporting',
    matches: 'Matches',
    verification: 'Verification',
    safety: 'Safety',
    privacy: 'Privacy',
    account: 'Account',
    questions: 'Questions',
  },
  reporting: {
    title: 'Reporting a pet',
    lead: 'A report works when a stranger can recognise the animal from it. These are the parts that matter most.',
    lostTitle: 'Lost',
    lostBody:
      'Give the details someone could check on the spot: colour and markings, size, collar, and anything unusual such as a scar, a bent ear or a short tail. Add the area where your pet was last seen, the date and an approximate time.',
    foundTitle: 'Found',
    foundBody:
      'You do not need a name — a found report never asks for one. The kind of animal, colour, size and where you found it are enough. Keep one identifying detail to yourself, so the real owner can name it later.',
    photoTitle: 'A photo that helps',
    photoAlt: 'A small brown Shih Tzu sitting on a tiled floor, the whole body in view',
    photoLabels: ['Whole animal', 'Good light', 'Clear markings', 'Another angle'],
    photoTips: [
      'Show as much of the animal as you can.',
      'Use daylight or a well-lit room where possible.',
      'Include the markings that make your pet different.',
      'Add another angle if one photo misses something.',
    ],
    locationTitle: 'An area, not an address',
    locationBody:
      'A report shows a city and an approximate area, never a home address. That is how people describe where a pet was seen, and it keeps your home off a public page.',
    reviewTitle: 'Reviewed before it goes public',
    reviewBody:
      'A Pet Coordinator checks every new report before anyone else can see it. If it is not approved you are told why, and you can edit it and submit it again.',
    revisionsTitle: 'Changing a published report',
    revisionsBody:
      'Changes to a published report go to a Pet Coordinator first. Until they are approved, everyone else still sees the version that was approved. While a possible match is open, the details are kept as they are so the match stays accurate.',
    draftsTitle: 'Not finished yet?',
    draftsBody: 'Use Save draft and finish it later from My reports. Photos are not kept with a draft — add them again before you submit.',
    lifecycleTitle: 'From draft to published',
  },
  matches: {
    title: 'Understanding a possible match',
    lead: 'When a lost and a found report look alike, Paws&Found can suggest that they may be the same pet. Three different things are behind that suggestion.',
    scoreTitle: 'Match score',
    scoreOf: 'Report details',
    scoreBody:
      'Compares what the two reports say: kind of animal, breed, colour, size, how close the places and dates are, and distinctive features. Each match shows which details lined up and which did not.',
    visualTitle: 'Visual similarity',
    visualOf: 'Pet photos',
    visualBody:
      'Compares the photographs on the two reports. It is shown when both have photos, and it may be AI-assisted. Similar photos are not proof that two reports show the same pet.',
    possibleTitle: 'Possible Match',
    possibleOf: 'Suggestion, not proof',
    possibleBody:
      'A suggestion that two reports may be related — never a conclusion. You can say it could be your pet, or that it is not.',
    lostLabel: 'Lost report',
    foundLabel: 'Found report',
    evidence: 'What links the two reports',
    flowSteps: ['Paws&Found suggests', 'The reporters respond', 'A Pet Coordinator verifies'],
    nextTitle: 'What happens next',
    nextBody:
      'If a reporter asks for a match to be checked, a Pet Coordinator reviews both reports, may ask both of you for more information, and confirms or rules out the match.',
  },
  verification: {
    title: 'Verification and a safe handover',
    lead: 'Before anyone meets, a Pet Coordinator helps confirm who the pet belongs to.',
    proofTitle: 'What counts as proof',
    proofBody:
      'Earlier photographs, veterinary records, or a description of a detail that was never published — which is why finders are asked to hold one back.',
    whoTitle: 'Who sees it',
    whoBody: 'Verification information is seen only by Pet Coordinators handling the case. It never appears on a public report page.',
  },
  safety: {
    title: 'Before you meet anyone',
    lead: 'Four things to settle before a handover, whether you are collecting a pet or returning one.',
    rules: {
      public: 'Meet in public, and bring someone',
      publicBody: 'A barangay hall, a vet clinic, a busy café. There is no reason a handover has to happen at anybody’s home.',
      daylight: 'Daylight only',
      daylightBody: 'Arrange it for a time when the place you have chosen is open and there are other people around.',
      holdBack: 'Hold one detail back',
      holdBackBody: 'If you found a pet, keep one identifying mark to yourself. The real owner will be able to name it.',
      onPlatform: 'Keep it on Paws&Found',
      onPlatformBody: 'Anyone pushing to move the conversation somewhere private before ownership is settled is a reason to slow down.',
    },
    ready: 'All four settled. You are ready to arrange the handover.',
    progress: { one: '{count} of {total} settled', other: '{count} of {total} settled' },
    custody:
      'Paws&Found does not take custody of any animal, and Pet Coordinators do not attend handovers. A coordinator helps confirm ownership before contact details are exchanged, but the meeting itself is between the two of you.',
  },
  privacy: {
    title: 'What a report shows about you',
    facts: [
      'Your phone number is never shown on a report, a card or the map. A Pet Coordinator can see it when checking a possible match.',
      'Your email address is shown only if you choose to share it, report by report, and only to signed-in members.',
      'A report’s location is an approximate area, drawn as a circle on the map rather than a pin on your door.',
      'There is no messaging between members; a Pet Coordinator helps when contact is needed.',
    ],
    flagTitle: 'Something wrong with a report?',
    flagBody:
      'Every report page has a “Report this listing” action. Choose a reason — false report, spam, scam, harassment, inappropriate content, duplicate or other — and an administrator reviews it.',
    privacyLink: 'Privacy Notice',
    disclaimerLink: 'Disclaimer',
  },
  account: {
    title: 'Your account and reports',
    lockedTitle: 'Locked or suspended account',
    lockedBody:
      'Locked means three wrong passwords in a row; suspended means an administrator stopped the account. Either way only the Paws&Found Administrator, {name}, can restore it, and a password reset does not. Contact them at {email} from the address you sign in with. You can still browse reports without signing in.',
    reportsTitle: 'Your reports',
    reportsBody: 'Everything you have filed — drafts, reports in review, published reports and their changes — is in My reports.',
    passwordTitle: 'Changing your password',
    passwordBody:
      'Signed in: open Profile, then Account & security, and choose Send reset link. Signed out: choose “Forgot your password?” on the sign-in page. Either way a link goes to your verified email; it works once and expires in an hour. Setting the new password signs you out on every device.',
  },
  faq: {
    title: 'Common questions',
    groups: {
      reporting: {
        title: 'Reporting',
        faqs: [
          {
            q: 'Do I need a photo?',
            a: 'No, but it is the single most useful thing you can add. A clear picture of the whole animal is what people recognise, and what a possible match is compared against.',
          },
          {
            q: 'Can I edit a report after filing it?',
            a: 'Yes, from My reports. Changes to a published report are reviewed by a Pet Coordinator before they replace what the public sees, and details are kept as they are while a possible match is open.',
          },
        ],
      },
      matches: {
        title: 'Matches and verification',
        faqs: [
          {
            q: 'Does a possible match mean you found my pet?',
            a: 'No. A possible match is a suggestion, never a conclusion. Every match shows which details lined up and which did not, so you can judge it yourself.',
          },
          {
            q: 'What should make me cautious?',
            a: 'Anyone who claims a pet without being able to describe it, who cannot answer a question about a detail that was never published, or who pushes to move the conversation off the platform.',
          },
        ],
      },
      general: {
        title: 'About Paws&Found',
        faqs: [
          {
            q: 'Is Paws&Found an official or a paid service?',
            a: 'No. It is an academic, non-commercial student project, not affiliated with any government agency, animal welfare organisation, veterinary clinic or pet business.',
          },
          {
            q: 'Can I trust everything in a report?',
            a: 'Reports are written by the people who file them. A Pet Coordinator reviews each one before it is published but cannot check every detail, so verify information yourself before you act on it.',
          },
          {
            q: 'Does Paws&Found handle money or rewards?',
            a: 'No. Paws&Found does not process payments and has no reward feature. A reward mentioned in a description is between the people involved. Never pay anybody to see or get back a pet, and flag a report that asks for money.',
          },
        ],
      },
    },
  },
  closing: {
    title: 'Still need help?',
    body: 'Start from what you came to do. Your reports and their status are always in My reports.',
    learnMore: 'Learn more about Paws&Found',
  },
  assistant: {
    title: 'Ask the Help assistant',
    lead: 'Answers come only from this Help page, with a link to the part they came from.',
    ask: 'Ask',
    askAgain: 'Ask again',
    asking: 'Looking…',
    noMatch: 'The Help page does not seem to cover that. Try other words, or browse the topics below.',
    error: 'The assistant could not answer just now. The search results above still work.',
    aiTitle: 'Suggested answer',
    aiNote: 'Written by AI from the Help passages below. Check the section before you act on it.',
    searchTitle: 'The closest parts of Help',
    open: 'Open this section',
  },
  topics: {
    title: 'Start here',
    open: 'Read this',
    reporting: 'What makes a report work: the details, a useful photo, the place and what happens after you submit.',
    matches: 'What a possible match is, what its score means, and what happens next.',
    verification: 'How ownership is checked before anyone meets.',
    safety: 'Four things to settle before a handover.',
    privacy: 'What a report shows about you.',
    account: 'Locked accounts and your reports.',
  },
  examples: [
    'Do I need a photo to report?',
    'What does a match score mean?',
    'How do I prove the pet is mine?',
    'Where should we meet for a handover?',
  ],
  score: {
    title: 'Try it: how a match score adds up',
    lead: 'Switch the details on and off to see when two reports become a possible match. These are the real weights Paws&Found uses.',
    signalsLabel: 'Details that agree',
    signals: { species: 'Same species', location: 'Same area', breed: 'Breed', color: 'Colour', size: 'Size', date: 'Close dates', characteristics: 'Markings' },
    reset: 'Reset the example',
    threshold: '{value} needed',
    suggested: 'Possible match',
    below: 'Not enough yet',
    gated: 'Not compared',
    body: 'At 65 or more the reports are suggested to both reporters as a possible match, with the details that agreed. It is still only a suggestion.',
    gatedBody: 'Species and area must agree before anything else is compared, so two reports that differ there are never suggested.',
    note: 'An example only. Nothing here is saved or searched.',
  },
  tryPrefix: 'Try: ',
  tryLabel: 'Try',
  quick: ['photo', 'match', 'handover', 'locked'],
  heroAlt: 'An orange and white cat resting on a ledge, looking to the side',
}
