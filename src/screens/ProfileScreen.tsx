import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { m } from 'motion/react';
import { useHabitatStore } from '../store/useHabitatStore';
import { addDays, getEffectiveDate } from '../lib/dates';
import { ACHIEVEMENTS } from '../lib/achievements';
import { isHabitScheduledOnDate } from '../lib/streaks';
import { validateAvatarFile } from '../lib/avatarEditor';
import {
  clearPendingInviteCode,
  extractInviteCode,
  readPendingInviteCode,
} from '../lib/socialInvite';
import {
  computeProfileSummary,
  exportProfileCardPNG,
} from '../lib/profileStats';
import { saveSettings } from '../lib/sync';
import { PixelIcon } from '../components/icons/PixelIcon';
import { AvatarCropDialog } from '../components/profile/AvatarCropDialog';
import { FriendsLeaguesTab } from '../components/profile/FriendsLeaguesTab';
import {
  RollingNumber,
  computeStaggerDelayMs,
  feedbackOrchestrator,
} from '../shared/motion';
import { UserProfileSchema } from '../shared/validation/schemas';
import type { AvatarGlyph, UserProfile } from '../types/habitat';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  HeatmapCell,
  type HeatmapLevel,
  ListRow,
  PixelRing,
  ProgressBar,
  Tabs,
  TagChip,
  TextField,
  Window,
} from '../ui';

const AVATAR_CHOICES: { glyph: AvatarGlyph; label: string }[] = [
  { glyph: 'computer', label: 'Terminal' },
  { glyph: 'star', label: 'Signal' },
  { glyph: 'sun', label: 'Daylight' },
  { glyph: 'moon', label: 'Afterhours' },
  { glyph: 'leaf', label: 'Growth' },
  { glyph: 'trophy', label: 'Victor' },
  { glyph: 'key', label: 'Passkey' },
  { glyph: 'terminal', label: 'Console' },
  { glyph: 'book', label: 'Archive' },
  { glyph: 'heart', label: 'Vital' },
];

