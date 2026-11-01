import React, { useState } from 'react';
import { LessonVideo, LessonVideoChapter } from '../../types';
import {
  Play,
  ExternalLink,
  Clock,
  Sparkles,
  Maximize2,
  Minimize2,
  CheckCircle2,
  Bookmark,
  Share2,
  Check,
  Film
} from 'lucide-react';

interface LessonVideoLectureProps {
  video: LessonVideo;
  lessonTitle: string;
  trackSlug?: string;
  defaultExpanded?: boolean;
}

export const LessonVideoLecture: React.FC<LessonVideoLectureProps> = ({
  video,
  lessonTitle,
  trackSlug,
  defaultExpanded = true,
}) => {
  const [isPlaying, setIsPlaying] = useState<boolean>(defaultExpanded);
  const [activeChapter, setActiveChapter] = useState<LessonVideoChapter | null>(null);
  const [currentStartSeconds, setCurrentStartSeconds] = useState<number>(0);
  const [isTheaterMode, setIsTheaterMode] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const youtubeUrl = `https://www.youtube.com/watch?v=${video.youtubeVideoId}`;
  const embedBaseUrl = `https://www.youtube-nocookie.com/embed/${video.youtubeVideoId}?rel=0&modestbranding=1&enablejsapi=1`;
  const embedUrl = currentStartSeconds > 0
    ? `${embedBaseUrl}&start=${currentStartSeconds}&autoplay=1`
    : `${embedBaseUrl}${isPlaying ? '&autoplay=1' : ''}`;

  const handleSeek = (chapter: LessonVideoChapter) => {
    setActiveChapter(chapter);
    setCurrentStartSeconds(chapter.seconds);
    setIsPlaying(true);
  };

  const handleShare = () => {
    try {
      navigator.clipboard.writeText(youtubeUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { }
  };

  return (
    <div className={`transition-all duration-300 ${isTheaterMode ? 'w-full' : ''}`}>
      <div className="rounded-3xl bg-card border border-border/60 shadow-lg overflow-hidden backdrop-blur-md">
        {/* Header Bar */}
        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border-b border-border/40 bg-muted/20">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-red-600/10 dark:bg-red-500/20 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0 border border-red-500/20">
              <Film className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                  YouTube Masterclass
                </span>
                <span className="text-muted-foreground/40">•</span>
                <span className="text-xs font-medium text-foreground flex items-center gap-1">
                  {video.channelName}
                  <CheckCircle2 className="w-3 h-3 text-blue-500 inline fill-blue-500/10" />
                </span>
              </div>
              <h3 className="text-xs sm:text-sm font-bold text-foreground line-clamp-1 mt-0.5">
                {video.title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-background border border-border/60 text-[11px] font-mono text-muted-foreground flex items-center gap-1.5">
              <Clock className="w-3 h-3 text-red-500" />
              <span>{video.duration}</span>
            </span>

            <button
              onClick={() => setIsTheaterMode(!isTheaterMode)}
              className="p-2 rounded-xl bg-background border border-border/60 text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
              title={isTheaterMode ? 'Standard width' : 'Theater wide mode'}
            >
              {isTheaterMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            <button
              onClick={handleShare}
              className="p-2 rounded-xl bg-background border border-border/60 text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
              title="Copy YouTube video link"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Share2 className="w-3.5 h-3.5" />}
            </button>

            <a
              href={youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <span>Watch on YouTube</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* 16:9 Video Embed Player */}
        <div className="relative aspect-video w-full bg-black overflow-hidden group">
          {isPlaying ? (
            <iframe
              key={`${video.youtubeVideoId}-${currentStartSeconds}`}
              src={embedUrl}
              title={video.title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : (
            <div
              onClick={() => setIsPlaying(true)}
              className="relative w-full h-full cursor-pointer overflow-hidden flex items-center justify-center group/poster"
            >
              <img
                src={`https://img.youtube.com/vi/${video.youtubeVideoId}/maxresdefault.jpg`}
                onError={(e) => {
                  // Fallback to hqdefault if maxres is missing
                  (e.target as HTMLImageElement).src = `https://img.youtube.com/vi/${video.youtubeVideoId}/hqdefault.jpg`;
                }}
                alt={video.title}
                className="w-full h-full object-cover transition-transform duration-500 group-hover/poster:scale-105 filter brightness-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/30" />

              {/* Glowing Play Button */}
              <div className="relative z-10 flex flex-col items-center gap-3">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-red-600 group-hover/poster:bg-red-500 text-white flex items-center justify-center shadow-2xl transition-all duration-300 group-hover/poster:scale-110">
                  <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-current ml-1" />
                </div>
                <div className="text-center px-4">
                  <p className="text-white text-xs sm:text-sm font-bold drop-shadow-md">
                    Start Video Lecture
                  </p>
                  <p className="text-neutral-300 text-[11px] drop-shadow-sm mt-0.5">
                    Click to load lecture ({video.duration})
                  </p>
                </div>
              </div>

              {/* Duration Badge */}
              <div className="absolute bottom-4 right-4 px-2.5 py-1 rounded-lg bg-black/80 text-white text-xs font-mono font-bold backdrop-blur-sm">
                {video.duration}
              </div>
            </div>
          )}
        </div>

        {/* Chapter Navigation Chips */}
        {video.chapters && video.chapters.length > 0 && (
          <div className="p-4 sm:p-5 border-t border-border/40 bg-card space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-amber-500" />
                Interactive Chapter Timestamps
              </span>
              <span className="text-[10px] text-muted-foreground">
                Click any chapter to seek video
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {video.chapters.map((ch, idx) => {
                const isSelected = activeChapter?.time === ch.time;
                return (
                  <button
                    key={idx}
                    onClick={() => handleSeek(ch)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-red-600 text-white shadow-xs font-bold'
                        : 'bg-muted/60 hover:bg-muted text-foreground border border-border/50'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-80 bg-black/20 px-1.5 py-0.5 rounded-md">
                      {ch.time}
                    </span>
                    <span className="truncate max-w-[180px] sm:max-w-[240px]">{ch.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Video Summary Insights */}
        {video.summary && (
          <div className="p-4 sm:p-5 border-t border-border/40 bg-muted/10 flex items-start gap-3">
            <div className="w-7 h-7 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
              <Bookmark className="w-3.5 h-3.5" />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Lecture Synopsis
              </span>
              <p className="text-xs text-foreground/90 leading-relaxed">
                {video.summary}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
