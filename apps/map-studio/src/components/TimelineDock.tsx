import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
import type { AnimationProjectState } from '../types/map';

interface TimelineDockProps {
  open: boolean;
  onToggleOpen: () => void;
  animation: AnimationProjectState;
  currentTime: number;
  isPlaying: boolean;
  loop: boolean;
  onTogglePlay: () => void;
  onRewind: () => void;
  onScrub: (time: number) => void;
  onToggleLoop: (loop: boolean) => void;
  onChangeDuration: (duration: number) => void;
  onChangeFps: (fps: 24 | 30 | 60) => void;
  onJumpToTime: (time: number) => void;
}

export function TimelineDock({
  open,
  onToggleOpen,
  animation,
  currentTime,
  isPlaying,
  loop,
  onTogglePlay,
  onRewind,
  onScrub,
  onToggleLoop,
  onChangeDuration,
  onChangeFps,
  onJumpToTime,
}: TimelineDockProps) {
  const dur = Math.max(1, animation.duration);
  const pct = Math.max(0, Math.min(100, (currentTime / dur) * 100));

  return (
    <section className="shrink-0 bg-[#161D18] border-t border-[#3C4A41] select-none">
      {/* Transport Bar */}
      <div className="h-[40px] px-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRewind}
            title="Rewind to Start"
            className="w-7 h-7 rounded-[6px] flex items-center justify-center bg-[#1A211C] hover:bg-[#242C27] text-[#BBCABE] hover:text-[#DCE5DC] border border-[#3C4A41] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] text-xs font-semibold bg-[#16C784] text-[#003822] hover:bg-[#27E39A] transition-colors duration-[120ms] cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <label className="inline-flex items-center gap-1.5 text-xs text-[#BBCABE] cursor-pointer ml-1">
            <input
              type="checkbox"
              checked={loop}
              onChange={(e) => onToggleLoop(e.target.checked)}
              className="accent-[#16C784] cursor-pointer"
            />
            <span>Loop</span>
          </label>

          <span className="font-mono text-xs tabular-nums text-[#47E49E] ml-2">
            {currentTime.toFixed(1)}s / {dur.toFixed(1)}s
          </span>
        </div>

        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs text-[#BBCABE]">
            <span>Duration</span>
            <input
              type="number"
              min={2}
              max={120}
              step={1}
              value={dur}
              onChange={(e) => onChangeDuration(Math.max(2, Math.min(120, Number(e.target.value) || 10)))}
              className="w-14 bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-1.5 py-0.5 text-xs font-mono text-[#DCE5DC] text-right focus:outline-none focus:border-[#16C784]"
            />
            <span className="text-[#859489] font-mono text-[11px]">s</span>
          </label>

          <select
            value={animation.fps}
            onChange={(e) => onChangeFps(Number(e.target.value) as 24 | 30 | 60)}
            className="bg-[#0E1510] border border-[#3C4A41] rounded-[6px] px-2 py-0.5 text-xs font-mono text-[#DCE5DC] focus:outline-none focus:border-[#16C784] cursor-pointer"
          >
            <option value={24}>24 FPS</option>
            <option value={30}>30 FPS</option>
            <option value={60}>60 FPS</option>
          </select>

          <button
            type="button"
            onClick={onToggleOpen}
            title={open ? 'Collapse Timeline Tracks' : 'Expand Timeline Tracks'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium bg-[#1A211C] hover:bg-[#242C27] text-[#BBCABE] border border-[#3C4A41] cursor-pointer"
          >
            <span>Tracks</span>
            {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Expandable Multi-Track Scrubber */}
      {open && (
        <div className="border-t border-[#3C4A41] px-3 py-2 space-y-1.5 bg-[#0E1510]">
          <div className="pl-[76px] relative">
            <input
              type="range"
              min={0}
              max={dur}
              step={0.02}
              value={currentTime}
              onChange={(e) => onScrub(Number(e.target.value))}
              className="w-full accent-[#16C784] cursor-pointer block h-3"
            />
          </div>

          <div className="relative space-y-1">
            {/* Playhead indicator */}
            <div
              className="absolute top-0 bottom-0 left-[76px] right-0 pointer-events-none z-10"
            >
              <div
                className="absolute top-0 bottom-0 w-[1.5px] bg-[#47E49E]"
                style={{ left: `${pct}%` }}
              />
            </div>

            {/* Track 1: Camera */}
            <div className="flex items-center gap-2 h-4">
              <span className="w-[68px] text-right text-[10px] text-[#859489] shrink-0">Camera</span>
              <div className="flex-1 h-3.5 bg-[#161D18] border border-[#3C4A41] rounded-[4px] relative overflow-hidden">
                {animation.keyframes.map((kf) => (
                  <button
                    key={kf.id}
                    type="button"
                    onClick={() => onJumpToTime(kf.time)}
                    title={`Camera Stop @ ${kf.time.toFixed(1)}s`}
                    style={{ left: `${Math.max(0, Math.min(100, (kf.time / dur) * 100))}%` }}
                    className="absolute top-[2px] w-2.5 h-2.5 -translate-x-1/2 rotate-45 bg-[#2F80FF] hover:bg-white border border-[#09100B] cursor-pointer"
                  />
                ))}
              </div>
            </div>

            {/* Track 2: Countries */}
            <div className="flex items-center gap-2 h-4">
              <span className="w-[68px] text-right text-[10px] text-[#859489] shrink-0">Countries</span>
              <div className="flex-1 h-3.5 bg-[#161D18] border border-[#3C4A41] rounded-[4px] relative overflow-hidden">
                {animation.countryHighlights.map((hl) => {
                  const left = Math.max(0, Math.min(100, (hl.startTime / dur) * 100));
                  return (
                    <div
                      key={hl.id}
                      style={{ left: `${left}%`, width: `${Math.max(3, 100 - left)}%`, backgroundColor: hl.color }}
                      className="absolute top-[2px] h-2 rounded-[2px] opacity-80 text-[8px] leading-[8px] px-1 text-[#09100B] font-bold truncate"
                    >
                      {hl.label}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Track 3: Routes */}
            <div className="flex items-center gap-2 h-4">
              <span className="w-[68px] text-right text-[10px] text-[#859489] shrink-0">Routes</span>
              <div className="flex-1 h-3.5 bg-[#161D18] border border-[#3C4A41] rounded-[4px] relative overflow-hidden">
                {animation.routes.map((rt) => {
                  const left = Math.max(0, Math.min(100, (rt.startTime / dur) * 100));
                  const width = Math.max(3, Math.min(100 - left, ((rt.endTime - rt.startTime) / dur) * 100));
                  return (
                    <div
                      key={rt.id}
                      style={{ left: `${left}%`, width: `${width}%`, backgroundColor: rt.color }}
                      className="absolute top-[2px] h-2 rounded-[2px] opacity-85 text-[8px] leading-[8px] px-1 text-[#09100B] font-bold truncate"
                    >
                      {rt.name}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Track 4: Pins */}
            <div className="flex items-center gap-2 h-4">
              <span className="w-[68px] text-right text-[10px] text-[#859489] shrink-0">Pins</span>
              <div className="flex-1 h-3.5 bg-[#161D18] border border-[#3C4A41] rounded-[4px] relative overflow-hidden">
                {animation.animatedPins.map((pin) => {
                  const left = Math.max(0, Math.min(100, (pin.startTime / dur) * 100));
                  return (
                    <div
                      key={pin.id}
                      style={{ left: `${left}%`, width: `${Math.max(4, 100 - left)}%`, backgroundColor: pin.color }}
                      className="absolute top-[2px] h-2 rounded-[2px] opacity-80 text-[8px] leading-[8px] px-1 text-[#09100B] font-bold truncate"
                    >
                      {pin.label}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
