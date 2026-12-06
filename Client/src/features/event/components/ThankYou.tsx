import React from 'react';

export const ThankYou: React.FC = () => {
  return (
    <section
      id="thank-you"
      aria-label="Event Concluded Thank You"
      className="relative overflow-hidden border-b border-slate-800/80 bg-[#07090F] py-20 sm:py-24 lg:py-32"
    >
      {/* Subtle Grid & Warm Orange Ambient Glow */}
      <div
        aria-hidden="true"
        className="banner-grid-overlay pointer-events-none absolute inset-0 opacity-70"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,153,0,0.10)_0%,rgba(9,13,22,0)_65%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -z-0 h-56 w-[440px] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF9900]/12 blur-[110px]"
      />

      <div className="relative z-10 mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
        <p className="mb-3 font-mono text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-aws-orange/90">
          Event Concluded · 04 December 2026
        </p>

        {/* Gradient Bold Italic "THANK YOU" Heading */}
        <h2
          className="inline-block pr-2 font-display text-5xl font-black italic uppercase tracking-tight sm:text-6xl md:text-7xl lg:text-8xl bg-clip-text text-transparent drop-shadow-[0_6px_28px_rgba(63,177,255,0.18)] select-none"
          style={{
            backgroundImage:
              'linear-gradient(90deg, #3FB1FF 0%, #AB5CFF 25%, #FF57E8 50%, #FF9F1C 75%)',
          }}
        >
          THANK YOU
        </h2>

        {/* Iconic AWS Orange Smile Arrow */}
        <div className="mx-auto mt-3 sm:mt-4 w-full max-w-[300px] sm:max-w-[390px] md:max-w-[440px]">
          <svg
            viewBox="0 0 448 108"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="h-auto w-full drop-shadow-[0_8px_24px_rgba(255,153,0,0.28)]"
          >
            <path
              d="M 16 18 C 122 76, 268 86, 405 30 C 410 28, 412 34, 407 37 C 272 110, 120 98, 12 23 C 9 21, 12 16, 16 18 Z"
              fill="#FF9900"
            />
            <path
              d="M 358 24 Q 396 15 426 19 Q 418 50 400 80"
              stroke="#FF9900"
              strokeWidth="11"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Appreciation Copy */}
        <p className="mx-auto mt-8 sm:mt-10 max-w-2xl font-mono text-xs sm:text-sm md:text-[15px] uppercase tracking-[0.1em] leading-relaxed text-slate-300">
          To all our attendees, speakers, sponsors, volunteers,
          <br className="hidden sm:inline" />{' '}
          and the vibrant developer community — thank you for
          <br className="hidden sm:inline" />{' '}
          making <strong className="font-extrabold text-white">AWS re:Invent Dhule 2026</strong> unforgettable!
        </p>

        {/* Post-Event Feedback & Certificate CTA */}
        <div className="mt-8 sm:mt-10 flex flex-wrap items-center justify-center gap-3.5">
          <a
            href="/feedback"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF9900] via-[#FF57E8] to-[#AB5CFF] p-[1.5px] shadow-[0_0_28px_rgba(255,153,0,0.22)] transition-transform hover:scale-[1.03]"
          >
            <span className="inline-flex items-center gap-2 rounded-full bg-[#090D16] px-6 py-3 text-xs sm:text-sm font-bold tracking-wide text-white transition-colors hover:bg-[#111827]">
              Submit Feedback &amp; Claim Certificate
              <span aria-hidden="true" className="text-[#FF9900]">→</span>
            </span>
          </a>
          <a
            href="/ticket"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-3 text-xs sm:text-sm font-semibold text-slate-300 transition-colors hover:border-white/30 hover:text-white"
          >
            Find Pass ID
          </a>
        </div>
      </div>
    </section>
  );
};
