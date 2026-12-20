import { motion } from 'framer-motion';

export type VoiceOrbState = 'idle' | 'listening' | 'processing' | 'speaking' | 'error';

interface VoiceOrbProps {
  state: VoiceOrbState;
  amplitude?: number;
  size?: 'sm' | 'md' | 'lg';
  darkSurface?: boolean;
  labelOverride?: string;
  onClick?: () => void;
  ariaLabel?: string;
}

const STATE_STYLES: Record<
  VoiceOrbState,
  { core: string; halo: string; ring: string; bar: string; label: string }
> = {
  idle: {
    core: 'from-[#0C3554] via-[#0B5A7E] to-[#00BAF2]',
    halo: 'rgba(0, 186, 242, 0.28)',
    ring: 'border-[#00BAF2]/35',
    bar: 'bg-[#BCEEFF]',
    label: 'Tap orb to speak',
  },
  listening: {
    core: 'from-[#007CA3] via-[#00BAF2] to-[#5CE1FF]',
    halo: 'rgba(0, 186, 242, 0.55)',
    ring: 'border-[#5CE1FF]/80',
    bar: 'bg-white',
    label: 'Listening…',
  },
  processing: {
    core: 'from-[#102A43] via-[#075985] to-[#00BAF2]',
    halo: 'rgba(0, 186, 242, 0.38)',
    ring: 'border-[#7CE3FF]/70',
    bar: 'bg-[#90E8FF]',
    label: 'Analyzing…',
  },
  speaking: {
    core: 'from-[#0089B5] via-[#00BAF2] to-[#159B70]',
    halo: 'rgba(21, 155, 112, 0.45)',
    ring: 'border-[#34D399]/70',
    bar: 'bg-white',
    label: 'Speaking…',
  },
  error: {
    core: 'from-[#5C1A22] via-[#DF4D54] to-[#E8A23A]',
    halo: 'rgba(223, 77, 84, 0.42)',
    ring: 'border-[#DF4D54]/70',
    bar: 'bg-white/90',
    label: 'Voice unavailable',
  },
};

export function VoiceOrb({
  state,
  amplitude = 0,
  size = 'md',
  darkSurface = false,
  labelOverride,
  onClick,
  ariaLabel = 'Sentinel voice control',
}: VoiceOrbProps) {
  const styles = STATE_STYLES[state];
  const dim = size === 'lg' ? 'h-32 w-32' : size === 'sm' ? 'h-14 w-14' : 'h-28 w-28';
  const barMultipliers = [0.38, 0.68, 1.0, 0.88, 0.62, 0.92, 0.44];
  const activeLevel =
    state === 'listening' || state === 'speaking'
      ? Math.max(0.28, Math.min(1, amplitude > 0.04 ? amplitude * 1.65 : 0.65))
      : state === 'processing'
        ? 0.42
        : 0.18;

  const haloScale =
    state === 'listening' || state === 'speaking'
      ? 1.15 + activeLevel * 0.25
      : state === 'processing'
        ? 1.08
        : 1.0;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative flex items-center justify-center">
        {/* Ambient radial glow halo */}
        <motion.span
          aria-hidden="true"
          animate={{ scale: haloScale, opacity: state === 'idle' ? 0.55 : 0.9 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          style={{
            background: `radial-gradient(circle, ${styles.halo} 0%, transparent 70%)`,
          }}
          className={`pointer-events-none absolute ${
            size === 'lg' ? 'h-56 w-56' : size === 'sm' ? 'h-24 w-24' : 'h-44 w-44'
          } rounded-full blur-xl`}
        />

        {/* Hairline concentric guide ring */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute ${
            size === 'lg' ? 'h-44 w-44' : size === 'sm' ? 'h-18 w-18' : 'h-36 w-36'
          } rounded-full border ${darkSurface ? 'border-white/10' : 'border-[#00BAF2]/15'}`}
        />

        {/* Kinetic radar pulses when active */}
        {(state === 'listening' || state === 'speaking') && (
          <>
            <span
              aria-hidden="true"
              className={`animate-orb-ring pointer-events-none absolute ${dim} rounded-full border ${styles.ring}`}
            />
            <span
              aria-hidden="true"
              className={`animate-orb-ring pointer-events-none absolute ${dim} rounded-full border ${styles.ring}`}
              style={{ animationDelay: '0.6s' }}
            />
          </>
        )}

        {/* Orbiting arc when processing */}
        {state === 'processing' && (
          <span
            aria-hidden="true"
            className="animate-orb-orbit pointer-events-none absolute -inset-3 rounded-full border border-transparent border-t-[#5CE1FF] border-r-[#00BAF2]/50"
          />
        )}

        <motion.button
          type="button"
          onClick={onClick}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          aria-label={ariaLabel}
          className={`relative flex ${dim} items-center justify-center rounded-full bg-gradient-to-br ${styles.core} border border-white/30 shadow-[0_18px_48px_-14px_rgba(0,186,242,0.6),inset_0_2px_12px_rgba(255,255,255,0.28)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#00BAF2]/40 ${
            state === 'idle' ? 'animate-orb-breathe' : ''
          }`}
        >
          {/* Specular top glass arc */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-2 h-1/2 rounded-full bg-gradient-to-b from-white/35 via-white/8 to-transparent blur-[1px]"
          />

          {/* 7-bar reactive acoustic equalizer */}
          <div className="relative flex h-10 items-center gap-[5px]" aria-hidden="true">
            {barMultipliers.map((mult, idx) => {
              const targetScale =
                state === 'processing'
                  ? 0.35 + ((idx % 3) * 0.28)
                  : Math.max(0.2, Math.min(1, activeLevel * mult));
              return (
                <motion.span
                  key={idx}
                  animate={{ scaleY: targetScale }}
                  transition={{ duration: 0.14, ease: 'easeOut' }}
                  className={`block ${size === 'sm' ? 'w-[3px]' : 'w-1'} rounded-full ${styles.bar}`}
                  style={{
                    height: size === 'sm' ? '16px' : size === 'lg' ? '36px' : '30px',
                  }}
                />
              );
            })}
          </div>
        </motion.button>
      </div>

      {size !== 'sm' && (
        <span
          className={`text-xs font-medium tracking-wide ${
            darkSurface ? 'text-slate-200' : 'text-[#66788A]'
          }`}
        >
          {labelOverride ?? styles.label}
        </span>
      )}
    </div>
  );
}
