import { calculateDaysSinceStart, PEAK_DAY, TSUNAMI_EVENTS } from '../../data/tsunami-data';

interface TimelineProps {
  day: number;
  wave: number;
  onDay: (day: number) => void;
}

export function TsunamiTimeline({ day, wave, onDay }: TimelineProps) {
  const today = Math.max(0, Math.min(PEAK_DAY, calculateDaysSinceStart()));
  const event = TSUNAMI_EVENTS.find((stop) => stop.day === day);
  const preview = day !== today;
  return (
    <div className="storm-timeline">
      <label className="storm-day">
        <span>
          {preview ? 'Day ' + day : 'Today'} <span aria-hidden="true">⌄</span>
        </span>
        <span>{wave.toFixed(1)}% wave</span>
        <select aria-label="Timeline stops" value={day} onChange={(e) => onDay(Number(e.target.value))}>
          {preview && !event && day !== PEAK_DAY && <option value={day}>Day {day}</option>}
          {TSUNAMI_EVENTS.map((stop) => (
            <option key={stop.day} value={stop.day}>
              Day {stop.day} · {stop.label}
            </option>
          ))}
          <option value={today}>Today · Day {today}</option>
          <option value={PEAK_DAY}>Peak · Day {PEAK_DAY}</option>
        </select>
      </label>
      <button onClick={() => onDay(0)}>Calm</button>
      <input
        type="range"
        aria-label="Timeline day"
        min="0"
        max={PEAK_DAY}
        step="1"
        value={day}
        aria-valuetext={`Day ${day}, ${wave.toFixed(1)} percent wave`}
        onChange={(e) => onDay(Number(e.target.value))}
      />
      <button onClick={() => onDay(PEAK_DAY)}>Peak</button>
    </div>
  );
}
