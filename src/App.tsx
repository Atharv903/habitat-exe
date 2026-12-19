import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { isLcdTheme } from './types/habitat';
import { useHabitatStore } from './store/useHabitatStore';
import {
  isFirebaseConfigured,
  resolveAuthRedirectResult,
  signOutFirebase,
  subscribeToAuthState,
} from './lib/firebase';
import {
  saveCompletion,
  saveHabit,
  saveSettings,
  saveUnlockedAchievement,
  startUserSync,
} from './lib/sync';
import { filterBinHabits } from './lib/recycleBin';
import { BsodErrorBoundary } from './components/shell/BsodErrorBoundary';
import { MotionProvider } from './shared/motion/MotionProvider';
import { StartMenuV2 } from './components/shell/StartMenuV2';
import { TaskbarV2 } from './components/shell/TaskbarV2';
import { RunPalette } from './components/shell/RunPalette';
import { Screensaver } from './components/shell/Screensaver';
import { TipOfDayDialog } from './components/shell/TipOfDayDialog';
import { PermissionsPrompt } from './components/shell/PermissionsPrompt';
import { UpdatePrompt } from './components/shell/UpdatePrompt';
import { evaluateNewlyUnlocked } from './lib/achievements';
import {
  flushPendingNotificationActions,
  scheduleSnoozeReminder,
  startReminderEngine,
  syncNativeHabitReminders,
} from './lib/notifications';
import {
  drainOriginIslandPendingActions,
  registerOriginIslandActionListener,
  syncOriginIslandState,
  triggerOriginIslandReminder,
} from './lib/originIsland';
import {
  cancelScheduledWidgetSync,
  drainPendingWidgetActions,
  registerWidgetDeepLinkListener,
  registerWidgetResumeListener,
  scheduleWidgetSnapshotSync,
} from './lib/widgets';
import { Dialog } from './components/retro/Dialog';
import { RetroButton } from './components/retro/RetroButton';
import { LoadingDialog } from './components/retro/LoadingDialog';
import { BalloonToastStack } from './components/retro/BalloonToast';
import { Taskbar } from './components/retro/Taskbar';
import { StartMenu } from './components/retro/StartMenu';
import { LoginDialog } from './screens/LoginDialog';
import { OnboardingWizard } from './screens/OnboardingWizard';
import { TodayScreenV2 } from './screens/TodayScreenV2';
import { BootScreen } from './screens/BootScreen';
import { LiminalBackdrop } from './components/liminal/LiminalBackdrop';
import { OpticsRoot } from './components/optics/OpticsRoot';
import { AmberStatusBar } from './components/amber/AmberStatusBar';
import { AmberSoftkeyBar } from './components/amber/AmberSoftkeyBar';
import {
  AmberMessagesScreen,
  AmberPhoneMenu,
} from './components/amber/AmberPhoneMenu';
import { getEffectiveDate, getWeekStart } from './lib/dates';
import {
  extractInviteCode,
  readPendingInviteCode,
  savePendingInviteCode,
} from './lib/socialInvite';
import { isHabitScheduledOnDate } from './lib/streaks';
import { getTimeMood } from './lib/ambientCopy';
import {
  applyLightModelToRoot,
  computeGlobalLightModel,
} from './lib/lightModel';
import { GlitchScheduler } from './lib/glitch/glitchScheduler';
import { soundEngine } from './lib/audio/SoundEngine';
import { installGlobalSoundDelegation } from './lib/audio/useSound';
import type { AchievementDefinition, Habit } from './types/habitat';

const HabitFormScreen = lazy(() =>
  import('./screens/HabitFormScreen').then((m) => ({ default: m.HabitFormScreen }))
);
const HabitDetailScreen = lazy(() =>
  import('./screens/HabitDetailScreen').then((m) => ({ default: m.HabitDetailScreen }))
);
const SoundLabScreen = lazy(() =>
  import('./screens/SoundLabScreen').then((m) => ({ default: m.SoundLabScreen }))
);
const UiKitScreen = lazy(() =>
  import('./screens/UiKitScreen').then((m) => ({ default: m.UiKitScreen }))
);
const RecycleBinScreen = lazy(() =>
  import('./screens/RecycleBinScreen').then((m) => ({ default: m.RecycleBinScreen }))
);
const NotepadScreen = lazy(() =>
  import('./screens/NotepadScreen').then((m) => ({ default: m.NotepadScreen }))
);
const AllHabitsScreenV2 = lazy(() =>
  import('./screens/AllHabitsScreenV2').then((m) => ({ default: m.AllHabitsScreenV2 }))
);
const HabitWizardScreen = lazy(() =>
  import('./screens/HabitWizardScreen').then((m) => ({ default: m.HabitWizardScreen }))
);
const CalendarScreenV2 = lazy(() =>
  import('./screens/CalendarScreenV2').then((m) => ({ default: m.CalendarScreenV2 }))
);
const InsightsScreenV2 = lazy(() =>
  import('./screens/InsightsScreenV2').then((m) => ({ default: m.InsightsScreenV2 }))
);
const AchievementsScreenV2 = lazy(() =>
  import('./screens/AchievementsScreenV2').then((m) => ({ default: m.AchievementsScreenV2 }))
);
const WeeklyReviewScreenV2 = lazy(() =>
  import('./screens/WeeklyReviewScreenV2').then((m) => ({ default: m.WeeklyReviewScreenV2 }))
);
const SettingsScreenV2 = lazy(() =>
  import('./screens/SettingsScreenV2').then((m) => ({ default: m.SettingsScreenV2 }))
);
const MotionLabScreen = lazy(() =>
  import('./screens/MotionLabScreen').then((m) => ({ default: m.MotionLabScreen }))
);
const ProfileScreen = lazy(() =>
  import('./screens/ProfileScreen').then((m) => ({ default: m.ProfileScreen }))
);

