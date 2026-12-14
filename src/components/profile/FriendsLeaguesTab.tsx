import React, { useEffect, useMemo, useState } from 'react';
import { useHabitatStore } from '../../store/useHabitatStore';
import { getWeekStart } from '../../lib/dates';
import { saveSettings } from '../../lib/sync';
import {
  buildInviteUrl,
  extractInviteCode,
  makeInviteCodeForUid,
} from '../../lib/socialInvite';
import {
  acceptFriendRequest,
  acceptInviteLink,
  fetchTwoHopSuggestions,
  lookupInviteLink,
  markPingRead,
  publishMySocialProfile,
  removeFriendEdge,
  searchVerifiedProfiles,
  sendFriendRequest,
  sendSocialPing,
  subscribeToLeagueCohort,
  subscribeToMyFriendEdges,
  subscribeToSocialPings,
  subscribeToSocialProfilesByUids,
  syncSharedFriendStreak,
  type InviteLookupResult,
} from '../../lib/socialGraph';
import {
  LEAGUE_TIERS,
  computeUserWeeklyCheckIns,
  computeUserWeeklyXp,
  computeWeeklyLeagueBoard,
  createDefaultSocialState,
  higherLeagueTier,
} from '../../lib/socialLeagues';
import { feedbackOrchestrator } from '../../shared/motion';
import { PixelIcon } from '../icons/PixelIcon';
import { FriendGraphCanvas } from './FriendGraphCanvas';
import type {
  AvatarGlyph,
  FriendEdgeDoc,
  SocialPingDoc,
  SocialProfileNode,
  TwoHopSuggestion,
  UserSocialState,
} from '../../types/habitat';
import {
  Badge,
  Button,
  EmptyState,
  ListRow,
  ProgressBar,
  SegmentedControl,
  TextField,
  Window,
} from '../../ui';

interface FriendsLeaguesTabProps {
  todayStr: string;
  userDisplayName: string;
  userHandle: string;
  userAvatarIcon: AvatarGlyph;
  userAvatarPhotoUrl?: string;
  userBestStreak: number;
  userCheckedInToday: boolean;
  initialInviteCode?: string | null;
  onConsumeInvite?: () => void;
}

const AvatarThumb: React.FC<{
  photoUrl?: string;
  glyph: AvatarGlyph;
  alt: string;
}> = ({ photoUrl, glyph, alt }) =>
  photoUrl ? (
    <img
      src={photoUrl}
      alt={alt}
      style={{
        width: 24,
        height: 24,
        objectFit: 'cover',
        display: 'block',
        imageRendering: 'auto',
      }}
    />
  ) : (
    <PixelIcon name={glyph} size={24} />
  );

