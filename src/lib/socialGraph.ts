import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { getFirebaseServices } from './firebase';
import {
  computeNextFriendStreak,
  extractInviteCode,
  makeInviteCodeForUid,
  pairEdgeId,
} from './socialInvite';
import { computeTwoHopSuggestions } from './socialLeagues';
import type {
  AvatarGlyph,
  FriendEdgeDoc,
  LeagueTier,
  SocialInviteDoc,
  SocialPingDoc,
  SocialPingKind,
  SocialProfileNode,
  TwoHopSuggestion,
} from '../types/habitat';

export interface PublishSocialProfileParams {
  uid: string;
  displayName: string;
  handle: string;
  avatarIcon: AvatarGlyph;
  avatarPhotoDataUrl?: string;
  weeklyXp: number;
  weeklyCheckIns: number;
  currentStreak: number;
  lastCheckInDate?: string;
  leagueTier: LeagueTier;
  weekKey: string;
}

function normalizeHandle(raw: string, fallbackName: string): string {
  const base = (raw || fallbackName || 'resident')
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_.-]/g, '')
    .slice(0, 30);
  return `@${base || 'resident'}`;
}

export async function publishMySocialProfile(
  params: PublishSocialProfileParams
): Promise<void> {
  const services = getFirebaseServices();
  if (!services || !params.uid) return;
  const { db } = services;

  const displayName = (params.displayName.trim() || 'Resident').slice(0, 60);
  const handle = normalizeHandle(params.handle, displayName);
  const handleLower = handle.slice(1).toLowerCase();
  const displayNameLower = displayName.toLowerCase();
  const inviteCode = makeInviteCodeForUid(params.uid);
  const now = Date.now();

  const profileRef = doc(db, 'socialProfiles', params.uid);
  await setDoc(
    profileRef,
    {
      uid: params.uid,
      verified: true,
      displayName,
      handle,
      handleLower,
      displayNameLower,
      avatarIcon: params.avatarIcon,
      avatarPhotoDataUrl: params.avatarPhotoDataUrl || deleteField(),
      inviteCode,
      weeklyXp: Math.max(0, Math.round(params.weeklyXp)),
      weeklyCheckIns: Math.max(0, Math.round(params.weeklyCheckIns)),
      currentStreak: Math.max(0, Math.round(params.currentStreak)),
      lastCheckInDate: params.lastCheckInDate || deleteField(),
      leagueTier: params.leagueTier,
      weekKey: params.weekKey,
      updatedAt: now,
    },
    { merge: true }
  );

  const inviteRef = doc(db, 'socialInvites', inviteCode);
  await setDoc(
    inviteRef,
    {
      code: inviteCode,
      uid: params.uid,
      displayName,
      handle,
      avatarIcon: params.avatarIcon,
      createdAt: now,
      updatedAt: now,
    },
    { merge: true }
  );
}

export interface InviteLookupResult {
  invite: SocialInviteDoc;
  profile: SocialProfileNode | null;
}

export async function lookupInviteLink(
  rawCode: string
): Promise<InviteLookupResult | null> {
  const code = extractInviteCode(rawCode);
  const services = getFirebaseServices();
  if (!code || !services) return null;
  const { auth, db } = services;

  const inviteSnap = await getDoc(doc(db, 'socialInvites', code));
  if (!inviteSnap.exists()) return null;
  const invite = inviteSnap.data() as SocialInviteDoc;

  let profile: SocialProfileNode | null = null;
  if (auth.currentUser && invite.uid) {
    try {
      const pSnap = await getDoc(doc(db, 'socialProfiles', invite.uid));
      if (pSnap.exists()) {
        profile = pSnap.data() as SocialProfileNode;
      }
    } catch {
      profile = null;
    }
  }

  return { invite, profile };
}

export function subscribeToMyFriendEdges(
  myUid: string,
  onChange: (edges: FriendEdgeDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const services = getFirebaseServices();
  if (!services || !myUid) return () => {};
  const q = query(
    collection(services.db, 'friendEdges'),
    where('participants', 'array-contains', myUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as FriendEdgeDoc);
      onChange(list);
    },
    (err) => onError(err)
  );
}

