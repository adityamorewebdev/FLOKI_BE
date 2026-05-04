/**
 * Mining configuration
 * Single source of truth for mining-related constants.
 * Fallback values are used if the GlobalSetting collection has not been seeded.
 */

const MINING_DURATION_SECONDS = 3600; // Default/fallback: 1 hour
const MINING_DURATION_MS = MINING_DURATION_SECONDS * 1000;
const ALLOWED_MINING_DURATIONS_SECONDS = Object.freeze([3600, 7200, 18000]);

const DEFAULT_SETTINGS = Object.freeze({
  baseDollarValue: 0.0002,
  coinPrice: 0.0003,
  dailyRewards: [0.0012, 0.001533, 0.0018667, 0.0020, 0.0025333, 0.0030667, 0.0032],
  faqItems: [
    {
      icon: 'pickaxe',
      question: 'How does FLOKI mining work in the app?',
      answer:
        'Mining starts only after the rewarded ad is completed. The server tracks session timing, multiplier history, and final reward calculation so balances cannot be manipulated from the device.',
    },
    {
      icon: 'clock-outline',
      question: 'When can I claim daily rewards?',
      answer:
        'Only the next unlocked day can be claimed, and each claim is limited to once per day. The reward amount is calculated from the global daily reward multiplier stored in backend settings.',
    },
    {
      icon: 'advertisements',
      question: 'Why do some rewards require ads?',
      answer:
        'Rewarded ads are required before starting mining, unlocking higher multipliers, and claiming daily rewards. Claims are rejected if the ad is not completed successfully.',
    },
    {
      icon: 'wallet-outline',
      question: 'How are balances and withdrawals calculated?',
      answer:
        'Wallet balances are aggregated from claimed mining rewards, daily rewards, referral rewards, and bonuses on the backend. Withdrawal requests move those claimed amounts into withdrawal history.',
    },
    {
      icon: 'shield-check-outline',
      question: 'Where do terms, FAQs, and consent text come from?',
      answer:
        'Important app content is delivered from the Global Setting collection so users always see the latest backend-managed FAQ and terms content without depending on hardcoded frontend data.',
    },
  ],
  termsTitle: 'Terms & Conditions',
  termsSubtitle:
    'Welcome to FLOKI Mining App. By using this app, you agree to the following Terms & Conditions.',
  termsItems: [
    {
      icon: 'file-certificate-outline',
      title: 'License',
      body:
        'We grant you a limited, non-exclusive, non-transferable license to use the FLOKI app for personal and non-commercial purposes only.',
    },
    {
      icon: 'account-check-outline',
      title: 'User Responsibilities',
      body:
        'You must be at least 18 years old. Keep your account and wallet details secure. Do not misuse the app or attempt to manipulate mining, rewards, or system behavior.',
    },
    {
      icon: 'block-helper',
      title: 'Prohibited Uses',
      body:
        'Engaging in illegal or unauthorized activities, violating copyrights or trademarks, uploading harmful code or spam, and attempting to hack, exploit vulnerabilities, or disrupt the system are strictly prohibited.',
    },
    {
      icon: 'alert-outline',
      title: 'Crypto Disclaimer',
      body:
        'FLOKI does not provide financial, legal, or investment advice. Crypto mining and rewards involve risks, values may fluctuate, and you may lose part or all of your earnings. You are fully responsible for your decisions.',
    },
    {
      icon: 'connection',
      title: 'Third-Party Services',
      body:
        'FLOKI may integrate third-party services such as analytics, ads, wallets, or APIs. We do not control or take responsibility for their content, reliability, or privacy practices.',
    },
    {
      icon: 'account-cancel-outline',
      title: 'Termination',
      body:
        'We may suspend or terminate your access at any time if you violate these Terms or engage in suspicious or harmful activity.',
    },
    {
      icon: 'scale-balance',
      title: 'Limitation of Liability',
      body:
        'We are not responsible for any loss, damage, interrupted service, or financial impact resulting from the use of the app. The app is provided as-is without warranties.',
    },
    {
      icon: 'refresh-circle',
      title: 'Changes to Terms',
      body:
        'We may update these Terms at any time. Continued use of the app means you accept the updated Terms.',
    },
    {
      icon: 'card-account-mail-outline',
      title: 'Contact',
      body:
        'For any queries regarding Terms & Conditions, contact Telegram: @floki_miners or Email: support@flokiapp.com.',
    },
  ],
  aboutTitle: 'About FLOKI',
  aboutSubtitle:
    'A simple and rewarding mining experience designed for ease of use.',
  aboutItems: [
    {
      icon: 'pickaxe',
      title: 'What is FLOKI Mining?',
      body:
        'FLOKI is a simple and rewarding mining experience designed for ease of use. Earn FLOKI tokens by tapping the mine button with no complex setup required.',
    },
    {
      icon: 'star-four-points-outline',
      title: 'Key Features',
      body:
        'Hourly mining rewards, daily check-in rewards and streak bonuses, minimal-friction login, and a clean smooth UI with low battery usage.',
    },
    {
      icon: 'cog-outline',
      title: 'How It Works',
      body:
        'Tap Mine to start earning FLOKI. Your mined FLOKI is securely tracked in your account. Invite friends and earn bonus rewards automatically.',
    },
    {
      icon: 'account-group-outline',
      title: 'Support & Community',
      body:
        'Join the FLOKI community on Telegram, Discord, X (Twitter), GitBook, and the Play Store to stay updated and get help.',
    },
    {
      icon: 'shield-account-outline',
      title: 'Privacy & Account Deletion',
      body:
        'Your privacy is important to us. You can request account deletion anytime via Telegram or Email.',
    },
    {
      icon: 'rocket-launch-outline',
      title: 'Latest Updates',
      body:
        'Improved mining accuracy, UI and performance improvements, faster reward syncing, bug fixes, and stability enhancements.',
    },
    {
      icon: 'lifebuoy',
      title: 'Need Help?',
      body:
        'Facing issues with mining, rewards, or anything else? Telegram: @floki_miners. Email: support@flokiapp.com.',
    },
  ],
  referralRewardPercent: 5,
  admobSettings: {
    bannerId: '',
    interstitialId: '',
    rewardedId: '',
  },
});

const DEFAULT_MULTIPLIER = 1;

const SESSION_STATUS = Object.freeze({
  ACTIVE: 'active',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});

const TRANSACTION_TYPES = Object.freeze({
  MINING: 'mining',
});

module.exports = {
  MINING_DURATION_SECONDS,
  MINING_DURATION_MS,
  ALLOWED_MINING_DURATIONS_SECONDS,
  DEFAULT_SETTINGS,
  DEFAULT_MULTIPLIER,
  SESSION_STATUS,
  TRANSACTION_TYPES,
};
