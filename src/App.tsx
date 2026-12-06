import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { useHabitatStore } from './store/useHabitatStore';
import {
  isFirebaseConfigured,
  resolveAuthRedirectResult,
  signOutFirebase,
  subscribeToAuthState,
} from './lib/firebase';
import {
  saveUnlockedAchievement,
  startUserSync,
} from './lib/sync';
import { evaluateNewlyUnlocked } from './lib/achievements';
import {
  scheduleSnoozeReminder,
  startReminderEngine,
} from './lib/notifications';
import { Dialog } from './components/retro/Dialog';
import { LoadingDialog } from './components/retro/LoadingDialog';
import { BalloonToastStack } from './components/retro/BalloonToast';
import { Taskbar } from './components/retro/Taskbar';
import { StartMenu } from './components/retro/StartMenu';
import { LoginDialog } from './screens/LoginDialog';
import { OnboardingWizard } from './screens/OnboardingWizard';
import { TodayScreen } from './screens/TodayScreen';
import { BootScreen } from './screens/BootScreen';
import { LiminalBackdrop } from './components/liminal/LiminalBackdrop';
import { getTimeMood } from './lib/ambientCopy';
import { soundEngine } from './lib/audio/SoundEngine';
import { installGlobalSoundDelegation } from './lib/audio/useSound';
import type { AchievementDefinition, Habit } from './types/habitat';

const AllHabitsScreen = lazy(() =>
  import('./screens/AllHabitsScreen').then((m) => ({ default: m.AllHabitsScreen }))
);
const HabitFormScreen = lazy(() =>
  import('./screens/HabitFormScreen').then((m) => ({ default: m.HabitFormScreen }))
);
const HabitDetailScreen = lazy(() =>
  import('./screens/HabitDetailScreen').then((m) => ({ default: m.HabitDetailScreen }))
);
const CalendarScreen = lazy(() =>
  import('./screens/CalendarScreen').then((m) => ({ default: m.CalendarScreen }))
);
const InsightsScreen = lazy(() =>
  import('./screens/InsightsScreen').then((m) => ({ default: m.InsightsScreen }))
);
const AchievementsScreen = lazy(() =>
  import('./screens/AchievementsScreen').then((m) => ({ default: m.AchievementsScreen }))
);
const WeeklyReviewScreen = lazy(() =>
  import('./screens/WeeklyReviewScreen').then((m) => ({ default: m.WeeklyReviewScreen }))
);
const SettingsScreen = lazy(() =>
  import('./screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);
const SoundLabScreen = lazy(() =>
  import('./screens/SoundLabScreen').then((m) => ({ default: m.SoundLabScreen }))
);

const PREVIEW_SESSION_KEY = 'habitat_exe_preview_session';
const BOOT_SHOWN_KEY = 'habitat_boot_shown_v1';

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
    settings,
    syncState,
    lastSyncError,
    toasts,
    setUser,
    setAuthReady,
    resetData,
    dismissToast,
    pushToast,
  } = useHabitatStore();
  const [startOpen, setStartOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  const [unlockedDialog, setUnlockedDialog] =
    useState<AchievementDefinition | null>(null);
  const [dueReminderHabit, setDueReminderHabit] = useState<Habit | null>(null);
  const [booting, setBooting] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(BOOT_SHOWN_KEY) !== '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    return installGlobalSoundDelegation();
  }, []);

  useEffect(() => {
    soundEngine.updateSettings({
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
    settings.uiVolume,
  ]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.setAttribute(
      'data-crt',
      settings.crtEnabled ? 'on' : 'off'
    );
    document.documentElement.setAttribute(
      'data-reduce-motion',
      settings.reduceMotion ? 'on' : 'off'
    );
    document.documentElement.setAttribute('data-time-mood', getTimeMood());
  }, [settings.crtEnabled, settings.reduceMotion, settings.theme]);

  useEffect(() => {
    let active = true;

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
            setUser({
              uid: fbUser.uid,
              email: fbUser.email,
              displayName: fbUser.displayName,
              isPreview: false,
            });
          } else {
            setUser(null);
            resetData();
          }
          setAuthReady(true);
        });
      });

    return () => {
      active = false;
      unsubAuth?.();
    };
  }, [pushToast, resetData, setAuthReady, setUser]);

  useEffect(() => {
    if (!user) return;
    const stopSync = startUserSync(user.uid, Boolean(user.isPreview));
    return () => stopSync();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const stopReminders = startReminderEngine(
      () => useHabitatStore.getState().habits,
      (habit) => setDueReminderHabit(habit)
    );
    return () => stopReminders();
  }, [user]);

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
    }
    soundEngine.play('achievement');
    setUnlockedDialog(newly[0]);
  }, [
    completions,
    habits,
    settings.rolloverHour,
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
      <div className="desktop-stage">
        <LoadingDialog message="Please wait... verifying terminal credentials." />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="desktop-stage">
        <LoginDialog />
        <BalloonToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  if (!initialSyncReady) {
    return (
      <div className="desktop-stage">
        <LoadingDialog message="Please wait... synchronizing hallway records." />
      </div>
    );
  }

  if (!settings.onboardingCompleted && habits.length === 0 && location.pathname !== '/setup') {
    return (
      <div className="desktop-stage">
        <OnboardingWizard />
        <BalloonToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  return (
    <div className="desktop-stage">
      <LiminalBackdrop
        crtEnabled={settings.crtEnabled}
        reduceMotion={settings.reduceMotion}
      />
      <main className="monitor-frame">
        <div className="monitor-screen">
          <Suspense fallback={<LoadingDialog message="Opening module..." progress={75} />}>
            <Routes>
              <Route path="/" element={<TodayScreen />} />
              <Route path="/setup" element={<OnboardingWizard />} />
              <Route path="/habits" element={<AllHabitsScreen />} />
              <Route path="/habits/new" element={<HabitFormScreen />} />
              <Route path="/habits/:id/edit" element={<HabitFormScreen />} />
              <Route path="/habits/:id" element={<HabitDetailScreen />} />
              <Route path="/calendar" element={<CalendarScreen />} />
              <Route path="/insights" element={<InsightsScreen />} />
              <Route path="/achievements" element={<AchievementsScreen />} />
              <Route path="/weekly-review" element={<WeeklyReviewScreen />} />
              <Route path="/settings" element={<SettingsScreen />} />
              <Route path="/sound-lab" element={<SoundLabScreen />} />
              <Route path="*" element={<TodayScreen />} />
            </Routes>
          </Suspense>
        </div>
      </main>

      <BalloonToastStack toasts={toasts} onDismiss={dismissToast} />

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
        <p style={{ margin: 0, fontSize: 13 }}>
          {user.isPreview
            ? 'Running in Local Offline Preview (saved to browser storage).'
            : 'Firestore multi-tab IndexedDB persistence is enabled. Offline actions synchronize automatically when reconnected.'}
        </p>
        {lastSyncError && (
          <p style={{ margin: '6px 0 0 0', color: 'var(--danger-red)', fontSize: 12 }}>
            {lastSyncError}
          </p>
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
  <BrowserRouter>
    <AppShell />
  </BrowserRouter>
);

export default App;