export const FriendsLeaguesTab: React.FC<FriendsLeaguesTabProps> = ({
  todayStr,
  userDisplayName,
  userHandle,
  userAvatarIcon,
  userAvatarPhotoUrl,
  userBestStreak,
  userCheckedInToday,
  initialInviteCode,
  onConsumeInvite,
}) => {
  const { user, completions, settings, pushToast } = useHabitatStore();
  const [searchInput, setSearchInput] = useState('');
  const [searchResults, setSearchResults] = useState<SocialProfileNode[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeInvite, setActiveInvite] = useState<InviteLookupResult | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [connectingInvite, setConnectingInvite] = useState(false);

  const [edges, setEdges] = useState<FriendEdgeDoc[]>([]);
  const [edgeProfiles, setEdgeProfiles] = useState<Record<string, SocialProfileNode>>({});
  const [leagueCohort, setLeagueCohort] = useState<SocialProfileNode[]>([]);
  const [suggestions, setSuggestions] = useState<TwoHopSuggestion[]>([]);
  const [pings, setPings] = useState<{ incoming: SocialPingDoc[]; outgoing: SocialPingDoc[] }>({
    incoming: [],
    outgoing: [],
  });
  const [leagueScope, setLeagueScope] = useState<'league' | 'friends'>('league');
  const [questPartnerUid, setQuestPartnerUid] = useState<string>('');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const weekStart = getWeekStart(todayStr, settings.weekStartsOn);
  const isVerifiedUser = Boolean(user && !user.isPreview);
  const myUid = user?.uid ?? '';

  const social: UserSocialState = useMemo(() => {
    if (settings.social) return settings.social;
    return createDefaultSocialState(todayStr, settings.weekStartsOn);
  }, [settings.social, settings.weekStartsOn, todayStr]);

  const userWeeklyXp = useMemo(
    () =>
      computeUserWeeklyXp(
        completions,
        weekStart,
        todayStr,
        social.questBonusXp
      ),
    [completions, social.questBonusXp, todayStr, weekStart]
  );

  const userWeeklyChecks = useMemo(
    () => computeUserWeeklyCheckIns(completions, weekStart, todayStr),
    [completions, todayStr, weekStart]
  );

  const myInviteCode = useMemo(() => makeInviteCodeForUid(myUid), [myUid]);
  const myInviteUrl = useMemo(() => buildInviteUrl(myInviteCode), [myInviteCode]);

  const selfProfileNode: SocialProfileNode = useMemo(
    () => ({
      uid: myUid,
      verified: true,
      displayName: userDisplayName,
      handle: userHandle.startsWith('@') ? userHandle : `@${userHandle}`,
      handleLower: userHandle.replace(/^@+/, '').toLowerCase(),
      displayNameLower: userDisplayName.toLowerCase(),
      avatarIcon: userAvatarIcon,
      avatarPhotoDataUrl: userAvatarPhotoUrl,
      inviteCode: myInviteCode,
      weeklyXp: userWeeklyXp,
      weeklyCheckIns: userWeeklyChecks,
      currentStreak: userBestStreak,
      lastCheckInDate: userCheckedInToday ? todayStr : undefined,
      leagueTier: social.leagueTier,
      weekKey: weekStart,
      updatedAt: 0,
    }),
    [
      myInviteCode,
      myUid,
      social.leagueTier,
      todayStr,
      userAvatarIcon,
      userAvatarPhotoUrl,
      userBestStreak,
      userCheckedInToday,
      userDisplayName,
      userHandle,
      userWeeklyChecks,
      userWeeklyXp,
      weekStart,
    ]
  );

  // Publish live verified node whenever user views Friends tab
  useEffect(() => {
    if (!isVerifiedUser || !myUid) return;
    void publishMySocialProfile({
      uid: myUid,
      displayName: userDisplayName,
      handle: userHandle,
      avatarIcon: userAvatarIcon,
      avatarPhotoDataUrl: userAvatarPhotoUrl,
      weeklyXp: userWeeklyXp,
      weeklyCheckIns: userWeeklyChecks,
      currentStreak: userBestStreak,
      lastCheckInDate: userCheckedInToday ? todayStr : undefined,
      leagueTier: social.leagueTier,
      weekKey: weekStart,
    }).catch(() => {});
  }, [
    isVerifiedUser,
    myUid,
    social.leagueTier,
    todayStr,
    userAvatarIcon,
    userAvatarPhotoUrl,
    userBestStreak,
    userCheckedInToday,
    userDisplayName,
    userHandle,
    userWeeklyChecks,
    userWeeklyXp,
    weekStart,
  ]);

  // Real-time graph edge + ping + league subscriptions
  useEffect(() => {
    if (!isVerifiedUser || !myUid) return;
    const onErr = (err: Error) => {
      pushToast({
        title: 'Social sync note',
        message: err.message,
        kind: 'warning',
      });
    };
    const u1 = subscribeToMyFriendEdges(myUid, setEdges, onErr);
    const u2 = subscribeToLeagueCohort(social.leagueTier, setLeagueCohort, onErr);
    const u3 = subscribeToSocialPings(myUid, setPings, onErr);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [isVerifiedUser, myUid, pushToast, social.leagueTier]);

  const edgePeerUids = useMemo(() => {
    const out: string[] = [];
    for (const e of edges) {
      const other = e.participants.find((u) => u !== myUid);
      if (other) out.push(other);
    }
    return Array.from(new Set(out)).sort();
  }, [edges, myUid]);

  const edgePeerKey = edgePeerUids.join(',');

  useEffect(() => {
    if (!isVerifiedUser || !myUid) return;
    const uids = edgePeerKey ? edgePeerKey.split(',') : [];
    const unsub = subscribeToSocialProfilesByUids(
      uids,
      setEdgeProfiles,
      () => {}
    );
    return () => unsub();
  }, [edgePeerKey, isVerifiedUser, myUid]);

  // 2-hop mutual-friend traversal
  useEffect(() => {
    if (!isVerifiedUser || !myUid) return;
    let active = true;
    void fetchTwoHopSuggestions(myUid, edges).then((res) => {
      if (active) setSuggestions(res);
    });
    return () => {
      active = false;
    };
  }, [edges, isVerifiedUser, myUid]);

  // Resolve incoming invite link code from route/query/storage
  useEffect(() => {
    if (!isVerifiedUser || !initialInviteCode) return;
    let active = true;
    setInviteError(null);
    void lookupInviteLink(initialInviteCode)
      .then((res) => {
        if (!active) return;
        if (!res) {
          setInviteError(`Invite code ${initialInviteCode} was not found.`);
          setActiveInvite(null);
        } else {
          setActiveInvite(res);
        }
      })
      .catch((err) => {
        if (!active) return;
        setInviteError(err instanceof Error ? err.message : 'Failed to inspect invite.');
      });
    return () => {
      active = false;
    };
  }, [initialInviteCode, isVerifiedUser]);

  // Debounced directory search for verified handles/names
  useEffect(() => {
    if (!isVerifiedUser || !myUid) return;
    const trimmed = searchInput.trim();
    if (!trimmed || extractInviteCode(trimmed)) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const qClean = trimmed.replace(/^@+/, '');
    if (qClean.length < 2) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    let active = true;
    const t = window.setTimeout(() => {
      void searchVerifiedProfiles(trimmed, myUid)
        .then((res) => {
          if (active) setSearchResults(res);
        })
        .catch(() => {
          if (active) setSearchResults([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 260);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [isVerifiedUser, myUid, searchInput]);

  const acceptedEdges = useMemo(
    () => edges.filter((e) => e.status === 'accepted'),
    [edges]
  );
  const incomingRequests = useMemo(
    () => edges.filter((e) => e.status === 'pending' && e.recipientUid === myUid),
    [edges, myUid]
  );
  const outgoingRequests = useMemo(
    () => edges.filter((e) => e.status === 'pending' && e.requesterUid === myUid),
    [edges, myUid]
  );

  // Sync shared friend streaks when both check in on todayStr
  useEffect(() => {
    if (!isVerifiedUser || !myUid) return;
    for (const edge of acceptedEdges) {
      const peerUid = edge.participants.find((u) => u !== myUid);
      if (!peerUid) continue;
      const peer = edgeProfiles[peerUid];
      const friendCheckedToday = peer?.lastCheckInDate === todayStr;
      void syncSharedFriendStreak(
        edge,
        myUid,
        userCheckedInToday,
        friendCheckedToday,
        todayStr
      ).catch(() => {});
    }
  }, [acceptedEdges, edgeProfiles, isVerifiedUser, myUid, todayStr, userCheckedInToday]);

  const friendUidSet = useMemo(() => {
    const s = new Set<string>();
    for (const e of acceptedEdges) {
      const other = e.participants.find((u) => u !== myUid);
      if (other) s.add(other);
    }
    return s;
  }, [acceptedEdges, myUid]);

  const edgeByPeerUid = useMemo(() => {
    const map = new Map<string, FriendEdgeDoc>();
    for (const e of edges) {
      const other = e.participants.find((u) => u !== myUid);
      if (other) map.set(other, e);
    }
    return map;
  }, [edges, myUid]);

  const combinedPeerProfiles = useMemo(() => {
    const map = new Map<string, SocialProfileNode>();
    for (const p of Object.values(edgeProfiles)) {
      map.set(p.uid, p);
    }
    for (const p of leagueCohort) {
      map.set(p.uid, p);
    }
    return Array.from(map.values());
  }, [edgeProfiles, leagueCohort]);

  const board = useMemo(
    () =>
      computeWeeklyLeagueBoard({
        leagueTier: social.leagueTier,
        weekStart,
        todayStr,
        selfUid: myUid,
        selfProfile: selfProfileNode,
        peerProfiles: combinedPeerProfiles,
        friendUidSet,
        scope: leagueScope,
      }),
    [
      combinedPeerProfiles,
      friendUidSet,
      leagueScope,
      myUid,
      selfProfileNode,
      social.leagueTier,
      todayStr,
      weekStart,
    ]
  );

  // Friend quest powered by a real verified friend
  const friendListForQuest = useMemo(
    () =>
      acceptedEdges
        .map((e) => {
          const peerUid = e.participants.find((u) => u !== myUid) || '';
          return edgeProfiles[peerUid];
        })
        .filter((p): p is SocialProfileNode => Boolean(p)),
    [acceptedEdges, edgeProfiles, myUid]
  );

  const selectedQuestPartner =
    friendListForQuest.find((p) => p.uid === questPartnerUid) ??
    friendListForQuest[0] ??
    null;

  const questPartnerChecks =
    selectedQuestPartner && selectedQuestPartner.weekKey === weekStart
      ? selectedQuestPartner.weeklyCheckIns
      : 0;
  const questTarget = 14;
  const questProgress = selectedQuestPartner
    ? Math.min(questTarget, userWeeklyChecks + questPartnerChecks)
    : 0;
  const questComplete = Boolean(selectedQuestPartner && questProgress >= questTarget);
  const questClaimedThisWeek = Boolean(
    social.friendQuest?.claimed && social.friendQuest?.weekKey === weekStart
  );

  const sentPingKeysToday = useMemo(() => {
    const s = new Set<string>();
    for (const p of pings.outgoing) {
      if (p.date === todayStr) s.add(`${p.toUid}:${p.kind}`);
    }
    return s;
  }, [pings.outgoing, todayStr]);

  const unreadIncomingPings = useMemo(
    () => pings.incoming.filter((p) => !p.read).slice(0, 4),
    [pings.incoming]
  );

  if (!isVerifiedUser) {
    return (
      <Window title="Verified Friends & Leagues">
        <EmptyState
          title="Sign in with Google for verified friends"
          body="Friend requests, shareable invite links, friend streaks, and weekly leagues connect real verified accounts only."
        />
      </Window>
    );
  }

  const persistSocial = async (next: UserSocialState) => {
    await saveSettings({ social: next });
  };

  const handleCopyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      feedbackOrchestrator.triggerStepperTick(1);
      pushToast({ title: `${label} copied`, message: text });
    } catch {
      pushToast({ title: `Copy ${label}`, message: text });
    }
  };

  const handleShareInviteLink = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Join me on HABITAT.EXE',
          text: `Track daily habits and build a shared streak with ${userDisplayName} on HABITAT.EXE:`,
          url: myInviteUrl,
        });
        feedbackOrchestrator.triggerStepperTick(1);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await handleCopyText('Invite link', myInviteUrl);
  };

  const handleInspectOrSearch = async () => {
    const code = extractInviteCode(searchInput);
    if (code) {
      setInviteError(null);
      try {
        const res = await lookupInviteLink(code);
        if (!res) {
          pushToast({
            title: 'Invite not found',
            message: `No active user matches ${code}.`,
            kind: 'warning',
          });
          return;
        }
        setActiveInvite(res);
        setSearchInput('');
      } catch (err) {
        pushToast({
          title: 'Lookup failed',
          message: err instanceof Error ? err.message : 'Unable to check invite.',
          kind: 'error',
        });
      }
      return;
    }

    const qClean = searchInput.trim().replace(/^@+/, '');
    if (qClean.length < 2) {
      pushToast({
        title: 'Enter at least 2 characters',
        message: 'Type a friend handle, display name, or paste an invite link.',
      });
      return;
    }
    setSearching(true);
    try {
      const res = await searchVerifiedProfiles(searchInput, myUid);
      setSearchResults(res);
    } finally {
      setSearching(false);
    }
  };

  const handleConnectInvite = async () => {
    if (!activeInvite || connectingInvite) return;
    setConnectingInvite(true);
    try {
      const res = await acceptInviteLink(myUid, activeInvite.invite.code);
      feedbackOrchestrator.triggerStepperTick(1);
      if (res.status === 'self') {
        pushToast({ title: 'That is your invite link', message: 'Share it with friends instead.' });
      } else if (res.status === 'already_friends') {
        pushToast({
          title: 'Already connected',
          message: `${res.invite.displayName} is already your verified friend.`,
        });
      } else {
        pushToast({
          title: 'Friend connected',
          message: `${res.invite.displayName} (${res.invite.handle}) joined your graph.`,
        });
      }
      setActiveInvite(null);
      onConsumeInvite?.();
    } catch (err) {
      pushToast({
        title: 'Could not connect',
        message: err instanceof Error ? err.message : 'Invite connection failed.',
        kind: 'error',
      });
    } finally {
      setConnectingInvite(false);
    }
  };

  const handleSendRequest = async (targetUid: string) => {
    setBusyUid(targetUid);
    try {
      const outcome = await sendFriendRequest(myUid, targetUid);
      feedbackOrchestrator.triggerStepperTick(1);
      pushToast({
        title: outcome === 'accepted' ? 'Friend connected' : 'Request sent',
        message:
          outcome === 'accepted'
            ? 'Mutual friend request accepted.'
            : outcome === 'already_pending'
              ? 'Request is already waiting for approval.'
              : 'Friend request delivered.',
      });
    } catch (err) {
      pushToast({
        title: 'Request failed',
        message: err instanceof Error ? err.message : 'Could not send friend request.',
        kind: 'error',
      });
    } finally {
      setBusyUid(null);
    }
  };

  const handleAcceptRequest = async (edgeId: string) => {
    try {
      await acceptFriendRequest(myUid, edgeId);
      feedbackOrchestrator.triggerStepperTick(1);
      pushToast({
        title: 'Friend request accepted',
        message: 'You are now connected on your friend graph.',
      });
    } catch (err) {
      pushToast({
        title: 'Accept failed',
        message: err instanceof Error ? err.message : 'Could not accept request.',
        kind: 'error',
      });
    }
  };

  const handleRemoveEdge = async (edgeId: string) => {
    try {
      await removeFriendEdge(edgeId);
      feedbackOrchestrator.triggerTrash('delete');
    } catch (err) {
      pushToast({
        title: 'Remove failed',
        message: err instanceof Error ? err.message : 'Could not remove connection.',
        kind: 'error',
      });
    }
  };

  const handleSendPing = async (peer: SocialProfileNode, kind: 'high_five' | 'nudge') => {
    if (sentPingKeysToday.has(`${peer.uid}:${kind}`)) return;
    try {
      await sendSocialPing({
        fromUid: myUid,
        fromDisplayName: userDisplayName,
        fromHandle: selfProfileNode.handle,
        toUid: peer.uid,
        kind,
        date: todayStr,
      });
      await persistSocial({
        ...social,
        highFivesSentCount:
          kind === 'high_five'
            ? social.highFivesSentCount + 1
            : social.highFivesSentCount,
        nudgesSentCount:
          kind === 'nudge' ? social.nudgesSentCount + 1 : social.nudgesSentCount,
      });
      feedbackOrchestrator.triggerStepperTick(kind === 'high_five' ? 1 : 0.6);
      pushToast({
        title: kind === 'high_five' ? 'High-Five sent' : 'Nudge sent',
        message:
          kind === 'high_five'
            ? `Cheered ${peer.displayName} for checking in today.`
            : `Pinged ${peer.displayName} to keep your shared streak alive.`,
      });
    } catch (err) {
      pushToast({
        title: 'Ping failed',
        message: err instanceof Error ? err.message : 'Could not send notification.',
        kind: 'error',
      });
    }
  };

  const handleClaimQuest = async () => {
    if (!selectedQuestPartner || !questComplete || questClaimedThisWeek) return;
    const nextHigh = higherLeagueTier(social.highestLeagueTier, social.leagueTier);
    await persistSocial({
      ...social,
      highestLeagueTier: nextHigh,
      questBonusXp: social.questBonusXp + 100,
      friendQuest: {
        weekKey: weekStart,
        partnerId: selectedQuestPartner.uid,
        partnerName: selectedQuestPartner.displayName,
        title: `Clear ${questTarget} habits together this week`,
        target: questTarget,
        partnerProgress: questPartnerChecks,
        claimed: true,
      },
    });
    feedbackOrchestrator.triggerStepperTick(1);
    pushToast({
      title: 'Friend Quest cleared (+100 XP)',
      message: `${selectedQuestPartner.displayName} & you logged ${questProgress}/${questTarget} check-ins.`,
    });
  };

  const firstSafeIdx = board.participants.findIndex((p) => p.zone === 'safe');
  const firstDemoteIdx = board.participants.findIndex((p) => p.zone === 'demote');

  const graphFriends = acceptedEdges.map((edge) => {
    const peerUid = edge.participants.find((u) => u !== myUid) || '';
    const peer = edgeProfiles[peerUid];
    const friendChecked = peer?.lastCheckInDate === todayStr;
    return {
      uid: peerUid,
      displayName: peer?.displayName || 'Friend',
      handle: peer?.handle || '@friend',
      friendStreakDays: edge.friendStreakDays,
      bothCheckedInToday: Boolean(userCheckedInToday && friendChecked),
    };
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      {/* Incoming Invite Link Banner */}
      {(activeInvite || inviteError) && (
        <Window
          title="Friend Invite Link"
          headerRight={
            <Button
              compact
              onClick={() => {
                setActiveInvite(null);
                setInviteError(null);
                onConsumeInvite?.();
              }}
            >
              Dismiss
            </Button>
          }
        >
          {inviteError ? (
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--ui-danger)' }}>
              {inviteError}
            </div>
          ) : activeInvite ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--sp-3)', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
                <AvatarThumb
                  photoUrl={activeInvite.profile?.avatarPhotoDataUrl}
                  glyph={activeInvite.profile?.avatarIcon ?? activeInvite.invite.avatarIcon}
                  alt={activeInvite.invite.displayName}
                />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-1)', flexWrap: 'wrap' }}>
                    <strong style={{ fontFamily: 'var(--font-ui)' }}>
                      {activeInvite.profile?.displayName ?? activeInvite.invite.displayName}
                    </strong>
                    <Badge tone="success">VERIFIED</Badge>
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                    {activeInvite.profile?.handle ?? activeInvite.invite.handle}
                    {activeInvite.profile
                      ? ` · ${activeInvite.profile.currentStreak}d streak · ${activeInvite.profile.weeklyXp} XP`
                      : ''}
                  </div>
                </div>
              </div>
              <Button
                variant="primary"
                disabled={connectingInvite}
                onClick={() => void handleConnectInvite()}
              >
                {connectingInvite ? 'Connecting...' : 'Connect as Friends'}
              </Button>
            </div>
          ) : null}
        </Window>
      )}

      {/* Share Invite Link + Search Verified Directory */}
      <Window
        title="Add & Invite Verified Friends"
        headerRight={
          <div style={{ display: 'flex', gap: 'var(--sp-1)', flexWrap: 'wrap' }}>
            <Button compact variant="primary" onClick={() => void handleShareInviteLink()}>
              Share Link
            </Button>
            <Button compact onClick={() => void handleCopyText('Invite link', myInviteUrl)}>
              Copy Link
            </Button>
          </div>
        }
      >
        <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
          <div
            style={{
              background: 'var(--bg-well)',
              boxShadow: 'var(--elev-sunken)',
              padding: 'var(--sp-2)',
              display: 'grid',
              gap: 4,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                YOUR INVITE LINK & CODE ({myInviteCode})
              </span>
              <Button compact onClick={() => void handleCopyText('Invite code', myInviteCode)}>
                Copy Code
              </Button>
            </div>
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 'var(--fs-xs)',
                wordBreak: 'break-all',
                userSelect: 'all',
              }}
            >
              {myInviteUrl}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 'var(--sp-2)', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 200px', minWidth: 0 }}>
              <TextField
                label="Paste invite link/code or search verified @handle"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleInspectOrSearch();
                }}
                placeholder="https://.../invite/HAB-... or @handle"
              />
            </div>
            <Button compact variant="primary" onClick={() => void handleInspectOrSearch()}>
              {extractInviteCode(searchInput) ? 'Open Invite' : searching ? 'Searching...' : 'Search'}
            </Button>
          </div>

          {searchResults.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)' }}>
              {searchResults.map((node) => {
                const existing = edgeByPeerUid.get(node.uid);
                return (
                  <ListRow
                    key={node.uid}
                    leading={
                      <AvatarThumb
                        photoUrl={node.avatarPhotoDataUrl}
                        glyph={node.avatarIcon}
                        alt={node.displayName}
                      />
                    }
                    title={
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)', flexWrap: 'wrap' }}>
                        <span>{node.displayName}</span>
                        <Badge tone="success">VERIFIED</Badge>
                      </span>
                    }
                    subtitle={`${node.handle} · ${node.currentStreak}d streak · ${node.weeklyXp} XP`}
                    trailing={
                      existing?.status === 'accepted' ? (
                        <Badge tone="success">Friends ✓</Badge>
                      ) : existing?.status === 'pending' && existing.recipientUid === myUid ? (
                        <Button compact variant="primary" onClick={() => void handleAcceptRequest(existing.id)}>
                          Accept
                        </Button>
                      ) : existing?.status === 'pending' ? (
                        <Badge>Sent</Badge>
                      ) : (
                        <Button
                          compact
                          variant="primary"
                          disabled={busyUid === node.uid}
                          onClick={() => void handleSendRequest(node.uid)}
                        >
                          Add Friend
                        </Button>
                      )
                    }
                  />
                );
              })}
            </div>
          )}
        </div>
      </Window>

      {/* Pending Friend Requests */}
      {(incomingRequests.length > 0 || outgoingRequests.length > 0) && (
        <Window title={`Friend Requests (${incomingRequests.length} incoming · ${outgoingRequests.length} sent)`}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
            {incomingRequests.map((edge) => {
              const peer = edgeProfiles[edge.requesterUid];
              return (
                <ListRow
                  key={edge.id}
                  leading={
                    <AvatarThumb
                      photoUrl={peer?.avatarPhotoDataUrl}
                      glyph={peer?.avatarIcon ?? 'computer'}
                      alt={peer?.displayName ?? 'User'}
                    />
                  }
                  title={peer?.displayName ?? edge.requesterUid.slice(0, 10)}
                  subtitle={`${peer?.handle ?? '@verified'} wants to connect`}
                  trailing={
                    <div style={{ display: 'flex', gap: 'var(--sp-1)' }}>
                      <Button compact variant="primary" onClick={() => void handleAcceptRequest(edge.id)}>
                        Accept
                      </Button>
                      <Button compact onClick={() => void handleRemoveEdge(edge.id)}>
                        Decline
                      </Button>
                    </div>
                  }
                />
              );
            })}
            {outgoingRequests.map((edge) => {
              const peer = edgeProfiles[edge.recipientUid];
              return (
                <ListRow
                  key={edge.id}
                  leading={
                    <AvatarThumb
                      photoUrl={peer?.avatarPhotoDataUrl}
                      glyph={peer?.avatarIcon ?? 'computer'}
                      alt={peer?.displayName ?? 'User'}
                    />
                  }
                  title={peer?.displayName ?? edge.recipientUid.slice(0, 10)}
                  subtitle={`${peer?.handle ?? '@verified'} · awaiting approval`}
                  trailing={
                    <Button compact onClick={() => void handleRemoveEdge(edge.id)}>
                      Cancel
                    </Button>
                  }
                />
              );
            })}
          </div>
        </Window>
      )}

      {/* Real Incoming Friend Pings */}
      {unreadIncomingPings.length > 0 && (
        <Window title={`Recent Friend Pings (${unreadIncomingPings.length})`}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)' }}>
            {unreadIncomingPings.map((ping) => {
              const peer = edgeProfiles[ping.fromUid];
              return (
                <ListRow
                  key={ping.id}
                  title={
                    <span>
                      <strong>{ping.fromDisplayName}</strong>{' '}
                      {ping.kind === 'high_five'
                        ? 'sent you a High-Five'
                        : 'nudged you to check in today'}
                    </span>
                  }
                  subtitle={`${ping.fromHandle} · ${ping.date}`}
                  trailing={
                    <div style={{ display: 'flex', gap: 'var(--sp-1)' }}>
                      {peer && !sentPingKeysToday.has(`${peer.uid}:high_five`) && (
                        <Button
                          compact
                          variant="primary"
                          onClick={() => {
                            void handleSendPing(peer, 'high_five');
                            void markPingRead(ping.id);
                          }}
                        >
                          High-Five Back
                        </Button>
                      )}
                      <Button compact onClick={() => void markPingRead(ping.id)}>
                        Dismiss
                      </Button>
                    </div>
                  }
                />
              );
            })}
          </div>
        </Window>
      )}

      {/* Verified Friends & Graph Visualizer */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
          gap: 'var(--sp-3)',
          alignItems: 'start',
        }}
      >
        <Window title={`Verified Friends & Shared Streaks (${acceptedEdges.length})`}>
          {acceptedEdges.length === 0 ? (
            <EmptyState
              title="No verified friends yet"
              body="Share your invite link above or search by @handle to add real friends and unlock shared streaks."
              actionLabel="Share Invite Link"
              onAction={() => void handleShareInviteLink()}
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
              {acceptedEdges.map((edge) => {
                const peerUid = edge.participants.find((u) => u !== myUid) || '';
                const peer = edgeProfiles[peerUid];
                if (!peer) return null;
                const checkedToday = peer.lastCheckInDate === todayStr;
                const highFivedToday = sentPingKeysToday.has(`${peer.uid}:high_five`);
                const nudgedToday = sentPingKeysToday.has(`${peer.uid}:nudge`);
                return (
                  <ListRow
                    key={edge.id}
                    leading={
                      <AvatarThumb
                        photoUrl={peer.avatarPhotoDataUrl}
                        glyph={peer.avatarIcon}
                        alt={peer.displayName}
                      />
                    }
                    title={
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)', flexWrap: 'wrap' }}>
                        <span>{peer.displayName}</span>
                        <Badge tone="success">VERIFIED</Badge>
                        {edge.friendStreakDays > 0 && (
                          <Badge tone="accent">{edge.friendStreakDays}d shared</Badge>
                        )}
                      </span>
                    }
                    subtitle={`${peer.handle} · ${peer.weekKey === weekStart ? peer.weeklyXp : 0} XP · ${peer.currentStreak}d streak · ${checkedToday ? 'checked in today' : 'waiting today'}`}
                    trailing={
                      <div style={{ display: 'flex', gap: 'var(--sp-1)', flexWrap: 'wrap' }}>
                        {checkedToday ? (
                          <Button
                            compact
                            variant={highFivedToday ? 'secondary' : 'primary'}
                            disabled={highFivedToday}
                            onClick={() => void handleSendPing(peer, 'high_five')}
                          >
                            {highFivedToday ? 'High-Fived' : 'High-Five'}
                          </Button>
                        ) : (
                          <Button
                            compact
                            variant={nudgedToday ? 'secondary' : 'primary'}
                            disabled={nudgedToday}
                            onClick={() => void handleSendPing(peer, 'nudge')}
                          >
                            {nudgedToday ? 'Nudged' : 'Nudge'}
                          </Button>
                        )}
                        <Button
                          compact
                          variant="ghost"
                          aria-label={`Remove ${peer.displayName}`}
                          onClick={() => void handleRemoveEdge(edge.id)}
                        >
                          ×
                        </Button>
                      </div>
                    }
                  />
                );
              })}
            </div>
          )}
        </Window>

        <Window title="Friend Graph & People You May Know">
          <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
            <FriendGraphCanvas
              selfName={userDisplayName}
              friends={graphFriends}
              suggestions={suggestions}
              sendingUid={busyUid}
              onAddSuggestion={(uid) => void handleSendRequest(uid)}
            />
            {suggestions.length === 0 ? (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                2-hop friend recommendations appear automatically once your friends connect with others.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)' }}>
                {suggestions.map((s) => (
                  <ListRow
                    key={s.profile.uid}
                    leading={
                      <AvatarThumb
                        photoUrl={s.profile.avatarPhotoDataUrl}
                        glyph={s.profile.avatarIcon}
                        alt={s.profile.displayName}
                      />
                    }
                    title={s.profile.displayName}
                    subtitle={`${s.profile.handle} · ${s.mutualCount} mutual (${s.mutualFriendNames.slice(0, 2).join(', ')})`}
                    trailing={
                      <Button
                        compact
                        variant="primary"
                        disabled={busyUid === s.profile.uid}
                        onClick={() => void handleSendRequest(s.profile.uid)}
                      >
                        Add Friend
                      </Button>
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </Window>
      </div>

      {/* Co-op Weekly Friend Quest (Real Partner) */}
      <Window
        title="Weekly Friend Quest"
        headerRight={
          selectedQuestPartner ? (
            <Badge tone={questClaimedThisWeek ? 'success' : questComplete ? 'accent' : 'default'}>
              {questClaimedThisWeek ? 'Claimed' : questComplete ? 'Ready' : `${questProgress}/${questTarget}`}
            </Badge>
          ) : undefined
        }
      >
        {!selectedQuestPartner ? (
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
            Add at least one verified friend to start a live weekly co-op quest toward +100 Weekly XP.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
            {friendListForQuest.length > 1 && (
              <div style={{ display: 'flex', gap: 'var(--sp-1)', flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                  Partner:
                </span>
                {friendListForQuest.map((p) => (
                  <Button
                    key={p.uid}
                    compact
                    variant={p.uid === selectedQuestPartner.uid ? 'primary' : 'secondary'}
                    onClick={() => setQuestPartnerUid(p.uid)}
                  >
                    {p.displayName}
                  </Button>
                ))}
              </div>
            )}
            <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-sm)', fontWeight: 700 }}>
              Clear {questTarget} habits together this week
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
              {selectedQuestPartner.displayName} ({questPartnerChecks} real logs) + You ({userWeeklyChecks} real logs)
            </div>
            <ProgressBar
              value={questProgress}
              max={questTarget}
              segments={14}
              label="Friend quest progress"
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                Reward: +100 Weekly XP
              </span>
              <Button
                compact
                variant={questComplete && !questClaimedThisWeek ? 'primary' : 'secondary'}
                disabled={!questComplete || questClaimedThisWeek}
                onClick={() => void handleClaimQuest()}
              >
                {questClaimedThisWeek ? 'Bonus Claimed' : 'Claim +100 XP'}
              </Button>
            </div>
          </div>
        )}
      </Window>

      {/* Real-Only Weekly League Standings */}
      <Window
        title={`Weekly League — ${board.tierMeta.name} (Tier ${board.tierMeta.code}/10)`}
        headerRight={
          <Badge tone={board.userZone === 'promote' ? 'success' : board.userZone === 'demote' ? 'danger' : 'accent'}>
            Rank #{board.userRank}/{board.participants.length} · {board.daysLeftInWeek}d left
          </Badge>
        }
      >
        <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {LEAGUE_TIERS.map((tier) => {
                const isCurrent = tier.id === social.leagueTier;
                const isUnlocked = tier.index <= board.tierMeta.index;
                return (
                  <Badge
                    key={tier.id}
                    tone={isCurrent ? 'accent' : isUnlocked ? 'success' : 'default'}
                  >
                    {tier.code} {tier.name}
                  </Badge>
                );
              })}
            </div>
            <SegmentedControl
              ariaLabel="Leaderboard scope"
              options={[
                { value: 'league', label: 'League' },
                { value: 'friends', label: 'Friends' },
              ]}
              value={leagueScope}
              onChange={(v) => setLeagueScope(v)}
            />
          </div>

          <div
            style={{
              background: 'var(--bg-well)',
              boxShadow: 'var(--elev-sunken)',
              padding: 'var(--sp-2) var(--sp-3)',
              fontFamily: 'var(--font-mono)',
              fontSize: 'var(--fs-xs)',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              gap: 'var(--sp-2)',
            }}
          >
            <span>
              {board.participants.length < 2
                ? 'Waiting for other verified members in this cohort — share your invite link to compete live.'
                : board.userZone === 'promote'
                  ? 'Promotion Zone active (Top finishers advance next Monday).'
                  : board.xpToPromote > 0
                    ? `${board.xpToPromote} XP needed to enter Promotion Zone.`
                    : 'Real verified leaderboard — zero fake bots.'}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              Week: {board.weekStart} → {board.weekEnd}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)' }}>
            {board.participants.map((p, idx) => {
              const existing = edgeByPeerUid.get(p.uid);
              return (
                <React.Fragment key={p.id}>
                  {idx === 0 && p.zone === 'promote' && (
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--ui-success)', fontWeight: 700, padding: '2px 0' }}>
                      ▲ PROMOTION ZONE
                    </div>
                  )}
                  {idx === firstSafeIdx && firstSafeIdx > 0 && (
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', padding: '4px 0' }}>
                      ── SAFE ZONE ──
                    </div>
                  )}
                  {idx === firstDemoteIdx && firstDemoteIdx > 0 && (
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--ui-danger)', fontWeight: 700, padding: '4px 0' }}>
                      ▼ DEMOTION ZONE
                    </div>
                  )}
                  <ListRow
                    selected={p.kind === 'self'}
                    leading={
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontWeight: 700,
                            fontSize: 'var(--fs-xs)',
                            minWidth: 24,
                          }}
                        >
                          #{p.rank}
                        </span>
                        <AvatarThumb
                          photoUrl={p.avatarPhotoUrl}
                          glyph={p.avatarIcon}
                          alt={p.displayName}
                        />
                      </div>
                    }
                    title={
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)', flexWrap: 'wrap' }}>
                        <span>{p.displayName}</span>
                        {p.kind === 'self' && <Badge tone="accent">YOU</Badge>}
                        {p.kind === 'friend' && <Badge tone="success">FRIEND</Badge>}
                        {p.kind === 'verified' && <Badge tone="default">VERIFIED</Badge>}
                      </span>
                    }
                    subtitle={`${p.handle} · ${p.streak}d streak`}
                    trailing={
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
                        {p.kind === 'verified' && !existing && (
                          <Button
                            compact
                            disabled={busyUid === p.uid}
                            onClick={() => void handleSendRequest(p.uid)}
                          >
                            + Add
                          </Button>
                        )}
                        <Badge tone={p.kind === 'self' ? 'accent' : 'default'}>
                          {p.weeklyXp} XP
                        </Badge>
                      </div>
                    }
                  />
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </Window>
    </div>
  );
};