export function subscribeToSocialProfilesByUids(
  uids: string[],
  onChange: (map: Record<string, SocialProfileNode>) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const services = getFirebaseServices();
  const cleanUids = Array.from(new Set(uids.filter(Boolean))).sort();
  if (!services || cleanUids.length === 0) {
    onChange({});
    return () => {};
  }

  const chunks: string[][] = [];
  for (let i = 0; i < cleanUids.length; i += 10) {
    chunks.push(cleanUids.slice(i, i + 10));
  }

  const chunkMaps = new Map<number, Record<string, SocialProfileNode>>();
  const emit = () => {
    const merged: Record<string, SocialProfileNode> = {};
    for (const part of chunkMaps.values()) {
      Object.assign(merged, part);
    }
    onChange(merged);
  };

  const unsubs = chunks.map((chunk, idx) => {
    const q = query(
      collection(services.db, 'socialProfiles'),
      where('uid', 'in', chunk)
    );
    return onSnapshot(
      q,
      (snap) => {
        const part: Record<string, SocialProfileNode> = {};
        for (const d of snap.docs) {
          const node = d.data() as SocialProfileNode;
          part[node.uid] = node;
        }
        chunkMaps.set(idx, part);
        emit();
      },
      (err) => onError(err)
    );
  });

  return () => {
    for (const u of unsubs) u();
  };
}

export function subscribeToLeagueCohort(
  leagueTier: LeagueTier,
  onChange: (profiles: SocialProfileNode[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) return () => {};
  const q = query(
    collection(services.db, 'socialProfiles'),
    where('leagueTier', '==', leagueTier),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onChange(snap.docs.map((d) => d.data() as SocialProfileNode));
    },
    (err) => onError(err)
  );
}

export function subscribeToSocialPings(
  myUid: string,
  onChange: (data: { incoming: SocialPingDoc[]; outgoing: SocialPingDoc[] }) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const services = getFirebaseServices();
  if (!services || !myUid) {
    onChange({ incoming: [], outgoing: [] });
    return () => {};
  }

  let incoming: SocialPingDoc[] = [];
  let outgoing: SocialPingDoc[] = [];

  const emit = () => {
    onChange({ incoming, outgoing });
  };

  const unsubIn = onSnapshot(
    query(collection(services.db, 'socialPings'), where('toUid', '==', myUid)),
    (snap) => {
      incoming = snap.docs
        .map((d) => d.data() as SocialPingDoc)
        .sort((a, b) => b.createdAt - a.createdAt);
      emit();
    },
    (err) => onError(err)
  );

  const unsubOut = onSnapshot(
    query(collection(services.db, 'socialPings'), where('fromUid', '==', myUid)),
    (snap) => {
      outgoing = snap.docs
        .map((d) => d.data() as SocialPingDoc)
        .sort((a, b) => b.createdAt - a.createdAt);
      emit();
    },
    (err) => onError(err)
  );

  return () => {
    unsubIn();
    unsubOut();
  };
}

export async function searchVerifiedProfiles(
  queryText: string,
  myUid: string
): Promise<SocialProfileNode[]> {
  const services = getFirebaseServices();
  const clean = queryText.trim().replace(/^@+/, '').toLowerCase();
  if (!services || clean.length < 2) return [];

  const colRef = collection(services.db, 'socialProfiles');
  const [byHandle, byName] = await Promise.all([
    getDocs(
      query(
        colRef,
        where('handleLower', '>=', clean),
        where('handleLower', '<=', `${clean}\uf8ff`),
        limit(12)
      )
    ),
    getDocs(
      query(
        colRef,
        where('displayNameLower', '>=', clean),
        where('displayNameLower', '<=', `${clean}\uf8ff`),
        limit(12)
      )
    ),
  ]);

  const map = new Map<string, SocialProfileNode>();
  for (const d of [...byHandle.docs, ...byName.docs]) {
    const node = d.data() as SocialProfileNode;
    if (!node.uid || node.uid === myUid || !node.verified) continue;
    map.set(node.uid, node);
  }
  return Array.from(map.values());
}

