import React from 'react';
import { Linkedin, Github, Terminal } from 'lucide-react';
import { SPEAKERS } from '../data/eventData';

export const Speakers: React.FC = () => {
  return (
    <section id="speakers" className="relative py-16 md:py-24 border-b border-slate-800/80 bg-[#090D16]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-2xl mx-auto text-center">
          <div className="inline-flex items-center justify-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-aws-magenta">
            <span>04 · Keynote Speaker</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>Cloud Practitioner</span>
          </div>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
            Learn from who <span className="text-aws-magenta">builds and ships.</span>
          </h2>
          <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed">
            Our keynote technical session was led by an AWS Community Builder and Senior Cloud Engineer guiding builders through multi-agent cloud architectures on AWS.
          </p>
        </div>

        {/* Speakers Grid */}
        <div className="mt-12 grid grid-cols-1 max-w-xl mx-auto gap-6 sm:gap-8">
          {SPEAKERS.map((speaker) => {
            const initials = speaker.name
              .split(' ')
              .map((w: string) => w[0])
              .join('')
              .slice(0, 2);

            return (
              <div
                key={speaker.id}
                className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-800 bg-[#0E1526]/85 p-5 sm:p-6 shadow-2xl transition-all duration-300 hover:border-slate-600 hover:bg-[#0E1526] hover:-translate-y-1"
              >
                {/* Accent top stripe */}
                <div
                  className="absolute top-0 left-0 right-0 h-1.5 z-10"
                  style={{ backgroundColor: speaker.accent }}
                />

                <div className="space-y-5">
                  {/* Speaker Profile Photo in 5:4 Portrait Ratio (scaled down with max-width) */}
                  <div className="relative w-full max-w-70 sm:max-w-75 mx-auto aspect-4/5 overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-950 shadow-inner group-hover:border-slate-500/80 transition-colors">
                    {speaker.image && (
                      <img
                        src={speaker.image}
                        alt={`${speaker.name}${speaker.role ? ` — ${speaker.role}` : ''}${speaker.organization ? `, ${speaker.organization}` : ''} — AWS re:Invent Dhule 2026`}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover object-[center_18%] transition-transform duration-700 ease-out group-hover:scale-105"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                          if (fallback) fallback.style.display = 'flex';
                        }}
                      />
                    )}
                    <div
                      className={`${speaker.image ? 'hidden' : 'flex'} h-full w-full items-center justify-center font-bold font-mono text-5xl shadow-inner`}
                      style={{
                        backgroundColor: `${speaker.accent}20`,
                        color: speaker.accent,
                      }}
                    >
                      {initials}
                    </div>

                    {/* Gradient bottom scrim to ease transition into text */}
                    <div className="absolute inset-0 bg-linear-to-t from-[#0E1526] via-[#0E1526]/15 to-transparent pointer-events-none" />

                    {/* Status Badge in Top-Left */}
                    <div className="absolute top-3.5 left-3.5 z-10">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-aws-green/20 backdrop-blur-md border border-aws-green/40 px-3 py-1 text-[11px] font-mono font-bold text-aws-green tracking-wide shadow-md">
                        <span className="h-2 w-2 rounded-full bg-aws-green" />
                        <span>Keynote Speaker</span>
                      </span>
                    </div>

                    {/* Social Links in Top-Right */}
                    <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-1.5">
                      {speaker.linkedin && (
                        <a
                          href={speaker.linkedin}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-xl p-2.5 bg-black/70 backdrop-blur-md border border-white/15 text-slate-200 hover:text-white hover:bg-black/90 transition-all hover:scale-105 shadow-lg"
                          aria-label={`${speaker.name} LinkedIn`}
                        >
                          <Linkedin className="h-4 w-4" />
                        </a>
                      )}
                      {speaker.github && (
                        <a
                          href={speaker.github}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-xl p-2.5 bg-black/70 backdrop-blur-md border border-white/15 text-slate-200 hover:text-white hover:bg-black/90 transition-all hover:scale-105 shadow-lg"
                          aria-label={`${speaker.name} GitHub`}
                        >
                          <Github className="h-4 w-4" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Name, Role & Organization */}
                  <div className="space-y-1">
                    <h3 className="text-2xl sm:text-3xl font-extrabold text-white group-hover:text-aws-blue transition-colors tracking-tight">
                      {speaker.name}
                    </h3>
                    <div className="text-sm sm:text-base font-semibold text-aws-green">
                      {speaker.role}
                    </div>
                    <div className="text-xs text-slate-400 font-mono">
                      {speaker.organization}
                    </div>
                  </div>

                  {/* Bio */}
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed pt-1">
                    {speaker.bio}
                  </p>

                  {/* Talk / Session Highlight Card */}
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-1">
                    <div className="text-[11px] font-mono text-aws-blue font-semibold uppercase tracking-wider flex items-center gap-1.5">
                      <Terminal className="h-3.5 w-3.5 text-aws-blue" />
                      <span>Featured Session</span>
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-white leading-snug">
                      {speaker.topic}
                    </div>
                  </div>
                </div>

                {/* Tech & Certification Tags */}
                <div className="mt-6 pt-4 border-t border-slate-800/80 flex flex-wrap gap-1.5">
                  {speaker.tags.map((tag: string, i: number) => (
                    <span
                      key={i}
                      className={`text-[11px] font-mono px-3 py-1 rounded-lg ${
                        tag.includes('CKA') || tag.includes('Community Builder')
                          ? 'bg-[#FF9900]/15 text-[#FF9900] border border-[#FF9900]/30 font-semibold'
                          : 'text-slate-300 bg-slate-800/70 border border-slate-700/50'
                      }`}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
