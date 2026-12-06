export type HelpCategory = 'overview' | 'safety' | 'operations' | 'limits';

export interface HelpSection {
  heading: string;
  bullets: string[];
  note?: string;
}

export interface HelpArticle {
  id: string;
  category: HelpCategory;
  title: string;
  summary: string;
  keywords: string[];
  sections: HelpSection[];
}

export const HELP_CATEGORIES: ReadonlyArray<{ id: HelpCategory; label: string }> = [
  { id: 'overview', label: 'Getting Started' },
  { id: 'safety', label: 'Event Safety' },
  { id: 'operations', label: 'Operations' },
  { id: 'limits', label: 'Limits & Security' },
];

export const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'getting-started',
    category: 'overview',
    title: 'Getting Started & Event Roles',
    summary: 'How Launcher, Pledge Kiosk, Big Screen Showcase, and Admin Console work together at live events.',
    keywords: ['launcher', 'kiosk', 'showcase', 'admin', 'qr', 'setup', 'roles'],
    sections: [
      {
        heading: 'Three-Screen Architecture',
        bullets: [
          'Launcher (/): Organizer workspace with quick event presets, live mini wall preview, collapsible advanced setup panels, and recent sessions.',
          'Pledge Kiosk (/s/[id]/pledge): Touch-friendly signing pad for tablet stands and attendee phones (BYOD QR).',
          'Big Screen Showcase (/s/[id]/showcase): Real-time display wall for LED screens and projectors with animated spotlight reveals.',
          'Admin Console (/s/[id]/admin): Private moderation, exports, and live settings pushed immediately to all connected screens.',
        ],
      },
      {
        heading: 'Role Access',
        bullets: [
          'Organizer password unlocks session creation and the Launcher.',
          'Per-session Admin Token unlocks moderation, settings, and exports for a single event.',
          'Super-admin password unlocks the Sessions management tab plus direct non-destructive Admin access.',
        ],
        note: 'Save the Session Access Card PNG right after creation. If a session admin link is lost, a super-admin can open Admin directly or reset the admin key.',
      },
    ],
  },
  {
    id: 'moderation',
    category: 'safety',
    title: 'Pre-Moderation & Approval Queue',
    summary: 'Screen incoming signatures on high-visibility keynotes or open BYOD QR walls before they reach the projector.',
    keywords: ['approval', 'queue', 'pending', 'reject', 'moderate', 'profanity', 'byod', 'stage'],
    sections: [
      {
        heading: 'Enabling & Operating Pre-Moderation',
        bullets: [
          'Enable Pre-Moderation (Approval Queue) when creating a session or under Admin → Wall Settings → Live Event Safety.',
          'New submissions enter Pending status (is_hidden = true) and never appear on the Showcase until approved.',
          'Use the Approval Queue deck at the top of Admin → Pledges for one-tap Approve & Show Live or Reject.',
          'Approving a pending pledge sends it live to Showcase immediately and plays its Spotlight animation.',
        ],
      },
      {
        heading: 'Limitations',
        bullets: [
          'Pending and rejected pledges stay excluded from public Showcase and Wall Poster exports, but still appear in Admin CSV/Excel/ZIP records marked Pending or Rejected.',
          'Toggling Live on Wall manually on an approved pledge hides or shows it without triggering another automatic spotlight replay.',
        ],
      },
    ],
  },
  {
    id: 'kiosk-safety',
    category: 'safety',
    title: 'Kiosk Lock Mode & Idle Attract Screen',
    summary: 'Keep unattended tablet stands focused on signing and draw booth traffic automatically.',
    keywords: ['lock', 'pin', 'unattended', 'tablet', 'attract', 'idle', 'timeout', 'guided access'],
    sections: [
      {
        heading: 'Kiosk Lock Mode',
        bullets: [
          'Configure Kiosk Lock Mode under Admin → Wall Settings → Live Event Safety.',
          'When enabled, QR share, Showcase link, Fullscreen, and theme toggle buttons are hidden behind a small staff Lock icon.',
          'Set a 4–8 digit Staff Unlock PIN, or leave the PIN blank to require a 2.5-second press-and-hold on the Lock icon.',
        ],
        note: 'In-app Kiosk Lock prevents accidental taps on WallWishes UI buttons, but does not lock OS navigation or browser tabs. Pair it with iPad Guided Access, Android Screen Pinning, or Chrome --kiosk mode on unattended stands.',
      },
      {
        heading: 'Idle Attract Screen',
        bullets: [
          'Enable Idle Attract Screen and set an Idle Timeout (15–300 seconds) with custom headline and subtext.',
          'After inactivity, any abandoned partial input/strokes are cleared and a full-screen "Tap anywhere to sign" overlay appears.',
          'Attract timers pause automatically while guests are viewing post-submit confirmation, scanning QR dialogs, or entering a staff PIN.',
        ],
      },
    ],
  },
  {
    id: 'offline-queue',
    category: 'operations',
    title: 'Offline Kiosk Queue & Auto-Sync',
    summary: 'Capture signatures cleanly through temporary venue Wi-Fi dropouts without losing pledges.',
    keywords: ['offline', 'wifi', 'network', 'indexeddb', 'queue', 'sync', 'retry'],
    sections: [
      {
        heading: 'How Offline Queuing Works',
        bullets: [
          'If a submission fails due to a network drop or 5xx server error, Kiosk stores the pledge locally in browser IndexedDB.',
          'Guests still receive a calm confirmation screen and the kiosk auto-resets for the next attendee.',
          'Queued pledges sync automatically in FIFO order when connectivity returns or every 15 seconds while pending items remain.',
        ],
      },
      {
        heading: 'Limitations',
        bullets: [
          'The offline queue is scoped to the specific browser/device (IndexedDB). Clearing site data or switching browsers discards unsynced local items.',
          'Individual signature SVG download is disabled on offline receipts until the pledge syncs to PostgreSQL.',
          'Client validation errors (400/409/413, e.g., archived session or missing required field) are surfaced immediately and never queued.',
        ],
      },
    ],
  },
  {
    id: 'engagement',
    category: 'operations',
    title: 'Attendee Engagement, Keepsakes & Goal Milestones',
    summary: 'Increase event participation with shareable social keepsake cards, goal progress bars, collage walls, and quote tickers.',
    keywords: ['keepsake', 'social', 'share', 'qr', 'goal', 'milestone', 'confetti', 'collage', 'ticker', 'hashtag'],
    sections: [
      {
        heading: 'Digital Keepsake Card & Phone QR Handoff',
        bullets: [
          'When enabled, guests see Share Keepsake on the post-submit screen to save or share a 1920×1080 (16:9) branded PNG card with their signature, event branding, and #hashtag.',
          'Send to Phone displays a QR code pointing to /s/[id]/keepsake/[pledgeId] and pauses kiosk auto-reset so guests can open and save their card on their phone.',
        ],
        note: 'Phone QR keepsakes are only served once a pledge is approved and visible. Offline submissions can still be saved/shared locally on the kiosk as PNGs immediately, while QR handoff waits until synced.',
      },
      {
        heading: 'Goal Progress, Milestones, Collage & Ticker',
        bullets: [
          'Goal Progress displays a live M3 progress bar on Showcase; Milestone Celebrations trigger at 25%, 50%, 75%, and 100% of your target (never bursting on initial page load).',
          'Organic Collage arranges pledges naturally across the canvas with deterministic placement while keeping animated spotlight landings active.',
          'Live Message Ticker rotates written pledge notes along the bottom of Showcase when guests submit messages.',
        ],
      },
    ],
  },
  {
    id: 'showcase',
    category: 'operations',
    title: 'Showcase Display & Background Editor',
    summary: 'Customize LED walls with floating ink, custom event backdrops, dynamic grids, and spotlights.',
    keywords: ['showcase', 'background', 'floating', 'header', 'names', 'spotlight', 'theme', 'grid'],
    sections: [
      {
        heading: 'Layout & Styling Options',
        bullets: [
          'Floating signatures render directly onto your canvas using theme-aware ink; turning it off uses crisp white paper cards.',
          'Wall Columns grow dynamically from 2 columns up to your configured maximum as pledges arrive, then paginate.',
          'Showcase Background Editor lets you position, scale, rotate, and blend PNG/JPEG/WebP artwork with live 16:9 preview.',
          'Kiosk and Showcase theme overrides are stored per session ID, while admin updates to Default Display Theme push live over SSE.',
        ],
      },
    ],
  },
  {
    id: 'exports-recovery',
    category: 'operations',
    title: 'Exports, Backups & Token Recovery',
    summary: 'Download spreadsheets, vector posters, and JSON backups, or recover admin access mid-event.',
    keywords: ['export', 'csv', 'excel', 'zip', 'poster', 'pdf', 'svg', 'png', 'backup', 'rotate', 'token'],
    sections: [
      {
        heading: 'Exports & Posters',
        bullets: [
          'Admin → Exports supports CSV (formula-injection protected while keeping international phone numbers intact), Excel, Excel with embedded PNGs, full ZIP archive, and Poster SVG/4K PNG/PDF.',
          'Poster exports match your session header, floating signature mode, name visibility toggle, custom background image, and dynamic column count.',
        ],
      },
      {
        heading: 'Super-Admin Recovery',
        bullets: [
          'Super-admins can open any session Admin Console directly from Dashboard → Sessions without resetting or invalidating the organizer key.',
          'Use Reset admin key in Dashboard → Sessions to generate a fresh Admin URL/QR when a key was lost or leaked (up to 10,000 pledges supported per JSON backup import).',
        ],
      },
    ],
  },
  {
    id: 'mobile-companion',
    category: 'operations',
    title: 'Mobile Companion App & Self-Hosted Pairing',
    summary: 'Operate the Organizer Launcher and Admin Console from iOS or Android against app.jczr.dev/wallwishes or your own self-hosted server.',
    keywords: [
      'mobile',
      'companion',
      'app',
      'ios',
      'android',
      'self-hosted',
      'app.jczr.dev',
      'qr',
      'deep link',
      'wallwishes://',
      'securestore',
      'offline',
      'sse',
      'access card',
    ],
    sections: [
      {
        heading: 'Hosted & Self-Hosted Server URLs',
        bullets: [
          'The WallWishes Mobile Companion connects to the hosted instance at https://app.jczr.dev/wallwishes by default.',
          'Use the custom self-hosted URL option below the login form to connect to your own deployment, supporting both root domains (e.g., https://pledge.yourdomain.com) and subpath mounts (e.g., https://events.yourdomain.com/wallwishes).',
          'Self-hosted servers must run WallWishes v0.5.0 or newer so the mobile API capabilities exposed by /api/health are available.',
        ],
        note: 'Always use https:// with an OS-trusted TLS certificate for remote or public events. Plain http:// should only be used on trusted private or local-area (LAN) networks.',
      },
      {
        heading: 'Two Sign-In & Pairing Paths',
        bullets: [
          'Dashboard Password sign-in: authenticate with your server password to receive a scoped Bearer token. Super-admins see all server walls and can archive/unarchive sessions, rotate organizer keys, and export or import JSON backups; organizers can launch new walls and manage locally created or saved walls.',
          'Passwordless Admin pairing: scan a Session’s Private Admin QR with the in-app scanner, open a wallwishes:// deep link, or manually enter a Session ID and Organizer Key to administer a single wall without a dashboard password.',
        ],
      },
      {
        heading: 'Multi-Instance Credential Hygiene',
        bullets: [
          'Bearer tokens and per-session Organizer Keys are isolated per server instance and stored in the device OS Keychain (iOS) or Keystore (Android) via SecureStore.',
          'Tapping Sign out clears the Bearer token, saved Organizer Keys, and cached session data for that active server instance without disturbing credentials saved for other server URLs.',
          'Use Forget on an individual wall card to remove only that wall’s stored Organizer Key and local entry.',
        ],
      },
      {
        heading: 'Live Moderation, Offline Cache & Native Workflows',
        bullets: [
          'While foregrounded, Admin screens maintain a real-time Admin SSE connection for instant moderation, settings sync, and spotlight triggers, and automatically resync whenever the app resumes.',
          'If connectivity drops, the app keeps a read-only offline cache on screen with a Reconnecting banner until the server and stream recover.',
          'Logo and showcase background images are automatically resized and compressed to under 1.8 MB before upload.',
          'Exports—including CSV, Excel, ZIP, Wall Posters, individual signatures, JSON backups, and the Session Access Card PNG—open through native OS Share and Save sheets, and super-admins can restore JSON backups up to 25 MB via the Document Picker.',
        ],
      },
    ],
  },
  {
    id: 'limits-security',
    category: 'limits',
    title: 'Security, PII Protection & Rate Limits',
    summary: 'Understand privacy boundaries, venue Wi-Fi rate limits, payload caps, and scaling notes.',
    keywords: ['security', 'pii', 'email', 'phone', 'rate limit', 'nat', 'wifi', 'size', 'postgres'],
    sections: [
      {
        heading: 'Privacy & Validation',
        bullets: [
          'Attendee email and phone fields are stripped from all public endpoints and public Server-Sent Events (SSE); only authenticated Admin/export routes receive them.',
          'Signature payloads are capped at 250 strokes, 100 KB per stroke, 750,000 total path characters, and 1 MB max HTTP JSON body (4 KB for dashboard login).',
          'Multi-replica deployments share live SSE updates over PostgreSQL LISTEN/NOTIFY using compact pointer messages.',
        ],
      },
      {
        heading: 'Venue Wi-Fi & Rate-Limit Configuration',
        bullets: [
          'Default limits allow 60 pledge submissions/minute per client IP (WALLWISHES_PLEDGE_RATE_LIMIT_MAX) and 10 failed dashboard login attempts/15 minutes (WALLWISHES_AUTH_RATE_LIMIT_MAX).',
        ],
        note: 'On busy events where many kiosks and guest phones share one venue NAT IP, increase WALLWISHES_PLEDGE_RATE_LIMIT_MAX (or set to 0 to disable) before doors open.',
      },
    ],
  },
];

export function filterHelpArticles(query: string, category?: string): HelpArticle[] {
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedCategory = category?.trim();

  return HELP_ARTICLES.filter((article) => {
    if (normalizedCategory && normalizedCategory !== 'all' && article.category !== normalizedCategory) {
      return false;
    }
    if (!normalizedQuery) return true;

    const haystack = [
      article.title,
      article.summary,
      ...article.keywords,
      ...article.sections.flatMap((section) => [
        section.heading,
        ...section.bullets,
        section.note ?? '',
      ]),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}