export async function fetchTwoHopSuggestions(
  myUid: string,
  myEdges: FriendEdgeDoc[]
): Promise<TwoHopSuggestion[]> {
  const services = getFirebaseServices();
  if (!services || !myUid) return [];

  const directFriendUids = myEdges
    .filter((e) => e.status === 'accepted')
    .map((e) => e.participants.find((u) => u !== myUid) || '')
    .filter(Boolean)
    .slice(0, 10);

  if (directFriendUids.length === 0) return [];

  let secondHopEdges: FriendEdgeDoc[];
  try {
    const snap = await getDocs(
      query(
        collection(services.db, 'friendEdges'),
        where('participants', 'array-contains-any', directFriendUids),
        where('status', '==', 'accepted'),
        limit(60)
      )
    );
    secondHopEdges = snap.docs.map((d) => d.data() as FriendEdgeDoc);
  } catch {
    return [];
  }

  const uidSet = new Set<string>(directFriendUids);
  for (const edge of secondHopEdges) {
    for (const u of edge.participants) {
      if (u && u !== myUid) uidSet.add(u);
    }
  }

  const allUids = Array.from(uidSet);
  const profilesByUid: Record<string, SocialProfileNode> = {};
  for (let i = 0; i < allUids.length; i += 10) {
    const chunk = allUids.slice(i, i + 10);
    const snap = await getDocs(
      query(collection(services.db, 'socialProfiles'), where('uid', 'in', chunk))
    );
    for (const d of snap.docs) {
      const node = d.data() as SocialProfileNode;
      profilesByUid[node.uid] = node;
    }
  }

  return computeTwoHopSuggestions(myUid, myEdges, secondHopEdges, profilesByUid);
}

export async function sendFriendRequest(
  myUid: string,
  targetUid: string
): Promise<'sent' | 'accepted' | 'already_friends' | 'already_pending'> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase is not configured.');
  if (!myUid || !targetUid || myUid === targetUid) {
    throw new Error('Cannot add yourself as a friend.');
  }

  const edgeId = pairEdgeId(myUid, targetUid);
  const edgeRef = doc(services.db, 'friendEdges', edgeId);
  const existing = await getDoc(edgeRef);
  const now = Date.now();

  if (existing.exists()) {
    const data = existing.data() as FriendEdgeDoc;
    if (data.status === 'accepted') return 'already_friends';
    if (data.recipientUid === myUid) {
      await updateDoc(edgeRef, {
        status: 'accepted',
        acceptedAt: now,
        updatedAt: now,
      });
      return 'accepted';
    }
    return 'already_pending';
  }

  const participants: [string, string] =
    myUid < targetUid ? [myUid, targetUid] : [targetUid, myUid];
  const edge: FriendEdgeDoc = {
    id: edgeId,
    participants,
    requesterUid: myUid,
    recipientUid: targetUid,
    status: 'pending',
    friendStreakDays: 0,
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(edgeRef, edge);
  return 'sent';
}

export async function acceptFriendRequest(
  _myUid: string,
  edgeId: string
): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase is not configured.');
  const now = Date.now();
  await updateDoc(doc(services.db, 'friendEdges', edgeId), {
    status: 'accepted',
    acceptedAt: now,
    updatedAt: now,
  });
}