export const ProfileScreen: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    user,
    habits,
    completions,
    settings,
    unlockedAchievements,
    syncState,
    pushToast,
  } = useHabitatStore();

  const urlInvite = extractInviteCode(searchParams.get('invite') ?? '');
  const initialInvite = urlInvite || readPendingInviteCode();
  const [activeInviteCode, setActiveInviteCode] = useState<string | null>(initialInvite);
  const [tab, setTab] = useState<'overview' | 'social' | 'pillars' | 'trophies'>(() =>
    searchParams.get('tab') === 'social' || Boolean(initialInvite) ? 'social' : 'overview'
  );

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    const code = extractInviteCode(searchParams.get('invite') ?? '');
    if (paramTab === 'social' || code) {
      setTab('social');
    }
    if (code) {
      setActiveInviteCode(code);
    }
  }, [searchParams]);
  const [editOpen, setEditOpen] = useState(false);
  const [draftPhotoBase, setDraftPhotoBase] = useState<string | undefined>(undefined);
  const [pendingCropUrl, setPendingCropUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const profile = settings.profile ?? {};
  const todayStr = getEffectiveDate(new Date(), settings.rolloverHour);
  const defrag = Boolean(settings.defragHeatmap);

  const summary = useMemo(
    () =>
      computeProfileSummary(
        habits,
        completions,
        unlockedAchievements,
        todayStr,
        settings.weekStartsOn
      ),
    [habits, completions, unlockedAchievements, todayStr, settings.weekStartsOn]
  );

  const displayName =
    profile.displayName?.trim() || user?.displayName?.trim() || 'Local Resident';
  const rawHandle =
    profile.handle?.trim() ||
    (user?.email ? user.email.split('@')[0] : 'resident');
  const handle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
  const avatarGlyph: AvatarGlyph = profile.avatarIcon ?? 'computer';
  const featuredIds = useMemo(
    () => profile.featuredAchievementIds ?? [],
    [profile.featuredAchievementIds]
  );

  // Draft state for Edit Profile dialog
  const [draftName, setDraftName] = useState(displayName);
  const [draftHandle, setDraftHandle] = useState(handle);
  const [draftIdentity, setDraftIdentity] = useState(
    profile.identityStatement ?? ''
  );
  const [draftBio, setDraftBio] = useState(profile.bio ?? '');
  const [draftGoal, setDraftGoal] = useState(profile.seasonGoal ?? '');
  const [draftAvatar, setDraftAvatar] = useState<AvatarGlyph>(avatarGlyph);

  useEffect(() => {
    return () => {
      if (pendingCropUrl) URL.revokeObjectURL(pendingCropUrl);
    };
  }, [pendingCropUrl]);

  const closeCropDialog = () => {
    if (pendingCropUrl) URL.revokeObjectURL(pendingCropUrl);
    setPendingCropUrl(null);
  };

  const openEdit = () => {
    setDraftName(profile.displayName?.trim() || displayName);
    setDraftHandle(profile.handle?.trim() || handle);
    setDraftIdentity(profile.identityStatement ?? '');
    setDraftBio(profile.bio ?? '');
    setDraftGoal(profile.seasonGoal ?? '');
    setDraftAvatar(avatarGlyph);
    setDraftPhotoBase(profile.avatarPhotoDataUrl);
    setEditOpen(true);
  };

  const handlePhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      validateAvatarFile(file);
      if (pendingCropUrl) URL.revokeObjectURL(pendingCropUrl);
      const url = URL.createObjectURL(file);
      setPendingCropUrl(url);
    } catch (err) {
      pushToast({
        title: 'Photo failed',
        message: err instanceof Error ? err.message : 'Could not open image.',
      });
    }
  };

  const handleSaveProfile = async () => {
    const cleanHandle = draftHandle.trim();
    const candidate: UserProfile = {
      ...profile,
      displayName: draftName.trim() || undefined,
      handle: cleanHandle
        ? cleanHandle.startsWith('@')
          ? cleanHandle
          : `@${cleanHandle}`
        : undefined,
      identityStatement: draftIdentity.trim() || undefined,
      bio: draftBio.trim() || undefined,
      seasonGoal: draftGoal.trim() || undefined,
      avatarIcon: draftAvatar,
      avatarPhotoDataUrl: draftPhotoBase || undefined,
    };

    const parsed = UserProfileSchema.safeParse(candidate);
    if (!parsed.success) {
      pushToast({
        title: 'Profile check failed',
        message: parsed.error.issues[0]?.message ?? 'Check field lengths.',
      });
      return;
    }

    await saveSettings({ profile: parsed.data });
    feedbackOrchestrator.triggerStepperTick(1);
    setEditOpen(false);
    pushToast({
      title: 'Profile updated',
      message: 'resident record saved.',
    });
  };

  const handleTogglePinAchievement = async (id: string) => {
    const isPinned = featuredIds.includes(id);
    const nextIds = isPinned
      ? featuredIds.filter((x) => x !== id)
      : [...featuredIds.slice(-2), id];
    await saveSettings({
      profile: {
        ...profile,
        featuredAchievementIds: nextIds,
      },
    });
    feedbackOrchestrator.triggerStepperTick(isPinned ? 0 : 1);
  };

  const activityDates = useMemo(
    () => Array.from({ length: 91 }, (_, i) => addDays(todayStr, i - 90)),
    [todayStr]
  );

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived && !h.trashedAt && !h.deletedAt),
    [habits]
  );

  const unlockedMap = useMemo(
    () => new Map(unlockedAchievements.map((u) => [u.id, u.unlockedAt])),
    [unlockedAchievements]
  );

  const pinnedAchievements = useMemo(() => {
    const chosen = ACHIEVEMENTS.filter(
      (a) => featuredIds.includes(a.id) && unlockedMap.has(a.id)
    );
    if (chosen.length > 0) return chosen;
    return ACHIEVEMENTS.filter((a) => unlockedMap.has(a.id)).slice(0, 3);
  }, [featuredIds, unlockedMap]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      {/* Hero Resident Card */}
      <Window
        title="USER.PRO — Resident Profile"
        headerRight={
          <Button compact variant="primary" onClick={openEdit}>
            Edit
          </Button>
        }
      >
        <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
          {/* Avatar + Identity Row */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 'var(--sp-3)',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', minWidth: 0, flex: '1 1 220px' }}>
              <button
                type="button"
                onClick={openEdit}
                aria-label="Change profile avatar"
                className="ui-window"
                style={{
                  width: 54,
                  height: 54,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  cursor: 'pointer',
                  padding: 0,
                  overflow: 'hidden',
                }}
              >
                {profile.avatarPhotoDataUrl ? (
                  <img
                    src={profile.avatarPhotoDataUrl}
                    alt={displayName}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                      imageRendering: 'auto',
                    }}
                  />
                ) : (
                  <PixelIcon name={avatarGlyph} size={32} />
                )}
              </button>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)' }}>
                    {displayName}
                  </span>
                  <Badge tone="accent">
                    LV {summary.level} · {summary.rankCode} {summary.rankTitle}
                  </Badge>
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--fs-xs)',
                    color: 'var(--text-muted)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 'var(--sp-2)',
                    marginTop: 2,
                  }}
                >
                  <span>{handle}</span>
                  <span>·</span>
                  <span>
                    {user?.isPreview
                      ? 'Local Offline Terminal'
                      : `${user?.email ?? 'Signed in'} (${syncState})`}
                  </span>
                  <span>·</span>
                  <span>since {summary.memberSince}</span>
                </div>
              </div>
            </div>

            {/* Companion Pulse Strip */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--sp-2)',
                background: 'var(--bg-well)',
                boxShadow: 'var(--elev-sunken)',
                padding: 'var(--sp-2) var(--sp-3)',
                flex: '1 1 210px',
              }}
            >
              <PixelRing percent={summary.rate7d} size={46} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', fontWeight: 700 }}>
                  7D SIGNAL · {summary.companion.label}
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                  {summary.companion.line}
                </div>
              </div>
            </div>
          </div>

          {/* Identity Statement + Bio (Atoms-inspired) */}
          <div
            style={{
              background: 'var(--bg-well)',
              boxShadow: 'var(--elev-sunken)',
              padding: 'var(--sp-2) var(--sp-3)',
              display: 'grid',
              gap: 4,
            }}
          >
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
              IDENTITY STATEMENT
            </div>
            <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-md)', fontWeight: 700 }}>
              {profile.identityStatement
                ? `I am someone who ${profile.identityStatement.replace(/^i am someone who\s+/i, '')}`
                : 'No identity statement set yet — tap Edit to define who your routines reinforce.'}
            </div>
            {profile.bio && (
              <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)' }}>
                {profile.bio}
              </div>
            )}
          </div>

          {/* XP Level Bar */}
          <div style={{ display: 'grid', gap: 'var(--sp-1)' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 'var(--sp-1)',
                fontFamily: 'var(--font-mono)',
                fontSize: 'var(--fs-xs)',
                fontWeight: 700,
              }}
            >
              <span>
                LEVEL {summary.level} · {summary.totalXp} TOTAL XP
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                {summary.xpIntoLevel} / {summary.xpForNextLevel} XP to LV {summary.level + 1}
              </span>
            </div>
            <ProgressBar
              value={summary.levelProgressPct}
              max={100}
              segments={20}
              label={`Level ${summary.level} progress`}
            />
          </div>

          {/* Quick Profile Actions */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)' }}>
            <Button compact variant="primary" onClick={openEdit}>
              Edit Identity
            </Button>
            <Button
              compact
              onClick={() => {
                exportProfileCardPNG({
                  displayName,
                  handle,
                  identityStatement: profile.identityStatement ?? '',
                  todayStr,
                  summary,
                  avatarImageUrl: profile.avatarPhotoDataUrl,
                });
                pushToast({
                  title: 'Card exported',
                  message: `saved habitat-profile-${todayStr}.png`,
                });
              }}
            >
              Share Card (PNG)
            </Button>
            <Button compact onClick={() => navigate('/achievements')}>
              Badges ({unlockedAchievements.length}/{ACHIEVEMENTS.length})
            </Button>
            <Button compact onClick={() => navigate('/settings')}>
              Control Panel
            </Button>
          </div>
        </div>
      </Window>

      {/* Navigation Tabs */}
      <Tabs
        ariaLabel="Profile sections"
        items={[
          { id: 'overview', label: 'Overview' },
          { id: 'social', label: 'Friends & Leagues' },
          { id: 'pillars', label: 'Pillars & Feed' },
          { id: 'trophies', label: 'Trophy Showcase' },
        ]}
        activeId={tab}
        onChange={setTab}
      />

      {tab === 'social' && (
        <FriendsLeaguesTab
          todayStr={todayStr}
          userDisplayName={displayName}
          userHandle={handle}
          userAvatarIcon={avatarGlyph}
          userAvatarPhotoUrl={profile.avatarPhotoDataUrl}
          userBestStreak={summary.currentBestStreak}
          userCheckedInToday={activeHabits.some(
            (h) => completions[`${h.id}_${todayStr}`]?.status === 'completed'
          )}
          initialInviteCode={activeInviteCode}
          onConsumeInvite={() => {
            clearPendingInviteCode();
            setActiveInviteCode(null);
            if (searchParams.has('invite')) {
              const next = new URLSearchParams(searchParams);
              next.delete('invite');
              setSearchParams(next, { replace: true });
            }
          }}
        />
      )}

      {tab === 'overview' && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 155px), 1fr))',
              gap: 'var(--sp-3)',
            }}
          >
            <Window title="All-Time Logs">
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-2xl)' }}>
                <RollingNumber value={summary.totalCompletions} />
              </div>
            </Window>
            <Window title="Best Streak">
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-2xl)' }}>
                <RollingNumber value={summary.bestAllTimeStreak} suffix="d" />
              </div>
            </Window>
            <Window title="Avg Strength">
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-2xl)' }}>
                <RollingNumber value={summary.avgStrength} suffix="%" />
              </div>
            </Window>
            <Window title="30D Rate">
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-2xl)' }}>
                <RollingNumber value={summary.rate30d} suffix="%" />
              </div>
            </Window>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
              gap: 'var(--sp-3)',
              alignItems: 'start',
            }}
          >
            <Window title="Personal Records & Resilience">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
                <ListRow
                  title="Active Streak Leader"
                  subtitle={summary.bestStreakHabitName ?? 'No active routine yet'}
                  trailing={<Badge tone="accent">{summary.currentBestStreak}d live</Badge>}
                />
                <ListRow
                  title="Perfect Days (30D)"
                  subtitle="days with 100% scheduled check-ins cleared"
                  trailing={<Badge>{summary.perfectDays30d}d</Badge>}
                />
                <ListRow
                  title="Elastic Mastery"
                  subtitle="elite stretch goals vs low-energy mini saves"
                  trailing={
                    <div style={{ display: 'flex', gap: 'var(--sp-1)' }}>
                      <Badge tone="accent">{summary.eliteCount} elite</Badge>
                      <Badge>{summary.miniSavesCount} mini</Badge>
                    </div>
                  }
                />
              </div>
            </Window>

            <Window
              title="Current Season Focus"
              headerRight={
                <Button compact onClick={openEdit}>
                  Update
                </Button>
              }
            >
              <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
                <div
                  style={{
                    background: 'var(--bg-well)',
                    boxShadow: 'var(--elev-sunken)',
                    padding: 'var(--sp-3)',
                    fontFamily: 'var(--font-ui)',
                    fontSize: 'var(--fs-sm)',
                  }}
                >
                  {profile.seasonGoal
                    ? profile.seasonGoal
                    : 'No season goal set. Pin a clear multi-week intention here to keep daily habits anchored.'}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                  <span>Active routines: {summary.activeHabitsCount}</span>
                  <span>Trophies: {unlockedAchievements.length}/{ACHIEVEMENTS.length}</span>
                </div>
              </div>
            </Window>
          </div>

          <Window
            title="13-Week Activity Pulse (tap a day to inspect)"
            headerRight={
              <Button compact onClick={() => navigate('/calendar')}>
                Calendar
              </Button>
            }
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(13, minmax(0, 1fr))', gap: 3 }}>
              {activityDates.map((d, idx) => {
                let level: HeatmapLevel = 'untracked';
                let label = `${d}: untracked`;
                if (d >= summary.memberSince) {
                  const sched = activeHabits.filter((h) => isHabitScheduledOnDate(h, d));
                  if (sched.length === 0) {
                    level = 0;
                    label = `${d}: no scheduled routines`;
                  } else {
                    const done = sched.filter((h) => completions[`${h.id}_${d}`]?.status === 'completed').length;
                    const r = done / sched.length;
                    level = r === 0 ? 0 : r < 0.35 ? 1 : r < 0.7 ? 2 : r < 1 ? 3 : 4;
                    label = `${d}: ${done}/${sched.length}`;
                  }
                }
                const delaySec = computeStaggerDelayMs(Math.floor(idx / 7), 13, 200) / 1000;
                return (
                  <m.div
                    key={d}
                    initial={settings.reduceMotion ? { opacity: 0.6 } : { opacity: 0, scale: 0.82 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.12, delay: delaySec }}
                  >
                    <HeatmapCell
                      level={level}
                      label={label}
                      defrag={defrag}
                      onClick={() => navigate('/calendar')}
                    />
                  </m.div>
                );
              })}
            </div>
          </Window>
        </>
      )}

      {tab === 'pillars' && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
            gap: 'var(--sp-3)',
            alignItems: 'start',
          }}
        >
          <Window
            title="Life Pillars & Attributes"
            headerRight={
              <Button compact onClick={() => navigate('/habits')}>
                Library
              </Button>
            }
          >
            {summary.pillars.length === 0 ? (
              <EmptyState
                scene="corridor"
                theme={settings.theme}
                title="no attribute pillars yet."
                body="create habits with categories to build your character stats."
                actionLabel="Create Habit"
                onAction={() => navigate('/habits/new')}
              />
            ) : (
              <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
                {summary.pillars.map((p) => (
                  <div key={p.category} style={{ display: 'grid', gap: 4 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 'var(--sp-2)',
                        flexWrap: 'wrap',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 'var(--fs-xs)',
                      }}
                    >
                      <span style={{ fontWeight: 700 }}>
                        {p.category} ({p.habitCount})
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        STR {p.avgStrength}% · {p.totalCompletions} logs · {p.xp} XP
                      </span>
                    </div>
                    <ProgressBar
                      value={Math.max(p.sharePct, p.avgStrength > 0 ? 6 : 0)}
                      max={100}
                      segments={14}
                      label={`${p.category} pillar`}
                    />
                  </div>
                ))}
              </div>
            )}
          </Window>

          <Window title="Recent Signal Log">
            {summary.recentFeed.length === 0 ? (
              <EmptyState
                scene="exit"
                theme={settings.theme}
                title="the log is quiet."
                body="complete or log a habit today to start recording your signal history."
                actionLabel="Open Today"
                onAction={() => navigate('/')}
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
                {summary.recentFeed.map((item) => (
                  <ListRow
                    key={item.id}
                    title={item.title}
                    subtitle={item.detail}
                    trailing={
                      item.xp > 0 ? (
                        <Badge tone="accent">+{item.xp} XP</Badge>
                      ) : (
                        <Badge>SKIP</Badge>
                      )
                    }
                  />
                ))}
              </div>
            )}
          </Window>
        </div>
      )}

      {tab === 'trophies' && (
        <>
          <Window
            title="Pinned Showcase (max 3 featured)"
            headerRight={
              <Button compact onClick={() => navigate('/achievements')}>
                Full Trophy Case
              </Button>
            }
          >
            {pinnedAchievements.length === 0 ? (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                Unlock achievements via daily check-ins, then pin your favorites here.
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
                  gap: 'var(--sp-2)',
                }}
              >
                {pinnedAchievements.map((def) => (
                  <div
                    key={def.id}
                    className="ui-window"
                    style={{ padding: 'var(--sp-2)', gap: 'var(--sp-1)' }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <PixelIcon name={def.icon} size={24} />
                      <Badge tone="success">Featured</Badge>
                    </div>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-md)' }}>
                      {def.title}
                    </div>
                    <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                      {def.description}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Window>

          <Window title={`All Badges (${unlockedAchievements.length}/${ACHIEVEMENTS.length})`}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
              {ACHIEVEMENTS.map((def) => {
                const isUnlocked = unlockedMap.has(def.id);
                const isPinned = featuredIds.includes(def.id);
                return (
                  <ListRow
                    key={def.id}
                    leading={<PixelIcon name={def.icon} size={24} />}
                    title={def.title}
                    subtitle={isUnlocked ? def.description : `Locked — ${def.requirementText}`}
                    trailing={
                      isUnlocked ? (
                        <Button
                          compact
                          variant={isPinned ? 'primary' : 'secondary'}
                          onClick={() => void handleTogglePinAchievement(def.id)}
                        >
                          {isPinned ? 'Pinned' : 'Pin'}
                        </Button>
                      ) : (
                        <Badge>Locked</Badge>
                      )
                    }
                  />
                );
              })}
            </div>
          </Window>
        </>
      )}

      <Dialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Resident Profile"
        footer={
          <>
            <Button onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleSaveProfile()}>
              Save Profile
            </Button>
          </>
        }
      >
        <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
          {/* Profile Photo Upload + Crop */}
          <div style={{ display: 'grid', gap: 'var(--sp-1)' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
              Profile Photo
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
              <div
                className="ui-window"
                style={{
                  width: 48,
                  height: 48,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                {draftPhotoBase ? (
                  <img
                    src={draftPhotoBase}
                    alt="Avatar preview"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                      imageRendering: 'auto',
                    }}
                  />
                ) : (
                  <PixelIcon name={draftAvatar} size={32} />
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                aria-label="Upload profile photo"
                onChange={handlePhotoSelected}
                style={{ display: 'none' }}
              />
              <Button
                compact
                onClick={() => fileInputRef.current?.click()}
              >
                Upload Photo
              </Button>
              {draftPhotoBase && (
                <Button
                  compact
                  variant="danger"
                  onClick={() => setDraftPhotoBase(undefined)}
                >
                  Remove Photo
                </Button>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gap: 'var(--sp-1)' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
              Fallback Avatar Glyph
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
              {AVATAR_CHOICES.map((ch) => (
                <TagChip
                  key={ch.glyph}
                  label={ch.label}
                  selected={draftAvatar === ch.glyph}
                  onClick={() => setDraftAvatar(ch.glyph)}
                />
              ))}
            </div>
          </div>

          <TextField
            label="Display Name"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            placeholder="Your name"
          />
          <TextField
            label="Handle"
            value={draftHandle}
            onChange={(e) => setDraftHandle(e.target.value)}
            placeholder="@resident"
          />
          <TextField
            label="Identity Statement (I am someone who...)"
            value={draftIdentity}
            onChange={(e) => setDraftIdentity(e.target.value)}
            placeholder="reads 10 pages before screens each morning"
          />
          <TextField
            label="Bio / Note"
            value={draftBio}
            onChange={(e) => setDraftBio(e.target.value)}
            placeholder="Short line about what matters right now"
          />
          <TextField
            label="Season Goal"
            value={draftGoal}
            onChange={(e) => setDraftGoal(e.target.value)}
            placeholder="Stay consistent through exams with mini tiers"
          />
        </div>
      </Dialog>

      <AvatarCropDialog
        open={Boolean(pendingCropUrl)}
        imageSrc={pendingCropUrl}
        onCancel={closeCropDialog}
        onApply={(croppedDataUrl) => {
          setDraftPhotoBase(croppedDataUrl);
          feedbackOrchestrator.triggerStepperTick(1);
          closeCropDialog();
        }}
      />
    </div>
  );
};
