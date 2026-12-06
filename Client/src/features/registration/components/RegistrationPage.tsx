import React, { useEffect } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarCheck,
  Ticket,
} from "lucide-react";
import { Attendee } from "../../../types";
import { Footer } from "../../../components/Footer";

interface RegistrationPageProps {
  attendee?: Attendee | null;
  onRegisterSuccess?: (attendee: Attendee) => void;
  onNavigateHome: () => void;
}

export const RegistrationPage: React.FC<RegistrationPageProps> = ({
  onNavigateHome,
}) => {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <div className="min-h-screen bg-[#090D16] text-[#F3F4F6] selection:bg-aws-purple/30 selection:text-white flex flex-col">
      {/* Top Hairline */}
      <div className="h-0.5 w-full bg-linear-to-r from-aws-blue/70 via-aws-magenta/70 to-aws-green/70" />

      {/* Top Bar */}
      <header className="sticky top-0 z-40 w-full border-b border-white/5 bg-linear-to-r from-[#090D16]/90 via-[#0C1222]/85 to-[#090D16]/90 backdrop-blur-xl shadow-lg shadow-black/20">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <a
              href="/"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onNavigateHome();
                }
              }}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer group"
            >
              <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1 text-aws-blue" />
              <span>Back to Event</span>
            </a>
          </div>

          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                onNavigateHome();
              }
            }}
            className="flex items-center shrink-0 cursor-pointer"
          >
            <img
              src="/AWS_reinvent-dark.png"
              alt="AWS re:Invent Dhule 2026"
              width={783}
              height={281}
              className="h-8 sm:h-9 md:h-12 w-auto object-contain"
            />
          </a>

          <div>
            <a
              href="/#agenda"
              className="inline-flex rounded-full border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-4 py-1.5 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              Event Agenda
            </a>
          </div>
        </div>
      </header>

      {/* Main Content Area: Event Over / Registrations Closed */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="w-full max-w-2xl rounded-3xl border border-white/10 bg-[#0E131D] p-7 sm:p-10 text-center shadow-2xl">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-aws-orange/30 bg-aws-orange/10 px-4 py-1.5 font-mono text-xs font-semibold uppercase tracking-widest text-aws-orange">
            <CalendarCheck className="h-4 w-4" />
            Event Concluded · 04 Dec 2026
          </div>

          <h1 className="mt-5 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            Registrations Are{" "}
            <span className="bg-linear-to-r from-[#3FB1FF] via-[#FF57E8] to-[#FF9F1C] bg-clip-text text-transparent">
              Now Closed
            </span>
          </h1>

          <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl mx-auto">
            <strong className="text-white">
              AWS re:Invent Watch &amp; Build Party Dhule 2026
            </strong>{" "}
            has officially concluded! Thank you to everyone who joined us at
            Hotel Anand Regency Riverfront.
          </p>

          <div className="mt-7 rounded-2xl border border-white/10 bg-[#090D16] p-5 text-left space-y-2 text-xs sm:text-sm text-slate-300">
            <p className="font-semibold text-white">Attended the event?</p>
            <p>
              Checked-in attendees can verify their Pass ID or registered Email
              to share event feedback and immediately download their Certificate
              of Participation.
            </p>
          </div>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <a
              href="/feedback"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#FF9900] to-[#FF9F1C] px-7 py-3 text-sm font-bold text-[#090D16] shadow-lg transition-transform hover:scale-[1.02]"
            >
              <Award className="h-4 w-4" />
              <span>Feedback &amp; Claim Certificate</span>
              <ArrowRight className="h-4 w-4" />
            </a>

            <a
              href="/ticket"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              <Ticket className="h-4 w-4 text-aws-blue" />
              <span>Pass Lookup</span>
            </a>
          </div>
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
};
