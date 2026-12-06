import React, { useState, useEffect, lazy, Suspense } from "react";
import { ArrowUp } from "lucide-react";
import { Navbar } from "./components/Navbar";
import { Hero } from "./features/event/components/Hero";
import { Ticker } from "./features/event/components/Ticker";
import { ThankYou } from "./features/event/components/ThankYou";
import { About } from "./features/event/components/About";
import { Benefits } from "./features/event/components/Benefits";
import { Agenda } from "./features/event/components/Agenda";
import { Speakers } from "./features/event/components/Speakers";
import { Venue } from "./features/event/components/Venue";
import { Team } from "./features/event/components/Team";
import { Partners } from "./features/event/components/Partners";
import { FAQ } from "./features/event/components/FAQ";
import { Footer } from "./components/Footer";
import { Attendee } from "./types";
import { useGsapLenis } from "./hooks/useGsapLenis";

// Route-level code splitting so the landing page never downloads Three.js, jsQR, or Admin/Registration code upfront
const RegistrationPage = lazy(() =>
  import("./features/registration/components/RegistrationPage").then((m) => ({
    default: m.RegistrationPage,
  })),
);
const TicketPassPage = lazy(() =>
  import("./features/registration/components/TicketPassPage").then((m) => ({
    default: m.TicketPassPage,
  })),
);
const CodeOfConductPage = lazy(() =>
  import("./features/event/components/CodeOfConductPage").then((m) => ({
    default: m.CodeOfConductPage,
  })),
);
const FeedbackPage = lazy(() =>
  import("./features/feedback/components/FeedbackPage").then((m) => ({
    default: m.FeedbackPage,
  })),
);
const AdminPortalPage = lazy(() =>
  import("./features/admin/components/AdminPortalPage").then((m) => ({
    default: m.AdminPortalPage,
  })),
);
const AdminScannerPage = lazy(() =>
  import("./features/admin/components/AdminScannerPage").then((m) => ({
    default: m.AdminScannerPage,
  })),
);
const AdminEmailSenderPage = lazy(() =>
  import("./features/admin/components/AdminEmailSenderPage").then((m) => ({
    default: m.AdminEmailSenderPage,
  })),
);
const AdminProtectedRoute = lazy(() =>
  import("./features/admin/components/AdminProtectedRoute").then((m) => ({
    default: m.AdminProtectedRoute,
  })),
);

const RouteLoadingFallback: React.FC = () => (
  <div className="min-h-screen bg-[#090D16] flex items-center justify-center">
    <div className="h-9 w-9 animate-spin rounded-full border-2 border-aws-purple border-t-transparent" />
  </div>
);

type AppRoute =
  | "home"
  | "codeofconduct"
  | "admin"
  | "email-sender"
  | "register"
  | "feedback"
  | "scanner"
  | "ticket";

interface RouteState {
  route: AppRoute;
  ticketId?: string;
}

