import React from 'react';
import { Handshake, HeartHandshake, Building2, Sparkles, Mail, ArrowUpRight } from 'lucide-react';
import { EVENT_DETAILS } from '../data/eventData';

interface Partner {
  id: string;
  name: string;
  category: string;
  categoryBadgeColor: string;
  logo: string;
  logoAlt: string;
  description: string;
  website?: string;
  accent: string;
}

const PARTNERS: Partner[] = [
  {
    id: 'arif',
    name: 'ARIF (AI Research and Innovation Forum)',
    category: 'Community Partner',
    categoryBadgeColor: 'text-aws-green border-aws-green/30 bg-aws-green/10',
    logo: '/ARIF-white.png',
    logoAlt: 'ARIF — AI Research and Innovation Forum Community Partner',
    description: 'Empowering regional startups, rural entrepreneurship, and supporting student innovators across North Maharashtra.',
    accent: '#05E08A',
  },
  {
    id: 'awssbg',
    name: 'AWS Student Builder Group Dhule',
    category: 'Organizing Host',
    categoryBadgeColor: 'text-aws-blue border-aws-blue/30 bg-aws-blue/10',
    logo: '/AWS_Builder.png',
    logoAlt: 'AWS Student Builder Group Dhule — Official Organizing Group',
    description: 'Official collegiate developer community driving hands-on cloud skills, certifications, and architectural workshops.',
    accent: '#3FB1FF',
  },
];

