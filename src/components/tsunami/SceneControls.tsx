import { TIER_INFO } from '../../data/tsunami-data';
import type { CameraView } from './storm-camera';
import './SceneControls.css';
import { TsunamiTimeline } from './TsunamiTimeline';

const paths = {
  play: 'M6 4l13 8-13 8Z',
  pause: 'M8 5v14m8-14v14',
  controls: 'M3 6h9m4 0h5M3 12h3m4 0h11M3 18h11m4 0h3M12 4h4v4h-4zM6 10h4v4H6zM14 16h4v4h-4z',
  expand: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  return: 'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3',
  detail: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0M7 10h6m-3-3v6',
  deck: 'M12 2C9 5 7 8 7 14l1 7h8l1-7c0-6-2-9-5-12ZM8 12h8M12 5v6',
  reset: 'M4 4v6h6M4 10a8 8 0 1 1 1 7',
  strike: 'M14 2 5 14h6l-1 8 9-12h-6Z',
};

function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      aria-hidden="true"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={name === 'pause' ? 3 : 1.7}
      stroke="currentColor"
      fill={name === 'play' ? 'currentColor' : 'none'}
    >
      <path d={paths[name]} />
    </svg>
  );
}

interface ControlsProps {
  tier: number;
  preview: number | null;
  onTier: (tier: number | null) => void;
  day: number;
  wave: number;
  onDay: (day: number) => void;
  paused: boolean;
  togglePlay: () => void;
  cinema: boolean;
  toggleCinema: () => void;
  tools: boolean;
  toggleTools: () => void;
  view: CameraView;
  changeView: (view: CameraView) => void;
  strike: boolean;
  freeze: (lightning: boolean) => void;
}

export function SceneControls({
  tier,
  preview,
  onTier,
  day,
  wave,
  onDay,
  paused,
  togglePlay,
  cinema,
  toggleCinema,
  tools,
  toggleTools,
  view,
  changeView,
  strike,
  freeze,
}: ControlsProps) {
  const play = paused ? 'Play motion' : 'Pause motion';
  const expand = cinema ? 'Return to tracker' : 'Expand scene';
  const name = TIER_INFO[tier - 1].name;
  return (
    <>
      <div className="storm-switches" role="group" aria-label="Scene controls">
        <button aria-label={play} title={play} onClick={togglePlay}>
          <Icon name={paused ? 'play' : 'pause'} />
        </button>
        <button
          aria-label="Camera and timeline"
          title="Camera and timeline"
          aria-expanded={tools}
          onClick={toggleTools}
        >
          <Icon name="controls" />
        </button>
        <button aria-label={expand} title={expand} onClick={toggleCinema}>
          <Icon name={cinema ? 'return' : 'expand'} />
        </button>
      </div>
      {tools && (
        <div className="storm-dock">
          {cinema && (
            <label className="storm-vessel">
              <span>
                T{tier} · {name} <span aria-hidden="true">⌄</span>
              </span>
              <select
                aria-label="Vessel"
                value={preview ?? ''}
                onChange={(e) => onTier(Number(e.target.value) || null)}
              >
                <option value="">Saved score</option>
                {TIER_INFO.map((info) => (
                  <option key={info.tier} value={info.tier}>
                    T{info.tier} · {info.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="storm-views" role="group" aria-label="Camera views">
            <button
              onClick={() => changeView(view === 'detail' ? 'ship' : 'detail')}
              aria-pressed={view === 'detail'}
            >
              <Icon name="detail" />
              Detail
            </button>
            <button onClick={() => changeView(view === 'deck' ? 'ship' : 'deck')} aria-pressed={view === 'deck'}>
              <Icon name="deck" />
              Deck
            </button>
            <button onClick={() => freeze(true)} title="Freeze a lightning strike at peak" aria-pressed={strike}>
              <Icon name="strike" />
              Strike
            </button>
            <button onClick={() => freeze(false)} title="Reset camera and hold the wave still">
              <Icon name="reset" />
              Reset
            </button>
          </div>
          <TsunamiTimeline day={day} wave={wave} onDay={onDay} />
        </div>
      )}
    </>
  );
}
