import { useState, useCallback, useEffect } from 'react';
import { TsunamiNav } from './TsunamiNav';
import { StormScenePanel } from './StormScenePanel';
import { ScoreDisplay } from './ScoreDisplay';
import { TierPreview } from './TierPreview';
import { SkillSliders } from './SkillSliders';
import { clearSceneParameter } from './scene-utils';
import {
  PEAK_DAY,
  TIER_INFO,
  SKILL_DIMENSIONS,
  calculateDaysSinceStart,
  calculateWavePercent,
  calculateCompositeScore,
  calculateTier,
  getTierScorePreset,
} from '../../data/tsunami-data';
import '../../styles/tsunami.css';

const STORAGE_KEY = 'tsunami-tracker-scores';

function getDefaultScores(): Record<string, number> {
  return SKILL_DIMENSIONS.reduce(
    (defaults, dimension) => {
      defaults[dimension.id] = dimension.defaultValue;
      return defaults;
    },
    {} as Record<string, number>,
  );
}

function hasValidScores(value: unknown): value is Record<string, number> {
  if (!value || typeof value !== 'object') return false;

  const scores = value as Record<string, unknown>;
  return SKILL_DIMENSIONS.every((dimension) => {
    const score = scores[dimension.id];
    return typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 100;
  });
}

function getInitialScores(): Record<string, number> {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as Record<string, unknown>;
      // Migrate old "traditionalDependence" → "aiIndependence" (inverted)
      if (typeof parsed.traditionalDependence === 'number' && typeof parsed.aiIndependence !== 'number') {
        parsed.aiIndependence = 100 - parsed.traditionalDependence;
        delete parsed.traditionalDependence;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // The migrated values can still be used for this session.
        }
      }
      if (hasValidScores(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return getDefaultScores();
}

export const TsunamiPage: React.FC = () => {
  // Override global overflow:hidden so page can scroll on mobile
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');
    const els = [html, body, root].filter(Boolean) as HTMLElement[];
    // Force override with !important via style attribute for maximum specificity
    els.forEach((el) => {
      el.style.setProperty('overflow', 'visible', 'important');
      el.style.setProperty('height', 'auto', 'important');
    });
    // Also add a class for CSS-based overrides
    body.classList.add('tsunami-active');
    return () => {
      els.forEach((el) => {
        el.style.removeProperty('overflow');
        el.style.removeProperty('height');
      });
      body.classList.remove('tsunami-active');
    };
  }, []);

  const [userScores, setUserScores] = useState(getInitialScores);
  // Linked previews use the same tier floors as the five ship buttons.
  const [previewTier, setPreviewTier] = useState<number | null>(() => {
    const tier = new URLSearchParams(location.search).get('tier');
    return TIER_INFO.find((info) => String(info.tier) === tier)?.tier ?? null;
  });
  const [previewDay, setPreviewDay] = useState<number | null>(() => {
    const day = new URLSearchParams(location.search).get('day');
    return day && /^\d+$/.test(day) && Number(day) <= PEAK_DAY ? Number(day) : null;
  });
  const today = Math.max(0, Math.min(PEAK_DAY, calculateDaysSinceStart()));
  const daysSinceStart = previewDay ?? today;
  const wavePercent = calculateWavePercent(daysSinceStart);
  const compositeScore = calculateCompositeScore(userScores);
  const actualTier = calculateTier(compositeScore);

  const displayTier = previewTier ?? actualTier;
  const displayScores = previewTier ? getTierScorePreset(previewTier) : userScores;
  const displayScore = calculateCompositeScore(displayScores);

  const preview = useCallback((tier: number | null) => {
    clearSceneParameter('tier');
    setPreviewTier(tier);
  }, []);

  const handleScoresChange = useCallback(
    (newScores: Record<string, number>) => {
      setUserScores(newScores);
      preview(null);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(newScores));
      } catch {
        // Keep the current session usable when storage is unavailable.
      }
    },
    [preview],
  );

  const handleScoresReset = useCallback(() => {
    setUserScores(getDefaultScores());
    preview(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // The in-memory reset still succeeds.
    }
  }, [preview]);

  return (
    <div className="tsunami-scroll-wrapper">
      <div className="tsunami-page">
        <TsunamiNav />

        <main className="tsunami-layout" aria-label="AI Tsunami Tracker">
          {/* Left/Top: 3D Storm Scene */}
          <StormScenePanel
            score={displayScore}
            wavePercent={wavePercent}
            daysSinceStart={daysSinceStart}
            onDayChange={(day) => {
              clearSceneParameter('day');
              setPreviewDay(day === today ? null : day);
            }}
            onPreview={preview}
            previewTier={previewTier}
            tier={displayTier}
          />

          {/* Right/Bottom: Controls Panel */}
          <div className="tsunami-controls-panel">
            <ScoreDisplay score={displayScore} wavePercent={wavePercent} tier={displayTier} />
            <TierPreview currentTier={actualTier} previewTier={previewTier} onPreview={preview} />
            <SkillSliders
              scores={displayScores}
              previewTier={previewTier}
              onScoresChange={handleScoresChange}
              onReset={handleScoresReset}
            />
          </div>
        </main>
      </div>
    </div>
  );
};
