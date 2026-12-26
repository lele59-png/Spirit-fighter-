import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';
import { getRankTierFromStars } from '../data/spirits.ts';
import {
  GameMode,
  MatchSummaryRecord,
  PlayerProgression,
  RankTier,
  SpiritId,
} from '../types/game.ts';

const LOCAL_PROFILE_KEY = 'roh_penjaga_profile_v1';
const LOCAL_MATCHES_KEY = 'roh_penjaga_matches_v1';

export function generatePlayerFriendId(displayName: string, existingId?: string): string {
  const cleanName = displayName
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 14) || 'Pemain';
  const existingMatch = existingId?.match(/-(\d{4,6})$/);
  const randNum = existingMatch
    ? existingMatch[1]
    : String(Math.floor(1000 + Math.random() * 9000));
  return `${cleanName}-${randNum}`;
}

export function createDefaultProfile(uid = 'offline_player', displayName = 'Pemanggil'): PlayerProgression {
  return {
    uid,
    displayName,
    friendId: generatePlayerFriendId(displayName),
    coins: 1200,
    diamonds: 80,
    rankStars: 0,
    rankTier: 'Pahlawan',
    wins: 0,
    losses: 0,
    selectedSpiritId: 'guruh',
    spiritLevels: {
      guruh: 1,
      bayang: 1,
      bara: 1,
      benteng: 1,
      panah: 1,
    },
    unlockedSkins: [
      'guruh_default',
      'bayang_default',
      'bara_default',
      'benteng_default',
      'panah_default',
    ],
    equippedSkins: {
      guruh: 'guruh_default',
      bayang: 'bayang_default',
      bara: 'bara_default',
      benteng: 'benteng_default',
      panah: 'panah_default',
    },
    unlockedSkills: [],
    equippedAltSkills: {
      guruh: false,
      bayang: false,
      bara: false,
      benteng: false,
      panah: false,
    },
    isRegistered: false,
    hasSpirit: false,
    birthYear: null,
    age18FreeUpgradeClaimed: false,
  };
}

export function loadLocalProfile(): PlayerProgression {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProgression>;
    const defaults = createDefaultProfile();
    const name = parsed.displayName || defaults.displayName;
    const friendId = parsed.friendId && /^[a-zA-Z0-9_\-]{3,32}$/.test(parsed.friendId)
      ? parsed.friendId
      : generatePlayerFriendId(name);
    return {
      ...defaults,
      ...parsed,
      displayName: name,
      friendId,
      isRegistered: Boolean(parsed.isRegistered),
      hasSpirit: Boolean(parsed.hasSpirit),
      birthYear: typeof parsed.birthYear === 'number' ? parsed.birthYear : null,
      age18FreeUpgradeClaimed: Boolean(parsed.age18FreeUpgradeClaimed),
      spiritLevels: { ...defaults.spiritLevels, ...(parsed.spiritLevels || {}) },
      equippedSkins: { ...defaults.equippedSkins, ...(parsed.equippedSkins || {}) },
      equippedAltSkills: {
        ...defaults.equippedAltSkills,
        ...(parsed.equippedAltSkills || {}),
      },
    };
  } catch {
    return createDefaultProfile();
  }
}

export function saveLocalProfile(profile: PlayerProgression): void {
  try {
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function loadLocalMatches(): MatchSummaryRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_MATCHES_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as MatchSummaryRecord[];
  } catch {
    return [];
  }
}