export async function acceptInviteLink(
  myUid: string,
  rawCode: string
): Promise<{
  status: 'connected' | 'already_friends' | 'self';
  invite: SocialInviteDoc;
  profile: SocialProfileNode | null;
}> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase is not configured.');
  const code = extractInviteCode(rawCode);
  if (!code) throw new Error('Invalid invite code format.');

  const resolved = await lookupInviteLink(code);
  if (!resolved) {
    throw new Error('Invite link was not found. Ask your friend to open their profile once first.');
  }
  const { invite, profile } = resolved;
  if (invite.uid === myUid) {
    return { status: 'self', invite, profile };
  }

  const edgeId = pairEdgeId(myUid, invite.uid);
  const edgeRef = doc(services.db, 'friendEdges', edgeId);
  const existing = await getDoc(edgeRef);
  const now = Date.now();

  if (existing.exists()) {
    const data = existing.data() as FriendEdgeDoc;
    if (data.status === 'accepted') {
      return { status: 'already_friends', invite, profile };
    }
    if (data.recipientUid === myUid) {
      await updateDoc(edgeRef, {
        status: 'accepted',
        viaInvite: true,
        inviteCode: code,
        acceptedAt: now,
        updatedAt: now,
      });
      return { status: 'connected', invite, profile };
    }
    // Caller previously sent a pending request; replace with invite-verified edge
    await deleteDoc(edgeRef);
  }

  const participants: [string, string] =
    myUid < invite.uid ? [myUid, invite.uid] : [invite.uid, myUid];
  const edge: FriendEdgeDoc = {
    id: edgeId,
    participants,
    requesterUid: myUid,
    recipientUid: invite.uid,
    status: 'accepted',
    viaInvite: true,
    inviteCode: code,
    friendStreakDays: 0,
    createdAt: now,
    acceptedAt: now,
    updatedAt: now,
  };
  await setDoc(edgeRef, edge);
  return { status: 'connected', invite, profile };
}

export async function removeFriendEdge(edgeId: string): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase is not configured.');
  await deleteDoc(doc(services.db, 'friendEdges', edgeId));
}

export async function syncSharedFriendStreak(
  edge: FriendEdgeDoc,
  myUid: string,
  myCheckedInToday: boolean,
  friendCheckedInToday: boolean,
  todayStr: string
): Promise<void> {
  const services = getFirebaseServices();
  if (!services || edge.status !== 'accepted') return;

  const bothToday = myCheckedInToday && friendCheckedInToday;
  const next = computeNextFriendStreak(
    edge.friendStreakDays,
    edge.lastBothCheckedInDate,
    todayStr,
    bothToday
  );

  const prevMyActivity = edge.lastActivityByUid?.[myUid];
  const activityChanged = myCheckedInToday && prevMyActivity !== todayStr;
  const streakChanged =
    next.friendStreakDays !== edge.friendStreakDays ||
    next.lastBothCheckedInDate !== edge.lastBothCheckedInDate;

  if (!streakChanged && !activityChanged) return;

  const patch: Record<string, unknown> = {
    updatedAt: Date.now(),
  };
  if (streakChanged) {
    patch.friendStreakDays = next.friendStreakDays;
    if (next.lastBothCheckedInDate) {
      patch.lastBothCheckedInDate = next.lastBothCheckedInDate;
    }
  }
  if (activityChanged) {
    patch[`lastActivityByUid.${myUid}`] = todayStr;
  }

  await updateDoc(doc(services.db, 'friendEdges', edge.id), patch);
}

export async function sendSocialPing(params: {
  fromUid: string;
  fromDisplayName: string;
  fromHandle: string;
  toUid: string;
  kind: SocialPingKind;
  date: string;
}): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase is not configured.');
  const id = `${params.fromUid}__${params.toUid}__${params.kind}__${params.date}`;
  const docData: SocialPingDoc = {
    id,
    fromUid: params.fromUid,
    fromDisplayName: params.fromDisplayName,
    fromHandle: params.fromHandle,
    toUid: params.toUid,
    kind: params.kind,
    date: params.date,
    read: false,
    createdAt: Date.now(),
  };
  await setDoc(doc(services.db, 'socialPings', id), docData);
}

export async function markPingRead(pingId: string): Promise<void> {
  const services = getFirebaseServices();
  if (!services) return;
  await updateDoc(doc(services.db, 'socialPings', pingId), {
    read: true,
  });
}
