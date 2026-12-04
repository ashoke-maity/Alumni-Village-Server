const userDatabase = require('../models/userModel');

/**
 * Checks connection status between two users.
 * A pair is connected once either user accepts the other's connection request
 * (reflected in Following / Followers arrays).
 */
async function getUserConnectionState(userAId, userBId) {
  if (!userAId || !userBId) {
    return { isConnected: false, aFollowsB: false, bFollowsA: false };
  }
  const idA = String(userAId);
  const idB = String(userBId);
  if (idA === idB) {
    return { isConnected: true, aFollowsB: true, bFollowsA: true };
  }

  const [userA, userB] = await Promise.all([
    userDatabase.findById(idA),
    userDatabase.findById(idB),
  ]);

  if (!userA || !userB) {
    return { isConnected: false, aFollowsB: false, bFollowsA: false, userA, userB };
  }

  const aFollowing = (userA.Following || []).map(String);
  const aFollowers = (userA.Followers || []).map(String);
  const bFollowing = (userB.Following || []).map(String);
  const bFollowers = (userB.Followers || []).map(String);

  const aFollowsB = aFollowing.includes(idB) || bFollowers.includes(idA);
  const bFollowsA = bFollowing.includes(idA) || aFollowers.includes(idB);

  return {
    userA,
    userB,
    aFollowsB,
    bFollowsA,
    isConnected: aFollowsB || bFollowsA,
  };
}

module.exports = {
  getUserConnectionState,
};