export const extractTicketId = (
  pathname: string,
  search: string,
  hash: string,
): string | null => {
  const decodedPath = decodeURIComponent(pathname);

  // 1. /ticketid=[id] or /ticketid/[id]
  const matchTicketId = decodedPath.match(/^\/ticketid[=/]([a-zA-Z0-9_-]+)/i);
  if (matchTicketId && matchTicketId[1]) {
    return matchTicketId[1];
  }

  // 2. /ticket/[id]
  const matchTicket = decodedPath.match(/^\/ticket\/([a-zA-Z0-9_-]+)/i);
  if (matchTicket && matchTicket[1]) {
    return matchTicket[1];
  }

  // 3. Search parameters: ?ticketid=... or ?ticket=... or ?id=...
  if (search) {
    const params = new URLSearchParams(search);
    const id =
      params.get("ticketid") || params.get("ticket") || params.get("id");
    if (id) return id.trim();
  }

  // 4. Hash parameters: #ticketid=... or #/ticketid=... or #ticket=...
  if (hash) {
    const cleanHash = hash.replace(/^#\/?/, "");
    const matchHash = cleanHash.match(/^ticketid[=/]([a-zA-Z0-9_-]+)/i);
    if (matchHash && matchHash[1]) {
      return matchHash[1];
    }
    const hashParams = new URLSearchParams(
      cleanHash.includes("?") ? cleanHash.split("?")[1] : cleanHash,
    );
    const id = hashParams.get("ticketid") || hashParams.get("ticket");
    if (id) return id.trim();
  }

  return null;
};

const detectRoute = (
  pathname: string,
  search: string,
  hash: string,
): RouteState => {
  const p = pathname.toLowerCase().replace(/\/$/, "");
  const h = hash.toLowerCase();

  const ticketId = extractTicketId(pathname, search, hash);
  if (ticketId) {
    return { route: "ticket", ticketId };
  }

  if (p === "/ticket" || h === "#ticket" || h === "#/ticket") {
    return { route: "ticket" };
  }

  if (p === "/scanner" || h === "#scanner" || h === "#/scanner") {
    return { route: "scanner" };
  }

  if (
    p === "/email-sender" ||
    p === "/admin/emails" ||
    p === "/admin/email-sender" ||
    h === "#email-sender" ||
    h === "#/email-sender"
  ) {
    return { route: "email-sender" };
  }

  if (p === "/admin" || h === "#admin" || h === "#/admin") {
    return { route: "admin" };
  }

  if (
    p === "/codeofconduct" ||
    p === "/code-of-conduct" ||
    h === "#codeofconduct" ||
    h === "#/codeofconduct" ||
    h === "#code-of-conduct" ||
    h === "#/code-of-conduct"
  ) {
    return { route: "codeofconduct" };
  }

  if (p === "/feedback" || h === "#feedback" || h === "#/feedback") {
    return { route: "feedback" };
  }

  if (p === "/register" || h === "#register" || h === "#/register") {
    return { route: "register" };
  }

  return { route: "home" };
};

export default function App() {
  const [attendee, setAttendee] = useState<Attendee | null>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [routeState, setRouteState] = useState<RouteState>(() => {
    if (typeof window !== "undefined") {
      return detectRoute(
        window.location.pathname,
        window.location.search,
        window.location.hash,
      );
    }
    return { route: "home" };
  });

  const currentRoute = routeState.route;
  const activeTicketId = routeState.ticketId;

  // Initialize GSAP ScrollTrigger and Lenis smooth scrolling
  const lenisRef = useGsapLenis();

  // Listen to browser navigation back/forward and hash changes
  useEffect(() => {
    const handlePopState = () => {
      setRouteState(
        detectRoute(
          window.location.pathname,
          window.location.search,
          window.location.hash,
        ),
      );
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("hashchange", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("hashchange", handlePopState);
    };
  }, []);

  // Synchronize dynamic Page Title, Meta Description, Canonical, Hreflang & Robots for Search Engines
  useEffect(() => {
    const setMeta = (
      attr: "name" | "property",
      key: string,
      content: string,
    ) => {
      let el = document.querySelector(
        `meta[${attr}="${key}"]`,
      ) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
    };

    const setLinkHref = (selector: string, attrs: Record<string, string>) => {
      let el = document.querySelector(selector) as HTMLLinkElement | null;
      if (!el) {
        el = document.createElement("link");
        document.head.appendChild(el);
      }
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
      }
    };

    const BASE = "https://reinvent.awssbgdhule.in";
    const INDEX_ROBOTS =
      "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
    const NOINDEX = "noindex, nofollow";

    const applyIndexableSeo = (
      url: string,
      title: string,
      description: string,
    ) => {
      document.title = title;
      setMeta("name", "description", description);
      setMeta("name", "robots", INDEX_ROBOTS);
      setMeta("property", "og:url", url);
      setMeta("property", "og:title", title);
      setMeta("property", "og:description", description);
      setMeta("name", "twitter:url", url);
      setMeta("name", "twitter:title", title);
      setMeta("name", "twitter:description", description);
      setLinkHref('link[rel="canonical"]', { rel: "canonical", href: url });
      for (const lang of ["en-in", "en", "x-default"]) {
        setLinkHref(`link[rel="alternate"][hreflang="${lang}"]`, {
          rel: "alternate",
          hreflang: lang,
          href: url,
        });
      }
    };

    switch (routeState.route) {
      case "home":
        applyIndexableSeo(
          `${BASE}/`,
          "AWS re:Invent Dhule 2026 | Watch & Build Party · AWS Student Builder Group",
          "AWS re:Invent Dhule 2026: Official Watch & Build Party concluded on Friday, 04 December 2026 at Hotel Anand Regency Riverfront. Featuring keynote screenings, Multi-Agent Systems on AWS session by Abhishek Maurya, live Kahoot battles, buffet lunch, and post-event certificates.",
        );
        break;
      case "register":
        applyIndexableSeo(
          `${BASE}/register`,
          "Registrations Closed · AWS re:Invent Watch & Build Party Dhule 2026",
          "AWS re:Invent Watch & Build Party Dhule 2026 concluded on 04 December 2026. Registrations are closed. Checked-in attendees can submit feedback and claim their certificate.",
        );
        break;
      case "feedback":
        applyIndexableSeo(
          `${BASE}/feedback`,
          "Feedback & Certificate · AWS re:Invent Watch & Build Party Dhule 2026",
          "Share your post-event feedback for AWS re:Invent Watch & Build Party Dhule 2026 and unlock your verified Certificate of Participation.",
        );
        break;
      case "codeofconduct":
        applyIndexableSeo(
          `${BASE}/codeofconduct`,
          "Code of Conduct · AWS re:Invent Dhule 2026",
          "Official Code of Conduct, Terms & Conditions, and attendee guidelines for AWS re:Invent Watch & Build Party Dhule 2026 hosted by AWS Student Builder Group Dhule.",
        );
        break;
      case "ticket":
        document.title = routeState.ticketId
          ? `Event Pass #${routeState.ticketId} · AWS re:Invent Dhule 2026`
          : "Digital Event Pass · AWS re:Invent Dhule 2026";
        setMeta("name", "robots", NOINDEX);
        break;
      case "admin":
        document.title = "Organizer Admin Portal · AWS re:Invent Dhule 2026";
        setMeta("name", "robots", NOINDEX);
        break;
      case "email-sender":
        document.title = "Bulk Email Sender · AWS re:Invent Dhule 2026";
        setMeta("name", "robots", NOINDEX);
        break;
      case "scanner":
        document.title = "Reception QR Scanner · AWS re:Invent Dhule 2026";
        setMeta("name", "robots", NOINDEX);
        break;
      default:
        document.title = "AWS re:Invent Watch & Build Party Dhule 2026";
        setMeta("name", "robots", INDEX_ROBOTS);
    }
  }, [routeState]);

  const navigateToHome = () => {
    if (
      window.location.pathname !== "/" ||
      window.location.hash ||
      window.location.search
    ) {
      window.history.pushState({}, "", "/");
    }
    setRouteState({ route: "home" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navigateToCodeOfConduct = () => {
    if (window.location.pathname !== "/codeofconduct") {
      window.history.pushState({}, "", "/codeofconduct");
    }
    setRouteState({ route: "codeofconduct" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navigateToAdmin = () => {
    if (window.location.pathname !== "/admin") {
      window.history.pushState({}, "", "/admin");
    }
    setRouteState({ route: "admin" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navigateToRegister = () => {
    if (window.location.pathname !== "/register") {
      window.history.pushState({}, "", "/register");
    }
    setRouteState({ route: "register" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navigateToFeedback = () => {
    if (window.location.pathname !== "/feedback" || window.location.search) {
      window.history.pushState({}, "", "/feedback");
    }
    setRouteState({ route: "feedback" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navigateToScanner = () => {
    if (window.location.pathname !== "/scanner") {
      window.history.pushState({}, "", "/scanner");
    }
    setRouteState({ route: "scanner" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navigateToEmailSender = () => {
    if (window.location.pathname !== "/email-sender") {
      window.history.pushState({}, "", "/email-sender");
    }
    setRouteState({ route: "email-sender" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navigateToTicket = (ticketId?: string) => {
    const targetUrl = ticketId ? `/ticketid=${ticketId}` : "/ticket";
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({}, "", targetUrl);
    }
    setRouteState({ route: "ticket", ticketId });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Intercept any clicks on /admin, /scanner, /ticket, /ticketid=..., /codeofconduct, /register or back to home
  useEffect(() => {
    const handleGlobalLinkClicks = (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const anchor = (e.target as HTMLElement).closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href) return;

      if (href === "/admin" || href === "#/admin" || href === "#admin") {
        e.preventDefault();
        navigateToAdmin();
      } else if (
        href === "/email-sender" ||
        href === "/admin/emails" ||
        href === "#/email-sender"
      ) {
        e.preventDefault();
        navigateToEmailSender();
      } else if (
        href === "/scanner" ||
        href === "#/scanner" ||
        href === "#scanner"
      ) {
        e.preventDefault();
        navigateToScanner();
      } else if (
        href === "/ticket" ||
        href === "#/ticket" ||
        href === "#ticket" ||
        href.startsWith("/ticketid=") ||
        href.startsWith("/ticket/")
      ) {
        e.preventDefault();
        const extracted = extractTicketId(href, "", "");
        navigateToTicket(extracted || undefined);
      } else if (href === "/codeofconduct" || href === "/code-of-conduct") {
        e.preventDefault();
        navigateToCodeOfConduct();
      } else if (
        href === "/feedback" ||
        href === "#feedback" ||
        href === "#/feedback"
      ) {
        e.preventDefault();
        navigateToFeedback();
      } else if (
        href === "/register" ||
        href === "#register" ||
        href === "#/register"
      ) {
        e.preventDefault();
        navigateToRegister();
      } else if (href.startsWith("/#") && currentRoute !== "home") {
        e.preventDefault();
        const hashTarget = href.slice(1);
        window.history.pushState({}, "", href);
        setRouteState({ route: "home" });
        requestAnimationFrame(() => {
          setTimeout(() => {
            document.querySelector(hashTarget)?.scrollIntoView({ behavior: "smooth" });
          }, 80);
        });
      } else if (href === "/" && currentRoute !== "home") {
        e.preventDefault();
        navigateToHome();
      }
    };
    document.addEventListener("click", handleGlobalLinkClicks);
    return () => document.removeEventListener("click", handleGlobalLinkClicks);
  }, [currentRoute]);

  // Monitor scroll for Back to Top Button
  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 350);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToTop = () => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, {
        duration: 1.4,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Load registered attendee from local storage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem("aws_reinvent_dhule_attendee");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (!parsed.status) parsed.status = "pending";
        if (!parsed.builderId) parsed.builderId = "builder-aws";
        if (!parsed.phone) parsed.phone = "9890991510";
        setAttendee(parsed);
      }
    } catch (e) {
      console.warn("Could not read saved attendee from localStorage", e);
    }
  }, []);

  const handleRegisterSuccess = (newAttendee: Attendee) => {
    setAttendee(newAttendee);
    try {
      localStorage.setItem(
        "aws_reinvent_dhule_attendee",
        JSON.stringify(newAttendee),
      );
    } catch (e) {
      console.warn("Could not save attendee to localStorage", e);
    }
  };

  // Dedicated /scanner Route (Admin QR Camera Scanner)
  if (currentRoute === "scanner") {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <AdminScannerPage
          onNavigateHome={navigateToHome}
          onNavigateAdminPortal={navigateToAdmin}
        />
      </Suspense>
    );
  }

  // Dedicated /ticket or /ticketid=[id] Route (Digital Pass & 3D Lanyard View)
  if (currentRoute === "ticket") {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <TicketPassPage
          ticketId={activeTicketId || ""}
          onNavigateHome={navigateToHome}
        />
      </Suspense>
    );
  }

  // Dedicated /feedback Route (Post-Event Feedback &  Certificate)
  if (currentRoute === "feedback") {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <FeedbackPage onBack={navigateToHome} />
      </Suspense>
    );
  }

  // Dedicated /register Route (Event Concluded / Registrations Closed)
  if (currentRoute === "register") {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <RegistrationPage
          attendee={attendee}
          onRegisterSuccess={handleRegisterSuccess}
          onNavigateHome={navigateToHome}
        />
      </Suspense>
    );
  }

  // Protected Admin Portal Route
  if (currentRoute === "admin") {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <AdminProtectedRoute onNavigateHome={navigateToHome}>
          {({ token, onLogout }) => (
            <AdminPortalPage
              onNavigateHome={navigateToHome}
              onNavigateScanner={navigateToScanner}
              onNavigateEmailSender={navigateToEmailSender}
              token={token}
              onLogout={onLogout}
            />
          )}
        </AdminProtectedRoute>
      </Suspense>
    );
  }

  // Protected Bulk Email Sender Route
  if (currentRoute === "email-sender") {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <AdminProtectedRoute onNavigateHome={navigateToHome}>
          {({ token, onLogout }) => (
            <AdminEmailSenderPage
              onNavigateHome={navigateToHome}
              onNavigateAdminPortal={navigateToAdmin}
              token={token}
              onLogout={onLogout}
            />
          )}
        </AdminProtectedRoute>
      </Suspense>
    );
  }

  if (currentRoute === "codeofconduct") {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <CodeOfConductPage
          onNavigateHome={navigateToHome}
          onScrollToRegister={navigateToRegister}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[#090D16] text-[#F3F4F6] selection:bg-aws-purple/30 selection:text-white flex flex-col">
      {/* Scroll Progress Bar at the top of the viewport */}
      <div
        id="scroll-progress"
        className="fixed top-0 left-0 right-0 h-[3px] z-50 origin-left scale-x-0"
        style={{
          background:
            "linear-gradient(90deg, #3FB1FF, #FF57E8, #05E08A, #FF9F1C, #AB5CFF)",
        }}
      />

      {/* Top Navigation */}
      <Navbar onScrollToRegister={navigateToRegister} />

      {/* Main Content Sections (Clean Landing Stream without embedded registration form) */}
      <main className="flex-1">
        <Hero onScrollToRegister={navigateToRegister} />

        <Ticker />

        <ThankYou />

        <About />

        <Benefits onScrollToRegister={navigateToRegister} />

        <Agenda />

        <Speakers />

        <Venue />

        <Team />

        <Partners />

        <FAQ />
      </main>

      {/* Footer */}
      <Footer />

      {/* Sticky Bottom-Right Back to Top Button */}
      {showBackToTop && (
        <div className="fixed bottom-6 right-6 z-40 transition-all duration-300">
          <button
            onClick={scrollToTop}
            aria-label="Back to top"
            className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-[#0E1526]/90 hover:bg-[#1a233a] border border-slate-700/80 hover:border-aws-blue/60 text-slate-200 hover:text-white shadow-2xl backdrop-blur-md transition-all active:scale-90 cursor-pointer group"
          >
            <ArrowUp className="h-5 w-5 transition-transform group-hover:-translate-y-0.5 text-aws-blue" />
          </button>
        </div>
      )}
    </div>
  );
}
