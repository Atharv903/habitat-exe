import React, { useEffect } from 'react';
import { LazyMotion, MotionConfig } from 'motion/react';
import { useHabitatStore } from '../../store/useHabitatStore';
import { startFrameGovernor } from './frameGovernor';
import { useMotionRuntime } from './tokens';

const loadDomAnimation = () =>
  import('motion/react').then((mod) => mod.domAnimation);

export const MotionProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const reduceMotionSetting = useHabitatStore((s) => s.settings.reduceMotion);
  const { forceReducedMotion } = useMotionRuntime();
  const effectiveReduced =
    forceReducedMotion !== null ? forceReducedMotion : reduceMotionSetting;

  useEffect(() => startFrameGovernor(), []);

  return (
    <LazyMotion features={loadDomAnimation} strict>
      <MotionConfig reducedMotion={effectiveReduced ? 'always' : 'user'}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
};
