import assert from 'node:assert/strict';
import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  memoryLocalCache,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

const PROJECT_ID = 'demo-habitat';

function pairEdgeId(a, b) {
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}

function makeClient(name) {
  const app = initializeApp(
    {
      apiKey: 'demo-api-key',
      authDomain: `${PROJECT_ID}.firebaseapp.com`,
      projectId: PROJECT_ID,
      appId: `1:000000000000:web:${name}`,
    },
    `client_${name}_${Date.now()}`
  );
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = initializeFirestore(app, { localCache: memoryLocalCache() });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { app, auth, db };
}

async function createAccount(client, email, displayName, handle, inviteCode) {
  const cred = await createUserWithEmailAndPassword(client.auth, email, 'habitat-e2e-pass-123');
  const uid = cred.user.uid;
  const now = Date.now();
  await setDoc(doc(client.db, 'socialProfiles', uid), {
    uid,
    verified: true,
    displayName,
    handle,
    handleLower: handle.replace(/^@/, '').toLowerCase(),
    displayNameLower: displayName.toLowerCase(),
    avatarIcon: 'terminal',
    inviteCode,
    weeklyXp: 120,
    weeklyCheckIns: 6,
    currentStreak: 4,
    leagueTier: 'bronze',
    weekKey: '2026-12-14',
    updatedAt: now,
  });
  await setDoc(doc(client.db, 'socialInvites', inviteCode), {
    code: inviteCode,
    uid,
    displayName,
    handle,
    avatarIcon: 'terminal',
    createdAt: now,
    updatedAt: now,
  });
  return uid;
}

async function main() {
  const suffix = Date.now().toString(36).slice(-5);
  const alice = makeClient('alice');
  const bob = makeClient('bob');
  const charlie = makeClient('charlie');

  const aliceUid = await createAccount(
    alice,
    `alice-${suffix}@habitat.local`,
    'Alice Test',
    `@alice_${suffix}`,
    'HAB-ALICE-22222'
  );
  const bobUid = await createAccount(
    bob,
    `bob-${suffix}@habitat.local`,
    'Bob Test',
    `@bob_${suffix}`,
    'HAB-BOBBB-33333'
  );
  const charlieUid = await createAccount(
    charlie,
    `charlie-${suffix}@habitat.local`,
    'Charlie Test',
    `@charlie_${suffix}`,
    'HAB-CHARL-44444'
  );

  // 1. Bob connects with Alice directly via Alice's shareable invite code
  const inviteSnap = await getDoc(doc(bob.db, 'socialInvites', 'HAB-ALICE-22222'));
  assert.equal(inviteSnap.exists(), true, 'Invite doc should be readable');
  assert.equal(inviteSnap.data().uid, aliceUid);

  const abId = pairEdgeId(aliceUid, bobUid);
  const [ab0, ab1] = aliceUid < bobUid ? [aliceUid, bobUid] : [bobUid, aliceUid];
  await setDoc(doc(bob.db, 'friendEdges', abId), {
    id: abId,
    participants: [ab0, ab1],
    requesterUid: bobUid,
    recipientUid: aliceUid,
    status: 'accepted',
    viaInvite: true,
    inviteCode: 'HAB-ALICE-22222',
    friendStreakDays: 0,
    createdAt: Date.now(),
    acceptedAt: Date.now(),
    updatedAt: Date.now(),
  });

  const aliceSeesBob = await getDoc(doc(alice.db, 'friendEdges', abId));
  assert.equal(aliceSeesBob.exists(), true);
  assert.equal(aliceSeesBob.data().status, 'accepted');
  console.log('[PASS] Invite link instant accepted edge verified on both accounts');

  // 2. Alice sends friend request to Charlie -> Charlie accepts
  const acId = pairEdgeId(aliceUid, charlieUid);
  const [ac0, ac1] = aliceUid < charlieUid ? [aliceUid, charlieUid] : [charlieUid, aliceUid];
  await setDoc(doc(alice.db, 'friendEdges', acId), {
    id: acId,
    participants: [ac0, ac1],
    requesterUid: aliceUid,
    recipientUid: charlieUid,
    status: 'pending',
    friendStreakDays: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  await updateDoc(doc(charlie.db, 'friendEdges', acId), {
    status: 'accepted',
    acceptedAt: Date.now(),
    updatedAt: Date.now(),
  });
  console.log('[PASS] Pending friend request -> mutual acceptance verified');

  // 3. Bob traverses 2-hop graph (Bob -> Alice -> Charlie)
  const bobSecondHop = await getDocs(
    query(
      collection(bob.db, 'friendEdges'),
      where('participants', 'array-contains-any', [aliceUid]),
      where('status', '==', 'accepted')
    )
  );
  const discoveredUids = new Set();
  for (const d of bobSecondHop.docs) {
    for (const u of d.data().participants) {
      if (u !== bobUid && u !== aliceUid) discoveredUids.add(u);
    }
  }
  assert.equal(discoveredUids.has(charlieUid), true, 'Bob should discover Charlie 2 hops away');
  console.log('[PASS] 2-hop friend graph traversal verified (Bob -> Alice -> Charlie)');

  // 4. Alice sends High-Five ping to accepted friend Bob
  const pingId = `${aliceUid}__${bobUid}__high_five__2026-12-14`;
  await setDoc(doc(alice.db, 'socialPings', pingId), {
    id: pingId,
    fromUid: aliceUid,
    fromDisplayName: 'Alice Test',
    fromHandle: `@alice_${suffix}`,
    toUid: bobUid,
    kind: 'high_five',
    date: '2026-12-14',
    read: false,
    createdAt: Date.now(),
  });
  const bobPingSnap = await getDoc(doc(bob.db, 'socialPings', pingId));
  assert.equal(bobPingSnap.exists(), true);
  assert.equal(bobPingSnap.data().kind, 'high_five');
  console.log('[PASS] Accepted friend high-five ping delivered via Firestore');

  // 5. Security rules: Bob cannot ping non-friend Charlie
  await assert.rejects(
    async () => {
      await setDoc(doc(bob.db, 'socialPings', `${bobUid}__${charlieUid}__nudge__2026-12-14`), {
        id: `${bobUid}__${charlieUid}__nudge__2026-12-14`,
        fromUid: bobUid,
        fromDisplayName: 'Bob Test',
        fromHandle: `@bob_${suffix}`,
        toUid: charlieUid,
        kind: 'nudge',
        date: '2026-12-14',
        read: false,
        createdAt: Date.now(),
      });
    },
    (err) => err?.code === 'permission-denied' || String(err).includes('PERMISSION_DENIED')
  );
  console.log('[PASS] Non-friend ping blocked by firestore.rules (permission-denied)');

  // 6. Security rules: Charlie cannot spoof Alice socialProfile
  await assert.rejects(
    async () => {
      await setDoc(
        doc(charlie.db, 'socialProfiles', aliceUid),
        { uid: aliceUid, verified: true, displayName: 'Hijacked', handle: '@hijacked' },
        { merge: true }
      );
    },
    (err) => err?.code === 'permission-denied' || String(err).includes('PERMISSION_DENIED')
  );
  console.log('[PASS] Cross-user socialProfile write blocked by firestore.rules (permission-denied)');

  console.log('ALL SOCIAL GRAPH E2E CHECKS PASSED');
  process.exit(0);
}

main().catch((err) => {
  console.error('SOCIAL GRAPH E2E FAILED:', err);
  process.exit(1);
});
