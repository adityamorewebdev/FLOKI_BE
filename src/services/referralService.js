const User = require('../models/User');
const ReferralEarning = require('../models/ReferralEarning');
const GlobalSetting = require('../models/GlobalSetting');

const buildReferralCodeCandidate = (name, email) => {
  const source = `${name || ''}${email || ''}`.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const prefix = (source || 'FLOKI').slice(0, 4).padEnd(4, 'X');
  return `${prefix}${Math.random().toString(36).slice(2, 8).toUpperCase()}`.slice(0, 10);
};

const generateUniqueReferralCode = async (name, email) => {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = buildReferralCodeCandidate(name, email);
    const existing = await User.exists({ referralCode: code });
    if (!existing) return code;
  }
  throw new Error('Could not generate a referral code. Please try again.');
};

const awardMiningReferralBonus = async ({ referredUser, miningReward }) => {
  const inviterCode = referredUser?.referredBy;
  const amount = Number(miningReward);

  if (!inviterCode || !Number.isFinite(amount) || amount <= 0) return null;

  const referrer = await User.findOne({ referralCode: inviterCode }).lean();
  if (!referrer || String(referrer._id) === String(referredUser._id)) return null;

  const settings = await GlobalSetting.findOne().lean();
  const bonusPercent = settings?.referralRewardPercent ?? 5;
  const bonusRate = bonusPercent / 100;

  return ReferralEarning.create({
    referrerId: referrer._id,
    referredUserId: referredUser._id,
    amountEarned: amount * bonusRate,
    source: 'mining',
  });
};

const getReferralSummary = async ({ userId }) => {
  let user = await User.findById(userId);
  if (!user) return null;

  if (!user.referralCode) {
    user.referralCode = await generateUniqueReferralCode(user.name, user.email);
    await user.save();
  }

  user = user.toObject();
  const referralCode = user.referralCode || '';
  const referredUsers = referralCode
    ? await User.find({ referredBy: referralCode })
      .sort({ createdDate: -1 })
      .select('_id name email imageUrl createdDate status')
      .lean()
    : [];

  const earnings = await ReferralEarning.find({ referrerId: user._id })
    .sort({ createdAt: -1 })
    .limit(10)
    .populate('referredUserId', 'name email imageUrl')
    .lean();

  const [aggregate] = await ReferralEarning.aggregate([
    { $match: { referrerId: user._id } },
    { $group: { _id: null, total: { $sum: '$amountEarned' } } },
  ]);

  return {
    referralCode,
    referralLink: referralCode ? `${process.env.REFERRAL_BASE_URL || 'https://floki.app/ref/'}${referralCode}` : '',
    totalReferredUsers: referredUsers.length,
    activeReferredUsers: referredUsers
      .filter((item) => item.status === 'active')
      .map((item) => ({
        id: item._id,
        name: item.name || 'Floki User',
        email: item.email,
        imageUrl: item.imageUrl || '',
        joinedAt: item.createdDate || null,
      })),
    totalReferralEarnings: aggregate?.total || 0,
    recentTransactions: earnings.map((earning) => ({
      id: earning._id,
      referredUser: {
        id: earning.referredUserId?._id || earning.referredUserId,
        name: earning.referredUserId?.name || 'Floki User',
        email: earning.referredUserId?.email || '',
        imageUrl: earning.referredUserId?.imageUrl || '',
      },
      amountEarned: earning.amountEarned,
      source: earning.source,
      createdAt: earning.createdAt,
    })),
  };
};

module.exports = {
  awardMiningReferralBonus,
  getReferralSummary,
};
