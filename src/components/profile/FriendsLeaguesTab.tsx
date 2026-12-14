import React, { useMemo, useState } from 'react';
import { useHabitatStore } from '../../store/useHabitatStore';
import { getWeekStart } from '../../lib/dates';
import { saveSettings } from '../../lib/sync';
import {
  LEAGUE_TIERS,
  computeUserWeeklyCheckIns,
  computeUserWeeklyXp,
  computeWeeklyLeagueBoard,
  createDefaultFriendQuest,
  createDefaultSocialState,
  decodeFriendCode,
  encodeFriendCode,
  higherLeagueTier,
} from '../../lib/socialLeagues';
import { feedbackOrchestrator } from '../../shared/motion';
import { PixelIcon } from '../icons/PixelIcon';
import type {
  AvatarGlyph,
  FriendRecord,
  UserSocialState,
} from '../../types/habitat';
import {
  Badge,
  Button,
  ListRow,
  ProgressBar,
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
}

export const FriendsLeaguesTab: React.FC<FriendsLeaguesTabProps> = ({
  todayStr,
  userDisplayName,
  userHandle,
  userAvatarIcon,
  userAvatarPhotoUrl,
  userBestStreak,
  userCheckedInToday,
}) => {
  const { completions, settings, pushToast } = useHabitatStore();
  const [friendInput, setFriendInput] = useState('');

  const weekStart = getWeekStart(todayStr, settings.weekStartsOn);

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

  const myFriendCode = useMemo(
    () =>
      encodeFriendCode({
        displayName: userDisplayName,
        handle: userHandle,
        avatarIcon: userAvatarIcon,
        weeklyXp: userWeeklyXp,
        currentStreak: userBestStreak,
        checkedInToday: userCheckedInToday,
      }),
    [
      userAvatarIcon,
      userBestStreak,
      userCheckedInToday,
      userDisplayName,
      userHandle,
      userWeeklyXp,
    ]
  );

  const board = useMemo(
    () =>
      computeWeeklyLeagueBoard({
        leagueTier: social.leagueTier,
        weekStart,
        todayStr,
        userDisplayName,
        userHandle,
        userAvatarIcon,
        userAvatarPhotoUrl,
        userWeeklyXp,
        userBestStreak,
        friends: social.friends,
      }),
    [
      social.friends,
      social.leagueTier,
      todayStr,
      userAvatarIcon,
      userAvatarPhotoUrl,
      userBestStreak,
      userDisplayName,
      userHandle,
      userWeeklyXp,
      weekStart,
    ]
  );

  const activeQuest = useMemo(() => {
    if (social.friendQuest && social.friendQuest.weekKey === weekStart) {
      return social.friendQuest;
    }
    return createDefaultFriendQuest(weekStart, social.friends);
  }, [social.friendQuest, social.friends, weekStart]);

  const questProgress = Math.min(
    activeQuest.target,
    userWeeklyChecks + activeQuest.partnerProgress
  );
  const questComplete = questProgress >= activeQuest.target;

  const persistSocial = async (next: UserSocialState) => {
    await saveSettings({ social: next });
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(myFriendCode);
      feedbackOrchestrator.triggerStepperTick(1);
      pushToast({
        title: 'Friend Code copied',
        message: 'share it with a friend so they can add your streak.',
      });
    } catch {
      pushToast({
        title: 'Copy manually',
        message: myFriendCode,
      });
    }
  };

  const handleAddFriend = async () => {
    const raw = friendInput.trim();
    if (!raw) return;

    const nowTs = Number(new Date());
    const decoded = decodeFriendCode(raw);

    let newFriend: FriendRecord;
    if (decoded) {
      const exists = social.friends.some(
        (f) => f.handle.toLowerCase() === decoded.handle.toLowerCase()
      );
      if (exists) {
        pushToast({
          title: 'Already added',
          message: `${decoded.handle} is already on your friend list.`,
        });
        return;
      }
      newFriend = {
        id: `fr_${nowTs}_${Math.random().toString(36).slice(2, 6)}`,
        displayName: decoded.displayName,
        handle: decoded.handle,
        avatarIcon: decoded.avatarIcon,
        weeklyXp: decoded.weeklyXp,
        currentStreak: decoded.currentStreak,
        friendStreakDays: Math.min(userBestStreak, decoded.currentStreak, 1) || 1,
        checkedInToday: decoded.checkedInToday,
        addedAt: nowTs,
      };
    } else {
      const cleanHandle = raw.startsWith('@') ? raw : `@${raw}`;
      const cleanName = cleanHandle.slice(1).replace(/[_-]+/g, ' ').trim();
      if (!cleanName) return;
      const exists = social.friends.some(
        (f) => f.handle.toLowerCase() === cleanHandle.toLowerCase()
      );
      if (exists) {
        pushToast({
          title: 'Already added',
          message: `${cleanHandle} is already in your squad.`,
        });
        return;
      }
      newFriend = {
        id: `fr_${nowTs}_${Math.random().toString(36).slice(2, 6)}`,
        displayName: cleanName.slice(0, 32),
        handle: cleanHandle.slice(0, 32),
        avatarIcon: 'star',
        weeklyXp: 40,
        currentStreak: 1,
        friendStreakDays: 1,
        checkedInToday: false,
        addedAt: nowTs,
      };
    }

    await persistSocial({
      ...social,
      friends: [newFriend, ...social.friends],
    });
    setFriendInput('');
    feedbackOrchestrator.triggerStepperTick(1);
    pushToast({
      title: 'Friend added',
      message: `${newFriend.displayName} (${newFriend.handle}) joined your squad.`,
    });
  };

  const handleHighFive = async (fr: FriendRecord) => {
    if (fr.lastHighFivedDate === todayStr) return;
    const updatedFriends = social.friends.map((item) =>
      item.id === fr.id
        ? {
            ...item,
            lastHighFivedDate: todayStr,
            friendStreakDays: item.friendStreakDays + 1,
            weeklyXp: item.weeklyXp + 5,
          }
        : item
    );
    await persistSocial({
      ...social,
      friends: updatedFriends,
      questBonusXp: social.questBonusXp + 5,
      highFivesSentCount: social.highFivesSentCount + 1,
    });
    feedbackOrchestrator.triggerStepperTick(1);
    pushToast({
      title: 'High-Five sent (+5 XP)',
      message: `cheered ${fr.displayName} — friend streak extended.`,
    });
  };

  const handleNudge = async (fr: FriendRecord) => {
    if (fr.lastNudgedDate === todayStr) return;
    const updatedFriends = social.friends.map((item) =>
      item.id === fr.id
        ? {
            ...item,
            lastNudgedDate: todayStr,
            checkedInToday: true,
            weeklyXp: item.weeklyXp + 20,
          }
        : item
    );
    await persistSocial({
      ...social,
      friends: updatedFriends,
      nudgesSentCount: social.nudgesSentCount + 1,
    });
    feedbackOrchestrator.triggerStepperTick(0.6);
    pushToast({
      title: 'Nudge delivered',
      message: `pinged ${fr.displayName} to keep today's streak alive.`,
    });
  };

  const handleRemoveFriend = async (id: string) => {
    await persistSocial({
      ...social,
      friends: social.friends.filter((f) => f.id !== id),
    });
    feedbackOrchestrator.triggerTrash('delete');
  };

  const handleClaimQuest = async () => {
    if (!questComplete || activeQuest.claimed) return;
    const nextHigh = higherLeagueTier(social.highestLeagueTier, social.leagueTier);
    await persistSocial({
      ...social,
      highestLeagueTier: nextHigh,
      questBonusXp: social.questBonusXp + 100,
      friendQuest: {
        ...activeQuest,
        claimed: true,
      },
    });
    feedbackOrchestrator.triggerStepperTick(1);
    pushToast({
      title: 'Friend Quest cleared (+100 XP)',
      message: `${activeQuest.partnerName} & you hit ${activeQuest.target}/${activeQuest.target} check-ins.`,
    });
  };

  const handleResetDemoFriends = async () => {
    const fresh = createDefaultSocialState(todayStr, settings.weekStartsOn, Number(new Date()));
    await persistSocial(fresh);
    pushToast({
      title: 'Squad refreshed',
      message: 'restored starter terminal buddies.',
    });
  };

  const firstSafeIdx = board.participants.findIndex((p) => p.zone === 'safe');
  const firstDemoteIdx = board.participants.findIndex((p) => p.zone === 'demote');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      {/* Weekly League Standings */}
      <Window
        title={`Weekly League — ${board.tierMeta.name} (Tier ${board.tierMeta.code}/10)`}
        headerRight={
          <Badge tone={board.userZone === 'promote' ? 'success' : board.userZone === 'demote' ? 'danger' : 'accent'}>
            Rank #{board.userRank}/12 · {board.daysLeftInWeek}d left
          </Badge>
        }
      >
        <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
          {/* 10-Tier Progression Strip */}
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
              {board.userZone === 'promote'
                ? 'Promotion Zone active (Top 3 advance next Monday).'
                : board.xpToPromote > 0
                  ? `${board.xpToPromote} XP needed to break into Top 3.`
                  : 'Maintain your weekly pace to stay ahead.'}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              Week: {board.weekStart} → {board.weekEnd}
            </span>
          </div>

          {/* 12-Row Leaderboard */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)' }}>
            {board.participants.map((p, idx) => (
              <React.Fragment key={p.id}>
                {idx === 0 && p.zone === 'promote' && (
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--ui-success)', fontWeight: 700, padding: '2px 0' }}>
                    ▲ PROMOTION ZONE (TOP 3 ADVANCE)
                  </div>
                )}
                {idx === firstSafeIdx && firstSafeIdx > 0 && (
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', padding: '4px 0' }}>
                    ── SAFE ZONE ──
                  </div>
                )}
                {idx === firstDemoteIdx && firstDemoteIdx > 0 && (
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--ui-danger)', fontWeight: 700, padding: '4px 0' }}>
                    ▼ DEMOTION ZONE (BOTTOM 3)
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
                      {p.kind === 'self' && p.avatarPhotoUrl ? (
                        <img
                          src={p.avatarPhotoUrl}
                          alt={p.displayName}
                          style={{
                            width: 24,
                            height: 24,
                            imageRendering: 'pixelated',
                            objectFit: 'cover',
                            display: 'block',
                          }}
                        />
                      ) : (
                        <PixelIcon name={p.avatarIcon} size={24} />
                      )}
                    </div>
                  }
                  title={
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)', flexWrap: 'wrap' }}>
                      <span>{p.displayName}</span>
                      {p.kind === 'self' && <Badge tone="accent">YOU</Badge>}
                      {p.kind === 'friend' && <Badge tone="success">FRIEND</Badge>}
                    </span>
                  }
                  subtitle={`${p.handle} · ${p.streak}d streak`}
                  trailing={<Badge tone={p.kind === 'self' ? 'accent' : 'default'}>{p.weeklyXp} XP</Badge>}
                />
              </React.Fragment>
            ))}
          </div>
        </div>
      </Window>

      {/* Weekly Co-op Friend Quest + Friends & Shared Streaks */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
          gap: 'var(--sp-3)',
          alignItems: 'start',
        }}
      >
        <Window
          title="Weekly Friend Quest"
          headerRight={
            <Badge tone={activeQuest.claimed ? 'success' : questComplete ? 'accent' : 'default'}>
              {activeQuest.claimed ? 'Claimed' : questComplete ? 'Ready' : `${questProgress}/${activeQuest.target}`}
            </Badge>
          }
        >
          <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
            <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-sm)', fontWeight: 700 }}>
              {activeQuest.title}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
              Partner: {activeQuest.partnerName} ({activeQuest.partnerProgress} logs) + You ({userWeeklyChecks} logs)
            </div>
            <ProgressBar
              value={questProgress}
              max={activeQuest.target}
              segments={14}
              label="Friend quest progress"
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                Reward: +100 Weekly XP
              </span>
              <Button
                compact
                variant={questComplete && !activeQuest.claimed ? 'primary' : 'secondary'}
                disabled={!questComplete || activeQuest.claimed}
                onClick={() => void handleClaimQuest()}
              >
                {activeQuest.claimed ? 'Bonus Claimed' : 'Claim +100 XP'}
              </Button>
            </div>
          </div>
        </Window>

        <Window
          title={`Friends & Shared Streaks (${social.friends.length})`}
          headerRight={
            <Button compact onClick={() => void handleCopyCode()}>
              Copy Code
            </Button>
          }
        >
          <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
            {/* Shareable Friend Code Box */}
            <div
              style={{
                background: 'var(--bg-well)',
                boxShadow: 'var(--elev-sunken)',
                padding: 'var(--sp-2)',
                display: 'grid',
                gap: 4,
              }}
            >
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                YOUR FRIEND CODE (SHARE WITH FRIENDS)
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 'var(--fs-xs)',
                  wordBreak: 'break-all',
                  userSelect: 'all',
                }}
              >
                {myFriendCode}
              </div>
            </div>

            {/* Add Friend Input */}
            <div style={{ display: 'flex', gap: 'var(--sp-2)', alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 170px', minWidth: 0 }}>
                <TextField
                  label="Add Friend Code or @handle"
                  value={friendInput}
                  onChange={(e) => setFriendInput(e.target.value)}
                  placeholder="HAB-... or @handle"
                />
              </div>
              <Button compact variant="primary" onClick={() => void handleAddFriend()}>
                Add
              </Button>
            </div>

            {/* Friend List */}
            {social.friends.length === 0 ? (
              <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                  No buddies added yet. Paste a HAB-... code or restore starter terminal buddies.
                </div>
                <Button compact onClick={() => void handleResetDemoFriends()}>
                  Restore Starter Buddies
                </Button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
                {social.friends.map((fr) => {
                  const highFived = fr.lastHighFivedDate === todayStr;
                  const nudged = fr.lastNudgedDate === todayStr;
                  return (
                    <ListRow
                      key={fr.id}
                      leading={<PixelIcon name={fr.avatarIcon} size={24} />}
                      title={
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-1)', flexWrap: 'wrap' }}>
                          <span>{fr.displayName}</span>
                          <Badge tone="accent">{fr.friendStreakDays}d shared</Badge>
                        </span>
                      }
                      subtitle={`${fr.handle} · ${fr.weeklyXp} XP · ${fr.currentStreak}d streak · ${fr.checkedInToday ? 'checked in today' : 'waiting today'}`}
                      trailing={
                        <div style={{ display: 'flex', gap: 'var(--sp-1)', flexWrap: 'wrap' }}>
                          {fr.checkedInToday ? (
                            <Button
                              compact
                              variant={highFived ? 'secondary' : 'primary'}
                              disabled={highFived}
                              onClick={() => void handleHighFive(fr)}
                            >
                              {highFived ? 'High-Fived' : 'High-Five'}
                            </Button>
                          ) : (
                            <Button
                              compact
                              variant={nudged ? 'secondary' : 'primary'}
                              disabled={nudged}
                              onClick={() => void handleNudge(fr)}
                            >
                              {nudged ? 'Nudged' : 'Nudge'}
                            </Button>
                          )}
                          <Button
                            compact
                            variant="ghost"
                            aria-label={`Remove ${fr.displayName}`}
                            onClick={() => void handleRemoveFriend(fr.id)}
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
          </div>
        </Window>
      </div>
    </div>
  );
};