const PREVIEW_SESSION_KEY = 'habitat_exe_preview_session';
const BOOT_SHOWN_KEY = 'habitat_boot_shown_v1';
const UI_OVERRIDE_KEY = 'habitat_ui_override_v1';
const UI_LOCAL_PREF_KEY = 'habitat_ui_v2_pref_v1';

const InviteRouteRedirect: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const normalized = code ? extractInviteCode(code) : null;
  if (normalized) {
    savePendingInviteCode(normalized);
    return <Navigate to={`/profile?tab=social&invite=${normalized}`} replace />;
  }
  return <Navigate to="/profile?tab=social" replace />;
};

const HabitDeepLinkRedirect: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={id ? `/habits/${id}` : '/'} replace />;
};

function resolveUiV2(_flag?: boolean): boolean {
  try {
    sessionStorage.removeItem(UI_OVERRIDE_KEY);
    const param = new URLSearchParams(window.location.search).get('ui');
    if (param === 'v1') return false;
    if (param === 'v2') {
      localStorage.setItem(UI_LOCAL_PREF_KEY, '1');
      return true;
    }
    if (localStorage.getItem(UI_LOCAL_PREF_KEY) === '0') return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

const AppShell: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    user,
    authReady,
    initialSyncReady,
    habits,
    completions,
    unlockedAchievements,
    inboxMessages,
    activeTimerCount,
    openDialogCount,
    settings,
    syncState,
    lastSyncError,
    syncReport,
    swUpdateAction,
    toasts,
    setUser,
    setAuthReady,
    addInboxMessage,
    resetData,
    dismissToast,
    pushToast,
  } = useHabitatStore();
  const [nowClock, setNowClock] = useState<number>(() => Date.now());
  const [startOpen, setStartOpen] = useState(false);
  const [runOpen, setRunOpen] = useState(false);
  const [tipOpen, setTipOpen] = useState(() => Boolean(settings.showTipOfDay));
  const [aboutOpen, setAboutOpen] = useState(false);
  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  const [unlockedDialog, setUnlockedDialog] =
    useState<AchievementDefinition | null>(null);
  const [dueReminderHabit, setDueReminderHabit] = useState<Habit | null>(null);
  const [idleDimLevel, setIdleDimLevel] = useState<0 | 25 | 45>(0);
  const [cosmeticHiccup, setCosmeticHiccup] = useState(false);
  const [rollingBarActive, setRollingBarActive] = useState(false);
  const screenSurfaceRef = React.useRef<HTMLDivElement>(null);
  const lastInteractionMsRef = React.useRef<number>(Date.now());
  const lastHabitCompleteMsRef = React.useRef<number>(0);
  const [booting, setBooting] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(BOOT_SHOWN_KEY) !== '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const refreshClock = () => setNowClock(Date.now());
    const id = window.setInterval(refreshClock, 30_000);
    window.addEventListener('focus', refreshClock);
    document.addEventListener('visibilitychange', refreshClock);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', refreshClock);
      document.removeEventListener('visibilitychange', refreshClock);
    };
  }, []);

  useEffect(() => {
    return installGlobalSoundDelegation();
  }, []);

  useEffect(() => {
    soundEngine.updateSettings({
      theme: settings.theme,
      soundEnabled: settings.soundEnabled,
      masterVolume: settings.masterVolume,
      uiVolume: settings.uiVolume,
      feedbackVolume: settings.feedbackVolume,
      ambienceVolume: settings.ambienceVolume,
      ambienceEnabled: settings.ambienceEnabled,
      hapticsEnabled: settings.hapticsEnabled,
      reduceAudioIntensity: settings.reduceAudioIntensity,
    });
  }, [
    settings.ambienceEnabled,
    settings.ambienceVolume,
    settings.feedbackVolume,
    settings.hapticsEnabled,
    settings.masterVolume,
    settings.reduceAudioIntensity,
    settings.soundEnabled,
    settings.theme,
    settings.uiVolume,
  ]);

  useEffect(() => {
    const markTap = () => {
      lastInteractionMsRef.current = Date.now();
    };
    window.addEventListener('pointerdown', markTap, { passive: true });
    window.addEventListener('keydown', markTap, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', markTap);
      window.removeEventListener('keydown', markTap);
    };
  }, []);

  // Glitch Engine ("Very Light") scheduler
  useEffect(() => {
    const el = screenSurfaceRef.current;
    if (!el || !user) return;
    const scheduler = new GlitchScheduler();
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    scheduler.start(el, {
      getGateContext: () => {
        const s = useHabitatStore.getState();
        const activeEl = document.activeElement as HTMLElement | null;
        const activeTag = activeEl?.tagName ?? '';
        const inputType =
          activeTag === 'INPUT'
            ? ((activeEl as HTMLInputElement).type || 'text').toLowerCase()
            : '';
        const isTextInputType =
          inputType === 'text' ||
          inputType === 'search' ||
          inputType === 'email' ||
          inputType === 'password' ||
          inputType === 'url' ||
          inputType === 'tel' ||
          inputType === 'number';
        const isInputFocused =
          activeTag === 'TEXTAREA' ||
          Boolean(activeEl?.isContentEditable) ||
          isTextInputType;
        return {
          intensity: s.settings.glitchIntensity,
          enabledByFlag: s.settings.featureFlags.glitchEngine,
          cleanMode: s.settings.cleanMode,
          reduceMotion: s.settings.reduceMotion,
          prefersReducedMotion: Boolean(prefersReduced),
          isInputFocused,
          activeTimerCount: s.activeTimerCount,
          openDialogCount: s.openDialogCount,
          lastInteractionMs: lastInteractionMsRef.current,
          lastHabitCompleteMs: lastHabitCompleteMsRef.current,
        };
      },
      getTheme: () => useHabitatStore.getState().settings.theme,
      isOnlineSynced: () => useHabitatStore.getState().syncState === 'synced',
      onStatusHiccup: (active) => setCosmeticHiccup(active),
      onRollingBar: (active) => setRollingBarActive(active),
      onSoundTie: (kind) => {
        if (kind === 'backlight_dip') {
          soundEngine.play('glitch_relay', { skipHaptic: true });
        } else if (kind === 'status_hiccup') {
          soundEngine.briefAmbienceDropout(220);
        }
      },
    });

    return () => scheduler.stop();
  }, [
    user,
    booting,
    authReady,
    initialSyncReady,
    settings.onboardingCompleted,
    settings.glitchIntensity,
    settings.cleanMode,
    settings.reduceMotion,
    settings.featureFlags.glitchEngine,
  ]);

  // Idle dimming (20s -> -25%, 60s -> -45%, disabled during timers/dialogs/clean mode)
  useEffect(() => {
    const canDim =
      isLcdTheme(settings.theme) &&
      settings.idleDimmingEnabled &&
      !settings.cleanMode &&
      !settings.reduceMotion &&
      activeTimerCount === 0 &&
      openDialogCount === 0;

    if (!canDim) {
      setIdleDimLevel(0);
      return;
    }

    let t20 = 0;
    let t60 = 0;
    const arm = () => {
      setIdleDimLevel(0);
      window.clearTimeout(t20);
      window.clearTimeout(t60);
      t20 = window.setTimeout(() => setIdleDimLevel(25), 20_000);
      t60 = window.setTimeout(() => setIdleDimLevel(45), 60_000);
    };
    arm();
    window.addEventListener('pointerdown', arm, { passive: true });
    window.addEventListener('keydown', arm, { passive: true });
    return () => {
      window.clearTimeout(t20);
      window.clearTimeout(t60);
      window.removeEventListener('pointerdown', arm);
      window.removeEventListener('keydown', arm);
    };
  }, [
    activeTimerCount,
    openDialogCount,
    settings.cleanMode,
    settings.idleDimmingEnabled,
    settings.reduceMotion,
    settings.theme,
  ]);

  useEffect(() => {
    const syncLight = () => {
      const effectiveAtmosphere = settings.cleanMode
        ? 0
        : settings.atmosphereIntensity;
      const snap = computeGlobalLightModel(new Date(), effectiveAtmosphere);
      applyLightModelToRoot(snap, effectiveAtmosphere);
    };
    syncLight();
    const timer = window.setInterval(syncLight, 8000);
    return () => window.clearInterval(timer);
  }, [settings.atmosphereIntensity, settings.cleanMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setRunOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const fxActive = Boolean(user) && !settings.cleanMode;
    const uiV2Active = resolveUiV2(settings.featureFlags.uiV2);
    root.setAttribute('data-ui-v2', uiV2Active ? 'on' : 'off');
    root.setAttribute('data-density', settings.density ?? 'comfortable');
    root.setAttribute('data-handedness', settings.leftHandedMode ? 'left' : 'right');
    root.setAttribute('data-theme', settings.theme);
    root.setAttribute(
      'data-crt',
      fxActive && settings.crtEnabled ? 'on' : 'off'
    );
    root.setAttribute('data-grain', 'off');
    root.setAttribute(
      'data-bloom',
      fxActive && settings.bloomEnabled ? 'on' : 'off'
    );
    root.setAttribute(
      'data-hotspot',
      fxActive && settings.hotspotEnabled ? 'on' : 'off'
    );
    root.setAttribute(
      'data-reduce-motion',
      settings.reduceMotion ? 'on' : 'off'
    );
    root.setAttribute('data-time-mood', getTimeMood());
  }, [
    settings.atmosphereIntensity,
    settings.bloomEnabled,
    settings.cleanMode,
    settings.crtEnabled,
    settings.density,
    settings.featureFlags.uiV2,
    settings.grainEnabled,
    settings.hotspotEnabled,
    settings.leftHandedMode,
    settings.reduceMotion,
    settings.theme,
    user,
  ]);

  useEffect(() => {
    let active = true;

    if (
      import.meta.env.DEV &&
      typeof window !== 'undefined' &&
      (window.location.search.includes('devPreview=1') ||
        sessionStorage.getItem('habitat_dev_preview') === '1')
    ) {
      try {
        sessionStorage.setItem('habitat_dev_preview', '1');
      } catch {
        // Ignore
      }
      setUser({
        uid: 'local-preview',
        email: 'dev@habitat.local',
        displayName: 'Dev Verifier',
        isPreview: true,
      });
      setAuthReady(true);
      return () => {
        active = false;
      };
    }

    if (!isFirebaseConfigured()) {
      try {
        if (localStorage.getItem(PREVIEW_SESSION_KEY) === '1') {
          setUser({
            uid: 'local-preview',
            email: 'visitor@habitat.local',
            displayName: 'Local Visitor',
            isPreview: true,
          });
        }
      } catch {
        // Ignore storage errors
      }
      setAuthReady(true);
      return () => {
        active = false;
      };
    }

    let unsubAuth: (() => void) | null = null;

    // Resolve any pending OAuth redirect BEFORE marking authReady so mobile
    // redirect logins never flash or bounce back to LoginDialog.
    resolveAuthRedirectResult()
      .then((redirectUser) => {
        if (!active) return;
        if (redirectUser) {
          setUser({
            uid: redirectUser.uid,
            email: redirectUser.email,
            displayName: redirectUser.displayName,
            providerId: redirectUser.providerData?.[0]?.providerId ?? 'google.com',
            isPreview: false,
          });
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Redirect sign-in failed.';
        pushToast({ title: 'Auth Notice', message: msg, kind: 'error' });
      })
      .finally(() => {
        if (!active) return;
        unsubAuth = subscribeToAuthState((fbUser) => {
          if (!active) return;
          if (fbUser) {
            try {
              localStorage.removeItem(PREVIEW_SESSION_KEY);
            } catch {
              // Ignore storage errors
            }
            setUser({
              uid: fbUser.uid,
              email: fbUser.email,
              displayName: fbUser.displayName,
              providerId: fbUser.providerData?.[0]?.providerId ?? 'google.com',
              isPreview: false,
            });
          } else {
            let keepPreview = false;
            try {
              keepPreview = localStorage.getItem(PREVIEW_SESSION_KEY) === '1';
            } catch {
              // Ignore storage errors
            }
            if (keepPreview) {
              setUser({
                uid: 'local-preview',
                email: 'visitor@habitat.local',
                displayName: 'Local Visitor',
                isPreview: true,
              });
            } else {
              setUser(null);
              resetData();
            }
          }
          setAuthReady(true);
        });
      });

    return () => {
      active = false;
      unsubAuth?.();
    };
  }, [pushToast, resetData, setAuthReady, setUser]);

  const userUid = user?.uid ?? null;
  const userIsPreview = Boolean(user?.isPreview);

  useEffect(() => {
    if (!userUid) return;
    const stopSync = startUserSync(userUid, userIsPreview);
    return () => stopSync();
  }, [userUid, userIsPreview]);

  // Re-sync native Android offline reminders whenever habits change
  useEffect(() => {
    if (!userUid) return;
    void syncNativeHabitReminders(habits);
  }, [userUid, habits]);

  // Register Android 16 Origin Island action listener & keep live status synced
  useEffect(() => {
    registerOriginIslandActionListener();
    registerWidgetResumeListener();
  }, []);

  useEffect(() => {
    registerWidgetDeepLinkListener((path) => navigate(path));
  }, [navigate]);

  useEffect(() => {
    scheduleWidgetSnapshotSync();
    return () => cancelScheduledWidgetSync();
  }, [
    authReady,
    userUid,
    initialSyncReady,
    habits,
    completions,
    settings.theme,
    settings.rolloverHour,
    settings.weekStartsOn,
    settings.hapticsEnabled,
    syncState,
    lastSyncError,
  ]);

  useEffect(() => {
    if (!userUid || !initialSyncReady) return;
    void drainOriginIslandPendingActions();
    void drainPendingWidgetActions();
    void flushPendingNotificationActions();
    void syncOriginIslandState(habits, completions, settings);
  }, [userUid, initialSyncReady, habits, completions, settings]);

  // Subtle room-tone shift when moving through doorways / routes
  useEffect(() => {
    soundEngine.shiftRoomTone(location.pathname);
  }, [location.pathname]);

  // Capture invite links (/invite/HAB-... or ?invite=...) even before login/onboarding
  useEffect(() => {
    const searchCode = new URLSearchParams(location.search).get('invite') ?? '';
    const pathCode = location.pathname.startsWith('/invite/')
      ? location.pathname.slice('/invite/'.length)
      : '';
    const found = extractInviteCode(searchCode) ?? extractInviteCode(pathCode);
    if (found) {
      savePendingInviteCode(found);
    }
  }, [location.pathname, location.search]);

  // Redirect once signed-in + synced user lands with a pending invite
  useEffect(() => {
    if (
      !user ||
      user.isPreview ||
      !initialSyncReady ||
      (!settings.onboardingCompleted && habits.length === 0)
    ) {
      return;
    }
    const pending = readPendingInviteCode();
    if (pending && location.pathname !== '/profile') {
      navigate(`/profile?tab=social&invite=${pending}`, { replace: true });
    }
  }, [
    habits.length,
    initialSyncReady,
    location.pathname,
    navigate,
    settings.onboardingCompleted,
    user,
  ]);

  // Background publish of verified social graph node (weekly XP, streak, handle, invite)
  useEffect(() => {
    if (!user || user.isPreview || !initialSyncReady) return;
    const timer = window.setTimeout(() => {
      void Promise.all([
        import('./lib/socialGraph'),
        import('./lib/socialLeagues'),
        import('./lib/streaks'),
      ])
        .then(([graphMod, leaguesMod, streaksMod]) => {
          const s = useHabitatStore.getState();
          const curUser = s.user;
          if (!curUser || curUser.isPreview || !s.initialSyncReady) return;
          const curSettings = s.settings;
          const today = getEffectiveDate(new Date(), curSettings.rolloverHour);
          const weekKey = getWeekStart(today, curSettings.weekStartsOn);
          const active = s.habits.filter((h) => !h.archived && !h.trashedAt);
          let bestStreak = 0;
          let checkedToday = false;
          for (const h of active) {
            const st = streaksMod.computeHabitStats(
              h,
              s.completions,
              today,
              curSettings.weekStartsOn
            );
            if (st.currentStreak > bestStreak) bestStreak = st.currentStreak;
            if (s.completions[`${h.id}_${today}`]?.status === 'completed') {
              checkedToday = true;
            }
          }
          const prof = curSettings.profile ?? {};
          const displayName =
            prof.displayName?.trim() || curUser.displayName?.trim() || 'Resident';
          const handle =
            prof.handle?.trim() ||
            (curUser.email ? curUser.email.split('@')[0] : 'resident');
          const bonusXp = curSettings.social?.questBonusXp ?? 0;
          return graphMod.publishMySocialProfile({
            uid: curUser.uid,
            displayName,
            handle,
            avatarIcon: prof.avatarIcon ?? 'computer',
            avatarPhotoDataUrl: prof.avatarPhotoDataUrl,
            weeklyXp: leaguesMod.computeUserWeeklyXp(
              s.completions,
              weekKey,
              today,
              bonusXp
            ),
            weeklyCheckIns: leaguesMod.computeUserWeeklyCheckIns(
              s.completions,
              weekKey,
              today
            ),
            currentStreak: bestStreak,
            lastCheckInDate: checkedToday ? today : undefined,
            leagueTier: curSettings.social?.leagueTier ?? 'bronze',
            weekKey,
          });
        })
        .catch(() => {});
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [
    completions,
    habits,
    initialSyncReady,
    settings.profile,
    settings.rolloverHour,
    settings.social?.leagueTier,
    settings.social?.questBonusXp,
    settings.weekStartsOn,
    user,
  ]);

  useEffect(() => {
    if (!user) return;
    const stopReminders = startReminderEngine(
      () => useHabitatStore.getState().habits,
      (habit) => {
        addInboxMessage({
          sender: 'HABITAT',
          subject: 'reminder',
          body: `scheduled: ${habit.name.toLowerCase()}.`,
          kind: 'reminder',
        });
        const stNow = useHabitatStore.getState();
        const todayKey = getEffectiveDate(new Date(), stNow.settings.rolloverHour);
        void triggerOriginIslandReminder(
          habit,
          stNow.completions[`${habit.id}_${todayKey}`],
          stNow.settings
        );
        if (isLcdTheme(settings.theme)) {
          if (Math.random() < 0.25) {
            soundEngine.play('amber_gsm_buzz', { skipHaptic: true });
            window.setTimeout(() => soundEngine.play('amber_sms'), 220);
          } else {
            soundEngine.play('amber_sms');
          }
        }
        setDueReminderHabit(habit);
      }
    );
    return () => stopReminders();
  }, [addInboxMessage, settings.theme, user]);

  // Evaluate achievement unlocks whenever habits or completions change
  useEffect(() => {
    if (!user) return;
    const newly = evaluateNewlyUnlocked(
      habits,
      completions,
      unlockedAchievements,
      settings.rolloverHour,
      settings.weekStartsOn
    );
    if (newly.length === 0) return;
    for (const def of newly) {
      void saveUnlockedAchievement({
        id: def.id,
        unlockedAt: Date.now(),
      });
      addInboxMessage({
        sender: 'HABITAT',
        subject: 'milestone',
        body: `${def.title.toLowerCase()} — ${def.description.toLowerCase()}`,
        kind: 'achievement',
      });
    }
    soundEngine.play(isLcdTheme(settings.theme) ? 'amber_sms' : 'achievement');
    setUnlockedDialog(newly[0]);
  }, [
    addInboxMessage,
    completions,
    habits,
    settings.rolloverHour,
    settings.theme,
    settings.weekStartsOn,
    unlockedAchievements,
    user,
  ]);

  const handleSignOut = async () => {
    soundEngine.play('shutdown');
    if (user?.isPreview) {
      try {
        localStorage.removeItem(PREVIEW_SESSION_KEY);
      } catch {
        // Ignore
      }
      setUser(null);
      resetData();
      pushToast({ title: 'Signed Out', message: 'Returned to sign-in screen.' });
      return;
    }
    await signOutFirebase();
    resetData();
  };

  if (booting) {
    return (
      <BootScreen
        soundEnabled={settings.soundEnabled}
        onFinish={() => {
          try {
            sessionStorage.setItem(BOOT_SHOWN_KEY, '1');
          } catch {
            // Ignore
          }
          setBooting(false);
        }}
      />
    );
  }

  if (!authReady) {
    return (
      <div
        className={`desktop-stage amber-standalone-stage ${
          isLcdTheme(settings.theme) ? 'amber-screen-surface' : ''
        }`}
      >
        <LoadingDialog message="Please wait... verifying terminal credentials." />
      </div>
    );
  }

  if (!user) {
    return (
      <div
        className={`desktop-stage amber-standalone-stage ${
          isLcdTheme(settings.theme) ? 'amber-screen-surface' : ''
        }`}
      >
        <LoginDialog />
        <BalloonToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  if (!initialSyncReady) {
    return (
      <div
        className={`desktop-stage amber-standalone-stage ${
          isLcdTheme(settings.theme) ? 'amber-screen-surface' : ''
        }`}
      >
        <LoadingDialog message="Please wait... synchronizing hallway records." />
      </div>
    );
  }

  if (!settings.onboardingCompleted && habits.length === 0 && location.pathname !== '/setup') {
    if (
      !user.isPreview &&
      !syncReport.firstServerHandshakeDone &&
      syncReport.serverHandshakeStatus === 'pending' &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      return (
        <div
          className={`desktop-stage amber-standalone-stage ${
            isLcdTheme(settings.theme) ? 'amber-screen-surface' : ''
          }`}
        >
          <LoadingDialog message="Checking cloud records before setup..." />
        </div>
      );
    }
    return (
      <div
        className={`desktop-stage amber-standalone-stage ${
          isLcdTheme(settings.theme) ? 'amber-screen-surface' : ''
        }`}
      >
        <LiminalBackdrop
          crtEnabled={settings.crtEnabled}
          reduceMotion={settings.reduceMotion}
        />
        <OnboardingWizard />
        <BalloonToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  const isAmberHandset =
    isLcdTheme(settings.theme) && settings.featureFlags.amberLcd;
  const isUiV2 = resolveUiV2(settings.featureFlags.uiV2);

  const todayDateStr = getEffectiveDate(new Date(nowClock), settings.rolloverHour);
  const activeScheduledToday = habits.filter(
    (h) => !h.archived && isHabitScheduledOnDate(h, todayDateStr)
  );
  const completedToday = activeScheduledToday.filter(
    (h) => completions[`${h.id}_${todayDateStr}`]?.status === 'completed'
  ).length;
  const completionRatio =
    activeScheduledToday.length > 0
      ? completedToday / activeScheduledToday.length
      : 0;
  const unreadCount = inboxMessages.filter((m) => !m.read).length;

  const amberCenterLabel =
    location.pathname === '/'
      ? 'Today'
      : location.pathname === '/menu'
        ? 'Menu'
        : location.pathname === '/habits'
          ? 'Habits'
          : location.pathname === '/habits/new'
            ? 'New Habit'
            : location.pathname === '/calendar'
              ? 'Calendar'
              : location.pathname === '/insights'
                ? 'Insights'
                : location.pathname === '/messages'
                  ? 'Messages'
                  : location.pathname === '/settings'
                    ? 'Settings'
                    : location.pathname === '/sound-lab'
                      ? 'Sound Lab'
                      : location.pathname === '/profile'
                        ? 'Profile'
                        : 'HABITAT';

  const dimClass =
    idleDimLevel === 45
      ? 'amber-idle-dim-45'
      : idleDimLevel === 25
        ? 'amber-idle-dim-25'
        : '';

  return (
    <div className="desktop-stage">
      <LiminalBackdrop
        crtEnabled={settings.crtEnabled}
        reduceMotion={settings.reduceMotion}
      />
      <main className="monitor-frame">
        <div
          ref={screenSurfaceRef}
          className={`monitor-screen ${
            isAmberHandset ? 'amber-screen-surface' : ''
          } ${dimClass}`}
        >
          {rollingBarActive && (
            <div className="glitch-rolling-bar" aria-hidden="true" />
          )}
          {isAmberHandset && (
            <AmberStatusBar
              syncState={cosmeticHiccup ? 'offline' : syncState}
              unreadCount={unreadCount}
              completionRatio={completionRatio}
              timeFormat={settings.timeFormat}
              onOpenSync={() => setSyncDialogOpen(true)}
              onOpenMessages={() => navigate('/messages')}
            />
          )}
          <Suspense fallback={<LoadingDialog message="Opening module..." progress={75} />}>
            <div key={location.pathname} className="doorway-enter">
              {syncReport.swUpdateAvailable && swUpdateAction && (
                <div
                  className="retro-well"
                  role="status"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginBottom: 8,
                    fontSize: 12,
                  }}
                >
                  <span>New version available — update to sync latest bundle.</span>
                  <RetroButton compact variant="primary" onClick={() => swUpdateAction()}>
                    Reload App
                  </RetroButton>
                </div>
              )}
              <Routes>
                <Route path="/" element={<TodayScreenV2 />} />
                <Route path="/menu" element={<AmberPhoneMenu />} />
                <Route path="/messages" element={<AmberMessagesScreen />} />
                <Route path="/setup" element={<OnboardingWizard />} />
                <Route path="/habits" element={<AllHabitsScreenV2 />} />
                <Route path="/habits/new" element={<HabitWizardScreen />} />
                <Route path="/habits/:id/edit" element={<HabitFormScreen />} />
                <Route path="/habits/:id" element={<HabitDetailScreen />} />
                <Route path="/habit/:id" element={<HabitDeepLinkRedirect />} />
                <Route path="/calendar" element={<CalendarScreenV2 />} />
                <Route path="/insights" element={<InsightsScreenV2 />} />
                <Route path="/achievements" element={<AchievementsScreenV2 />} />
                <Route path="/weekly-review" element={<WeeklyReviewScreenV2 />} />
                <Route path="/settings" element={<SettingsScreenV2 />} />
                <Route path="/sound-lab" element={<SoundLabScreen />} />
                <Route path="/ui-kit" element={<UiKitScreen />} />
                <Route path="/motion-lab" element={<MotionLabScreen />} />
                <Route path="/recycle-bin" element={<RecycleBinScreen />} />
                <Route path="/notepad" element={<NotepadScreen />} />
                <Route path="/profile" element={<ProfileScreen />} />
                <Route path="/invite/:code" element={<InviteRouteRedirect />} />
                <Route path="*" element={<TodayScreenV2 />} />
              </Routes>
            </div>
          </Suspense>
          {isAmberHandset && (
            <AmberSoftkeyBar
              leftLabel={location.pathname === '/menu' ? 'Today' : 'Menu'}
              centerLabel={amberCenterLabel}
              rightLabel={location.pathname === '/' ? '+ New' : 'Back'}
              onLeft={() =>
                navigate(location.pathname === '/menu' ? '/' : '/menu')
              }
              onRight={() =>
                location.pathname === '/' ? navigate('/habits/new') : navigate(-1)
              }
            />
          )}
        </div>
      </main>

      <BalloonToastStack toasts={toasts} onDismiss={dismissToast} />

      {!isAmberHandset && (() => {
        if (!isUiV2) {
          return (
            <>
              <StartMenu
                open={startOpen}
                onClose={() => setStartOpen(false)}
                onNavigate={(path) => navigate(path)}
                onOpenAbout={() => setAboutOpen(true)}
                onSignOut={() => void handleSignOut()}
                userEmail={user.email}
              />

              <Taskbar
                currentPath={location.pathname}
                onNavigate={(path) => {
                  setStartOpen(false);
                  navigate(path);
                }}
                startOpen={startOpen}
                onToggleStart={() => setStartOpen((v) => !v)}
                syncState={syncState}
                timeFormat={settings.timeFormat}
                onShowSyncStatus={() => setSyncDialogOpen(true)}
              />
            </>
          );
        }
        const pinnedHabits = habits.filter((h) => h.pinned && !h.archived && !h.trashedAt);
        const binCount = filterBinHabits(habits).length;
        return (
          <>
            <StartMenuV2
              open={startOpen}
              onClose={() => setStartOpen(false)}
              onNavigate={(path) => navigate(path)}
              onOpenRun={() => setRunOpen(true)}
              onQuickComplete={(h) => {
                void saveCompletion({
                  id: `${h.id}_${todayDateStr}`,
                  habitId: h.id,
                  date: todayDateStr,
                  status: 'completed',
                  value: h.type === 'boolean' ? 1 : h.target,
                  updatedAt: Date.now(),
                });
              }}
              onSignOut={() => void handleSignOut()}
              pinnedHabits={pinnedHabits}
              binCount={binCount}
              userEmail={user.email}
            />
            <TaskbarV2
              currentPath={location.pathname}
              onNavigate={(path) => {
                setStartOpen(false);
                navigate(path);
              }}
              startOpen={startOpen}
              onToggleStart={() => setStartOpen((v) => !v)}
              onOpenRun={() => setRunOpen(true)}
              syncState={syncState}
              doneCount={completedToday}
              totalCount={activeScheduledToday.length}
              settings={settings}
              messages={inboxMessages}
              onUpdateSettings={(patch) => void saveSettings(patch)}
              onForceSync={() => setSyncDialogOpen(true)}
              onOpenProfile={() => {
                setStartOpen(false);
                navigate('/profile');
              }}
              onMarkAllRead={() => {
                useHabitatStore.getState().markAllInboxRead();
              }}
            />
          </>
        );
      })()}

      <RunPalette
        open={runOpen}
        onClose={() => setRunOpen(false)}
        onNavigate={(path) => navigate(path)}
        onCreateHabit={async (h) => {
          await saveHabit(h);
          pushToast({ title: 'Habit created', message: `${h.name} added.` });
        }}
        onCompleteHabit={(h) => {
          void saveCompletion({
            id: `${h.id}_${todayDateStr}`,
            habitId: h.id,
            date: todayDateStr,
            status: 'completed',
            value: h.type === 'boolean' ? 1 : h.target,
            updatedAt: Date.now(),
          });
          pushToast({ title: 'Completed', message: `${h.name} marked done.` });
        }}
        onSetTheme={(theme) => void saveSettings({ theme })}
        onToggleSound={() => void saveSettings({ soundEnabled: !settings.soundEnabled })}
        habits={habits}
        rolloverHour={settings.rolloverHour}
      />

      <Dialog
        open={syncDialogOpen}
        title="System Tray — Sync Status"
        icon={syncState === 'offline' ? 'warning' : 'info'}
        onClose={() => setSyncDialogOpen(false)}
        confirmLabel="OK"
        cancelLabel=""
        onConfirm={() => setSyncDialogOpen(false)}
      >
        <p style={{ margin: '0 0 6px 0' }}>
          Status: <strong className="mono-stat">{syncState.toUpperCase()}</strong>
        </p>
        <p style={{ margin: '0 0 6px 0', fontSize: 12 }}>
          Account: <span className="mono-stat">{user.email ?? 'Unknown'}</span>
        </p>
        <p style={{ margin: 0, fontSize: 13 }}>
          {user.isPreview
            ? 'Running in Local Offline Preview (saved to browser storage).'
            : 'Automatic cloud sync is active. Offline edits and server changes reconcile automatically.'}
        </p>
        {lastSyncError && (
          <div style={{ marginTop: 6, color: 'var(--danger-red)', fontSize: 12 }}>
            <div>{lastSyncError}</div>
            {lastSyncError.toLowerCase().includes('unavailable') && (
              <div style={{ marginTop: 4, fontSize: 11 }}>
                Tip: If you are online, check Brave Shields / uBlock Origin / VPN rules for{' '}
                <span className="mono-stat">firestore.googleapis.com</span>.
              </div>
            )}
          </div>
        )}
      </Dialog>

      <Dialog
        open={Boolean(dueReminderHabit)}
        title="Scheduled Reminder"
        icon="info"
        onClose={() => setDueReminderHabit(null)}
        confirmLabel="Snooze 10m"
        cancelLabel="Dismiss"
        onConfirm={() => {
          if (dueReminderHabit) {
            scheduleSnoozeReminder(dueReminderHabit.name, 10);
          }
          setDueReminderHabit(null);
        }}
      >
        <p style={{ margin: '0 0 4px 0', fontWeight: 700 }}>
          {dueReminderHabit?.name}
        </p>
        <p style={{ margin: 0, fontSize: 13 }}>
          Your terminal reminder chimed. Check in on Today or snooze for 10 minutes.
        </p>
      </Dialog>

      <Dialog
        open={Boolean(unlockedDialog)}
        title="System Message — Milestone Unlocked"
        icon="trophy"
        onClose={() => setUnlockedDialog(null)}
        confirmLabel="Acknowledge"
        cancelLabel=""
        onConfirm={() => setUnlockedDialog(null)}
      >
        <p style={{ margin: '0 0 4px 0', fontWeight: 700 }}>
          {unlockedDialog?.title}
        </p>
        <p style={{ margin: 0, fontSize: 13 }}>
          {unlockedDialog?.description}
        </p>
      </Dialog>

      <Screensaver enabled={Boolean(settings.screensaverEnabled)} />

      <TipOfDayDialog
        open={tipOpen && isUiV2}
        showAtStartup={Boolean(settings.showTipOfDay)}
        onToggleStartup={(v) => void saveSettings({ showTipOfDay: v })}
        onClose={() => setTipOpen(false)}
      />

      <PermissionsPrompt />
      <UpdatePrompt />

      <Dialog
        open={aboutOpen}
        title="About HABITAT.EXE"
        icon="computer"
        onClose={() => setAboutOpen(false)}
        confirmLabel="OK"
        cancelLabel=""
        onConfirm={() => setAboutOpen(false)}
      >
        <p style={{ margin: '0 0 6px 0', fontWeight: 700 }}>
          HABITAT.EXE v1.0 (Build 2000)
        </p>
        <p style={{ margin: 0, fontSize: 13 }}>
          Retro Y2K Habit Tracker with a Liminal Soul.
        </p>
      </Dialog>
    </div>
  );
};

export const App: React.FC = () => (
  <BsodErrorBoundary>
    <BrowserRouter>
      <MotionProvider>
        <OpticsRoot>
          <AppShell />
        </OpticsRoot>
      </MotionProvider>
    </BrowserRouter>
  </BsodErrorBoundary>
);

export default App;