export const Partners: React.FC = () => {
  return (
    <section id="partners" className="relative py-20 lg:py-28 border-b border-slate-800/80 bg-[#0A0F1D] overflow-hidden">
      {/* Background ambient lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/3 -z-10 h-96 w-96 rounded-full bg-aws-green/10 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 right-1/4 -z-10 h-96 w-96 rounded-full bg-aws-blue/10 blur-[130px]"
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-aws-green">
            <Handshake className="h-3.5 w-3.5 text-aws-green" />
            <span>07 · Sponsors &amp; Partners</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>Ecosystem Collaborators</span>
          </div>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
            Backed by Visionary <span className="text-aws-green">Sponsors &amp; Partners.</span>
          </h2>
          <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed">
            We are proud to partner with leading developer marketing agencies, incubation centers, and tech communities who empower student builders across Khandesh.
          </p>
        </div>

        {/* Powered By / Featured Title Sponsor Spotlight */}
        <div className="mt-12 max-w-4xl mx-auto">
          <div className="group relative overflow-hidden rounded-2xl border border-aws-orange/30 bg-linear-to-br from-[#0E1526]/95 via-[#131C33] to-[#0E1526]/95 p-6 sm:p-8 shadow-2xl transition-all duration-300 hover:border-aws-orange/60 hover:-translate-y-1">
            {/* Top gradient accent stripe */}
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-linear-to-r from-aws-orange via-aws-magenta to-aws-purple" />

            <div className="flex flex-col md:flex-row md:items-center gap-6 sm:gap-8">
              {/* Left: Powered By + Hackmamba Logo Card */}
              <div className="md:w-72 shrink-0 flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono font-bold uppercase tracking-wider border text-aws-orange border-aws-orange/40 bg-aws-orange/15">
                    <Sparkles className="h-3 w-3" />
                    <span>Powered By · Title Sponsor</span>
                  </span>
                </div>

                <a
                  href="https://hackmamba.io"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-28 sm:h-32 w-full items-center justify-center rounded-xl border border-white/10 bg-slate-950/80 p-5 group-hover:border-aws-orange/40 transition-colors"
                  aria-label="Visit Hackmamba website"
                >
                  <img
                    src="/Hackmamba-white.png"
                    alt="Hackmamba — Official Title Sponsor (Powered By Hackmamba)"
                    loading="lazy"
                    decoding="async"
                    className="max-h-full max-w-full object-contain filter drop-shadow-md transition-transform duration-300 group-hover:scale-105"
                  />
                </a>
              </div>

              {/* Right: Official Hackmamba Description & CTA */}
              <div className="flex-1 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-2xl font-extrabold text-white group-hover:text-aws-orange transition-colors">
                    Hackmamba
                  </h3>
                  <span className="text-[11px] font-mono font-semibold text-slate-400">
                    Official Event Sponsor
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Hackmamba is a developer marketing agency for cloud, AI and infrastructure companies that want to acquire developers and builders. We help teams launch and grow through strategy, technical content, documentation, DevRel, paid media and champion campaigns. Since 2021, OpenRouter, Databricks, Mintlify, Cloudinary, Auth0 and 50+ other devtool companies have trusted us, and our programs have influenced over $400M in pipeline .
                </p>

                <div className="pt-1">
                  <a
                    href="https://hackmamba.io"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-aws-orange/35 bg-aws-orange/10 hover:bg-aws-orange/20 px-3.5 py-2 text-xs font-mono font-bold text-aws-orange hover:text-white transition-all"
                  >
                    <span>Learn more at hackmamba.io</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Community Partners Grid */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 max-w-4xl mx-auto gap-6 sm:gap-8 items-stretch">
          {PARTNERS.map((partner) => {
            return (
              <div
                key={partner.id}
                className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0E1526]/85 p-6 sm:p-7 shadow-xl transition-all duration-300 hover:border-slate-600 hover:bg-[#0E1526] hover:-translate-y-1.5"
              >
                {/* Top accent bar */}
                <div
                  className="absolute top-0 left-0 right-0 h-1.5 transition-all duration-300"
                  style={{ backgroundColor: partner.accent }}
                />

                <div className="space-y-6">
                  {/* Category Pill */}
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono font-bold uppercase tracking-wider border ${partner.categoryBadgeColor}`}
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>{partner.category}</span>
                    </span>
                  </div>

                  {/* Logo Display Box */}
                  <div className="relative flex h-32 sm:h-36 w-full items-center justify-center rounded-xl border border-slate-700/60 bg-slate-950/70 p-5 group-hover:border-slate-500/70 transition-colors">
                    <img
                      src={partner.logo}
                      alt={partner.logoAlt}
                      loading="lazy"
                      decoding="async"
                      className="max-h-full max-w-full object-contain filter drop-shadow-md transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>

                  {/* Partner Details */}
                  <div className="space-y-2">
                    <h3 className="text-xl font-bold text-white group-hover:text-aws-green transition-colors">
                      {partner.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {partner.description}
                    </p>
                  </div>
                </div>

                {/* Bottom Card Footer */}
                <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs font-mono text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <HeartHandshake className="h-3.5 w-3.5" style={{ color: partner.accent }} />
                    <span className="font-semibold text-slate-300">Official Supporter</span>
                  </span>
                  <span className="text-[11px] text-slate-500">Dhule 2026</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Sponsor & Partner Invitation Banner */}
        <div className="mt-14 rounded-2xl border border-white/10 bg-linear-to-br from-[#0E1526] via-[#111A2E] to-[#0E1526] p-6 sm:p-8 lg:p-10 shadow-2xl relative overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-aws-green/10 blur-3xl pointer-events-none"
          />

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-mono font-semibold text-aws-green uppercase">
                <Building2 className="h-4 w-4" />
                <span>Partner with AWS re:Invent Dhule</span>
              </div>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Interested in supporting or sponsoring the event?
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Reach over 300+ passionate student developers, cloud builders, and faculty across Khandesh. Connect with our team to explore community partnerships, developer goodies sponsorship, or recruitment access.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href={`mailto:${EVENT_DETAILS.contactEmail}?subject=Sponsorship%20%26%20Partnership%20Inquiry%20-%20AWS%20re%3AInvent%20Dhule%202026`}
                className="inline-flex items-center gap-2 rounded-xl bg-linear-to-r from-aws-green to-aws-blue px-6 py-3.5 text-xs sm:text-sm font-bold text-slate-950 transition-all hover:scale-105 active:scale-95 shadow-lg shadow-aws-green/20"
              >
                <Mail className="h-4 w-4" />
                <span>Become a Partner / Sponsor</span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