export function saveLocalMatch(record: MatchSummaryRecord): MatchSummaryRecord[] {
  const existing = loadLocalMatches();
  const next = [record, ...existing].slice(0, 20);
  try {
    localStorage.setItem(LOCAL_MATCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

function stripLocalOnlyFields(profile: PlayerProgression) {
  const {
    isRegistered: _isRegistered,
    hasSpirit: _hasSpirit,
    birthYear: _birthYear,
    age18FreeUpgradeClaimed: _claimed,
    ...cloudSafe
  } = profile;
  return cloudSafe;
}

export async function syncOrCreateCloudProfile(
  uid: string,
  displayName: string,
): Promise<PlayerProgression> {
  const path = `players/${uid}`;
  const docRef = doc(db, 'players', uid);
  const safeName = (displayName || 'Pemanggil').slice(0, 60);
  const local = loadLocalProfile();
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      const resolvedName = String(local.isRegistered ? local.displayName : data.displayName || safeName);
      const merged: PlayerProgression = {
        ...createDefaultProfile(uid, resolvedName),
        uid,
        displayName: resolvedName,
        friendId:
          typeof data.friendId === 'string' && /^[a-zA-Z0-9_\-]{3,32}$/.test(data.friendId)
            ? data.friendId
            : generatePlayerFriendId(resolvedName),
        coins: Number(data.coins ?? 1200),
        diamonds: Number(data.diamonds ?? 80),
        rankStars: Number(data.rankStars ?? 0),
        rankTier: (data.rankTier as RankTier) || 'Pahlawan',
        wins: Number(data.wins ?? 0),
        losses: Number(data.losses ?? 0),
        selectedSpiritId: (data.selectedSpiritId as SpiritId) || 'guruh',
        spiritLevels: {
          ...createDefaultProfile().spiritLevels,
          ...(data.spiritLevels || {}),
        },
        unlockedSkins: Array.isArray(data.unlockedSkins)
          ? data.unlockedSkins
          : createDefaultProfile().unlockedSkins,
        equippedSkins: {
          ...createDefaultProfile().equippedSkins,
          ...(data.equippedSkins || {}),
        },
        unlockedSkills: Array.isArray(data.unlockedSkills) ? data.unlockedSkills : [],
        equippedAltSkills: {
          ...createDefaultProfile().equippedAltSkills,
          ...(data.equippedAltSkills || {}),
        },
        isRegistered: local.isRegistered,
        hasSpirit: local.hasSpirit,
        birthYear: local.birthYear,
        age18FreeUpgradeClaimed: local.age18FreeUpgradeClaimed,
      };
      saveLocalProfile(merged);
      return merged;
    }

    const initial: PlayerProgression = {
      ...local,
      uid,
      displayName: local.isRegistered ? local.displayName : safeName,
      friendId: generatePlayerFriendId(local.isRegistered ? local.displayName : safeName, local.friendId),
    };
    await setDoc(docRef, {
      ...stripLocalOnlyFields(initial),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'leaderboard', uid), {
      uid,
      displayName: initial.displayName,
      rankTier: initial.rankTier,
      rankStars: initial.rankStars,
      wins: initial.wins,
      favoriteSpiritId: initial.selectedSpiritId,
      updatedAt: serverTimestamp(),
    });
    saveLocalProfile(initial);
    return initial;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function persistProfileUpdate(profile: PlayerProgression): Promise<void> {
  saveLocalProfile(profile);
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;

  const uid = currentUser.uid;
  const path = `players/${uid}`;
  try {
    await updateDoc(doc(db, 'players', uid), {
      displayName: profile.displayName.slice(0, 60),
      friendId: profile.friendId.slice(0, 32),
      coins: Math.max(0, Math.floor(profile.coins)),
      diamonds: Math.max(0, Math.floor(profile.diamonds)),
      rankStars: Math.max(0, Math.floor(profile.rankStars)),
      rankTier: getRankTierFromStars(profile.rankStars),
      wins: Math.max(0, Math.floor(profile.wins)),
      losses: Math.max(0, Math.floor(profile.losses)),
      selectedSpiritId: profile.selectedSpiritId,
      spiritLevels: profile.spiritLevels,
      unlockedSkins: profile.unlockedSkins.slice(0, 25),
      equippedSkins: profile.equippedSkins,
      unlockedSkills: profile.unlockedSkills.slice(0, 25),
      equippedAltSkills: profile.equippedAltSkills,
      updatedAt: serverTimestamp(),
    });

    await setDoc(
      doc(db, 'leaderboard', uid),
      {
        uid,
        displayName: profile.displayName.slice(0, 60),
        rankTier: getRankTierFromStars(profile.rankStars),
        rankStars: Math.max(0, Math.floor(profile.rankStars)),
        wins: Math.max(0, Math.floor(profile.wins)),
        favoriteSpiritId: profile.selectedSpiritId,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordMatchResult(
  profile: PlayerProgression,
  mode: GameMode,
  spiritId: SpiritId,
  result: 'win' | 'loss',
  kills: number,
  deaths: number,
  assists: number,
  durationSec: number,
): Promise<{
  updatedProfile: PlayerProgression;
  coinsEarned: number;
  diamondsEarned: number;
  starDelta: number;
}> {
  const isWin = result === 'win';
  let coinsEarned = isWin ? 260 : 120;
  let diamondsEarned = isWin ? 18 : 6;
  let starDelta = 0;

  if (mode === 'arcade') {
    coinsEarned = 180 + kills * 145;
    diamondsEarned = 10 + kills * 10;
    starDelta = 0;
  } else if (mode === 'ranked') {
    coinsEarned = isWin ? 360 : 150;
    diamondsEarned = isWin ? 32 : 10;
    starDelta = isWin ? 1 : profile.rankStars > 0 ? -1 : 0;
  } else if (mode === 'training') {
    coinsEarned = 80 + Math.min(kills * 15, 120);
    diamondsEarned = 8;
    starDelta = 0;
  }

  if (mode !== 'arcade') {
    coinsEarned += Math.min(kills * 18 + assists * 8, 220);
  }

  const nextStars = Math.max(0, profile.rankStars + starDelta);
  const updatedProfile: PlayerProgression = {
    ...profile,
    coins: profile.coins + coinsEarned,
    diamonds: profile.diamonds + diamondsEarned,
    rankStars: nextStars,
    rankTier: getRankTierFromStars(nextStars),
    wins: profile.wins + (mode !== 'training' && isWin ? 1 : 0),
    losses: profile.losses + (mode !== 'training' && !isWin ? 1 : 0),
  };

  const matchRecord: MatchSummaryRecord = {
    id: `m_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
    mode,
    spiritId,
    result,
    kills,
    deaths,
    assists,
    coinsEarned,
    diamondsEarned,
    durationSec: Math.max(1, Math.floor(durationSec)),
    createdAtMs: Date.now(),
  };

  saveLocalMatch(matchRecord);
  await persistProfileUpdate(updatedProfile);

  const currentUser = auth.currentUser;
  if (currentUser && currentUser.emailVerified) {
    const uid = currentUser.uid;
    const matchPath = `players/${uid}/matches/${matchRecord.id}`;
    const cloudMode = mode === 'arcade' ? 'classic' : mode;
    try {
      await setDoc(doc(db, 'players', uid, 'matches', matchRecord.id), {
        ownerId: uid,
        mode: cloudMode,
        spiritId,
        result,
        kills: Math.max(0, Math.floor(kills)),
        deaths: Math.max(0, Math.floor(deaths)),
        assists: Math.max(0, Math.floor(assists)),
        coinsEarned: Math.min(10000, coinsEarned),
        diamondsEarned: Math.min(1000, diamondsEarned),
        durationSec: Math.max(1, Math.floor(durationSec)),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, matchPath);
    }
  }

  return { updatedProfile, coinsEarned, diamondsEarned, starDelta };
}

export async function fetchLeaderboard(): Promise<
  {
    uid: string;
    displayName: string;
    rankTier: RankTier;
    rankStars: number;
    wins: number;
    favoriteSpiritId: SpiritId;
  }[]
> {
  if (!auth.currentUser) return [];
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, 'leaderboard'),
      orderBy('rankStars', 'desc'),
      limit(10),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid),
        displayName: String(data.displayName || 'Pemanggil'),
        rankTier: (data.rankTier as RankTier) || 'Pahlawan',
        rankStars: Number(data.rankStars ?? 0),
        wins: Number(data.wins ?? 0),
        favoriteSpiritId: (data.favoriteSpiritId as SpiritId) || 'guruh',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
