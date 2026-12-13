import { useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Headphones,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getAudioUrlInfo } from '../lib/scheduleUtils';

interface AudioRecordingPlayerProps {
  title: string;
  url: string;
  compact?: boolean;
}

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AudioRecordingPlayer({ title, url, compact = false }: AudioRecordingPlayerProps) {
  const audioInfo = getAudioUrlInfo(url);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [streamError, setStreamError] = useState(false);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setStreamError(true);
      }
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (nextTime: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const cycleRate = () => {
    const rates = [1, 1.25, 1.5, 2];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (audioRef.current) {
      audioRef.current.muted = next;
    }
  };

  return (
    <div
      className={`border border-slate-200 rounded-lg bg-slate-50 ${
        compact ? 'p-3.5 space-y-2.5' : 'p-5 space-y-3.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 min-w-0">
          <Headphones className="w-4 h-4 text-[#064E3B] shrink-0" />
          <span className="truncate">{title}</span>
        </div>

        <a
          href={audioInfo.downloadUrl}
          download
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#064E3B] text-white text-xs font-medium rounded-lg hover:bg-[#053e2f] shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{audioInfo.kind.startsWith('telegram') ? 'فتح / تحميل' : 'تحميل الصوت'}</span>
        </a>
      </div>

      {audioInfo.kind === 'drive' && (
        <iframe
          src={audioInfo.embedUrl}
          title={title}
          className="w-full h-20 rounded-md border border-slate-200 bg-white"
          allow="autoplay"
        />
      )}

      {audioInfo.kind === 'telegram-embed' && (
        <div className="space-y-2">
          <iframe
            src={audioInfo.embedUrl}
            title={title}
            className="w-full h-44 rounded-md border border-slate-200 bg-white"
          />
          <p className="text-[11px] text-slate-500">
            اضغط زر التشغيل داخل مشغل تليجرام أعلاه للاستماع مباشرة دون مغادرة المنصة.
          </p>
        </div>
      )}

      {audioInfo.kind === 'telegram-link' && (
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            هذا التسجيل الصوتي محفوظ في قناة تليجرام خاصة؛ اضغط الزر لتشغيله مباشرة.
          </p>
          <a
            href={audioInfo.downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#064E3B] text-white text-xs font-medium rounded-lg hover:bg-[#053e2f]"
          >
            <Play className="w-3.5 h-3.5" />
            <span>تشغيل التسجيل في تليجرام</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {audioInfo.kind === 'audio' && (
        <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-3 space-y-2">
          <audio
            ref={audioRef}
            src={audioInfo.streamUrl}
            preload="metadata"
            onLoadedMetadata={(e) => {
              setDuration(e.currentTarget.duration || 0);
              setStreamError(false);
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
            onEnded={() => setIsPlaying(false)}
            onPause={() => setIsPlaying(false)}
            onPlay={() => setIsPlaying(true)}
            onError={() => setStreamError(true)}
            className="hidden"
          />

          <div className="flex items-center gap-3" dir="ltr">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل التسجيل'}
              className="w-10 h-10 rounded-full bg-[#064E3B] text-white flex items-center justify-center hover:bg-[#053e2f] transition-colors shrink-0 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <div className="flex-1 flex items-center gap-2.5 min-w-0">
              <span className="text-[11px] font-mono text-slate-600 tabular-nums shrink-0">
                {formatAudioTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.5}
                value={duration ? currentTime : 0}
                onChange={(e) => handleSeek(Number(e.target.value))}
                disabled={!duration}
                aria-label="شريط التقدم الصوتي"
                className="w-full accent-[#064E3B] cursor-pointer"
              />
              <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                {formatAudioTime(duration)}
              </span>
            </div>

            <button
              type="button"
              onClick={cycleRate}
              className="px-2 py-1 border border-slate-200 rounded text-[11px] font-mono text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
              title="سرعة التشغيل"
            >
              {playbackRate}x
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
              className="p-1.5 text-slate-600 hover:text-slate-900 shrink-0 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          {streamError && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs text-amber-800">
              <span>تعذر بث هذا الرابط مباشرة في المتصفح؛ يمكنك فتحه أو تحميله مباشرة.</span>
              <a
                href={audioInfo.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#064E3B] underline"
              >
                <span>فتح رابط الصوت</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
