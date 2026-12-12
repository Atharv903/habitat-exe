import { soundEngine } from '../../lib/audio/SoundEngine';
import { triggerHaptic } from '../../lib/audio/haptics';
import { useHabitatStore } from '../../store/useHabitatStore';
import { getMotionSnapshot } from './frameGovernor';

export type CheckInVariation = 0 | 1 | 2 | 'rare';

export interface CheckInFeedbackInput {
  habitId: string;
  streak?: number;
  importance?: 'normal' | 'high';
  clientX?: number;
  isAllClear?: boolean;
  sequenceNumber?: number;
}

export interface CheckInFeedbackResult {
  debounced: boolean;
  variation: CheckInVariation;
  burstCount: number;
  milestoneReached: number | null;
}

const MILESTONE_THRESHOLDS = new Set([3, 7, 14, 21, 30, 50, 100]);
const recentHabitTriggers = new Map<string, number>();
let completionSeq = 0;

export function resolveCheckInVariation(
  streak: number,
  sequenceNumber: number,
  isAllClear = false
): { variation: CheckInVariation; milestoneReached: number | null } {
  const milestoneReached = MILESTONE_THRESHOLDS.has(streak) ? streak : null;
  if (milestoneReached || isAllClear || (sequenceNumber > 0 && sequenceNumber % 12 === 0)) {
    return { variation: 'rare', milestoneReached };
  }
  const idx = (sequenceNumber % 3) as 0 | 1 | 2;
  return { variation: idx, milestoneReached: null };
}

function scaledBurstCount(base: number): number {
  const { tier } = getMotionSnapshot();
  if (tier === 'minimal') return Math.max(4, Math.round(base * 0.35));
  if (tier === 'reduced') return Math.max(6, Math.round(base * 0.6));
  return base;
}

function getHapticsEnabled(): boolean {
  try {
    return Boolean(useHabitatStore.getState().settings.hapticsEnabled);
  } catch {
    return false;
  }
}

export const feedbackOrchestrator = {
  triggerCheckIn(input: CheckInFeedbackInput): CheckInFeedbackResult {
    const now = Date.now();
    const last = recentHabitTriggers.get(input.habitId) ?? 0;
    const seq = input.sequenceNumber ?? ++completionSeq;
    const streak = Math.max(0, input.streak ?? 0);
    const { variation, milestoneReached } = resolveCheckInVariation(
      streak,
      seq,
      Boolean(input.isAllClear)
    );
    const rawCount =
      variation === 'rare' ? 18 : input.importance === 'high' ? 14 : 10;
    const burstCount = scaledBurstCount(rawCount);

    if (now - last < 120) {
      return {
        debounced: true,
        variation,
        burstCount,
        milestoneReached: null,
      };
    }
    recentHabitTriggers.set(input.habitId, now);

    const hapticsOn = getHapticsEnabled();
    if (milestoneReached || input.isAllClear) {
      soundEngine.play('streak_milestone', {
        clientX: input.clientX,
        velocity: 1.1,
        skipHaptic: true,
      });
      triggerHaptic('milestone', hapticsOn);
    } else {
      soundEngine.play('habit_complete', {
        clientX: input.clientX,
        velocity: variation === 'rare' ? 1.15 : 1,
        pitchMultiplier: variation === 1 ? 1.06 : variation === 2 ? 0.96 : 1,
        skipHaptic: true,
      });
      triggerHaptic('complete', hapticsOn);
    }

    return {
      debounced: false,
      variation,
      burstCount,
      milestoneReached,
    };
  },

  triggerUncheck(clientX?: number): void {
    soundEngine.play('habit_undo', { clientX, skipHaptic: true });
    triggerHaptic('press', getHapticsEnabled());
  },

  triggerStepperTick(progressRatio: number, clientX?: number): void {
    const pitch = 0.88 + Math.max(0, Math.min(1, progressRatio)) * 0.28;
    soundEngine.play('slider_tick', {
      clientX,
      pitchMultiplier: pitch,
      skipHaptic: true,
    });
    triggerHaptic('press', getHapticsEnabled());
  },

  triggerSwipeCommit(action: 'complete' | 'skip', clientX?: number): void {
    soundEngine.play(action === 'complete' ? 'swipe_complete' : 'swipe_skip', {
      clientX,
      skipHaptic: true,
    });
    triggerHaptic(action === 'complete' ? 'complete' : 'press', getHapticsEnabled());
  },

  triggerDrag(phase: 'pickup' | 'drop'): void {
    soundEngine.play(phase === 'pickup' ? 'reorder_pickup' : 'reorder_drop', {
      skipHaptic: true,
    });
    triggerHaptic('press', getHapticsEnabled());
  },

  triggerTrash(action: 'delete' | 'restore'): void {
    soundEngine.play(action === 'delete' ? 'dialog_destructive' : 'habit_undo', {
      skipHaptic: true,
    });
    triggerHaptic(action === 'delete' ? 'error' : 'press', getHapticsEnabled());
  },

  triggerPullSync(): void {
    soundEngine.play('sync_tick', { skipHaptic: true });
    triggerHaptic('press', getHapticsEnabled());
  },

  triggerMilestone(): void {
    soundEngine.play('achievement', { velocity: 1.1, skipHaptic: true });
    triggerHaptic('milestone', getHapticsEnabled());
  },
};
