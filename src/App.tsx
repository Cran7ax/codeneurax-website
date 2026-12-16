import { Suspense, lazy, useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AppProvider, POST_LOGIN_REDIRECT_KEY, useApp } from './context/AppContext';
import { useSmoothScroll } from './context/ScrollContext';
import { Layout } from './components/layout/Layout';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { EDITORIAL_EASE } from './components/ui/MotionPrimitives';
import { PageRouteSkeleton } from './components/ui/Skeleton';
import {
  LoginTransitionProvider,
  useLoginTransition,
} from './components/ui/LoginTransitionContext';
import { HomePage } from './pages/HomePage';
import {
  loadAiSparksPage,
  loadBuddyKidPage,
  loadCampusAmbassadorsPage,
  loadEventsPage,
  loadFeedPage,
  loadLibraryPage,
  loadPrivacyPage,
  loadServicesPage,
  loadTermsPage,
  loadWorkWithUsPage,
} from './routes/preload';

const FeedPage = lazy(loadFeedPage);
const EventsPage = lazy(loadEventsPage);
const AiSparksPage = lazy(loadAiSparksPage);
const WorkWithUsPage = lazy(loadWorkWithUsPage);
const CampusAmbassadorsPage = lazy(loadCampusAmbassadorsPage);
const BuddyKidPage = lazy(loadBuddyKidPage);
const ServicesPage = lazy(loadServicesPage);
const LibraryPage = lazy(loadLibraryPage);
const PrivacyPage = lazy(loadPrivacyPage);
const TermsPage = lazy(loadTermsPage);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);

const ROUTE_TITLES: Record<string, string> = {
  '/': 'CodeNeuraX | Student Engineering & AI Collective',
  '/login': 'Sign In | CodeNeuraX',
  '/feed': 'Opportunity Feed | CodeNeuraX',
  '/events': 'Events | CodeNeuraX',
  '/aispark': "AI Sparks '26 | CodeNeuraX",
  '/work-with-us': 'Work With Us | CodeNeuraX',
  '/campus-ambassadors': 'Campus Ambassadors | CodeNeuraX',
  '/buddykid': 'BuddyKid Squads | CodeNeuraX',
  '/services': 'Services | CodeNeuraX',
  '/library': 'Library | CodeNeuraX',
  '/privacy': 'Privacy Policy | CodeNeuraX',
  '/terms': 'Terms of Service | CodeNeuraX',
  '/admin': 'Admin Console | CodeNeuraX',
};

function AnimatedRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  const { authReady, isSignedIn, isGuest } = useApp();
  const { scrollToTopInstant, scrollToElement, syncScrollLayout } = useSmoothScroll();
  const {
    phase: transitionPhase,
    isTransitioning,
    shouldAnimateEntry,
    consumePendingReveal,
    consumeEntryAnimation,
  } = useLoginTransition();
  const prevPathRef = useRef(location.pathname);

  const isAdminRoute = location.pathname.startsWith('/admin');
  const isLoginRoute = location.pathname === '/login' || location.pathname.startsWith('/login/');
  const isPublicLegalRoute =
    location.pathname === '/privacy' || location.pathname === '/terms';

  useEffect(() => {
    document.title = ROUTE_TITLES[location.pathname] || 'CodeNeuraX';
  }, [location.pathname]);

  useEffect(() => {
    if (!authReady || !isSignedIn || isAdminRoute) return;
    consumePendingReveal();
    try {
      const pendingRedirect = sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY);
      if (
        pendingRedirect &&
        pendingRedirect.startsWith('/') &&
        !pendingRedirect.startsWith('//') &&
        !pendingRedirect.startsWith('/login')
      ) {
        sessionStorage.removeItem(POST_LOGIN_REDIRECT_KEY);
        if (pendingRedirect !== location.pathname + location.search + location.hash) {
          navigate(pendingRedirect, { replace: true });
        }
      }
    } catch {
      /* ignore */
    }
  }, [
    authReady,
    isSignedIn,
    isAdminRoute,
    consumePendingReveal,
    location.pathname,
    location.search,
    location.hash,
    navigate,
  ]);

  useEffect(() => {
    const pathChanged = prevPathRef.current !== location.pathname;
    prevPathRef.current = location.pathname;

    if (!location.hash) return;
    const id = location.hash.slice(1);
    const delay = pathChanged ? 320 : 40;
    const timer = window.setTimeout(() => {
      scrollToElement(id, -92);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [location.pathname, location.hash, scrollToElement]);

  // Never gate /admin or public legal pages behind user login
  if (!isAdminRoute && !isPublicLegalRoute) {
    if (!authReady) {
      return (
        <div
          aria-busy="true"
          className="min-h-screen bg-[#0E0E10] flex items-center justify-center"
        >
          <div className="h-7 w-7 rounded-full border-2 border-white/20 border-t-[#4353FF] animate-spin" />
        </div>
      );
    }

    if (!isLoginRoute && !isSignedIn && !isGuest) {
      return (
        <Navigate
          to="/login"
          state={{
            from: `${location.pathname}${location.search}${location.hash}`,
          }}
          replace
        />
      );
    }
  }

  const seamlessFromLogin = !isLoginRoute && (isTransitioning || shouldAnimateEntry);
  const awaitingRevealLift = seamlessFromLogin && transitionPhase === 'cover';

  return (
    <AnimatePresence
      mode="wait"
      onExitComplete={() => {
        if (!location.hash) {
          scrollToTopInstant();
        }
      }}
    >
      <motion.div
        key={location.pathname}
        style={seamlessFromLogin ? { willChange: 'transform, opacity' } : undefined}
        initial={
          isLoginRoute
            ? { opacity: 0, y: 12 }
            : seamlessFromLogin
              ? { opacity: 0, y: 10 }
              : { opacity: 0, y: 12 }
        }
        animate={
          awaitingRevealLift
            ? { opacity: 0, y: 10 }
            : seamlessFromLogin
              ? {
                opacity: 1,
                y: 0,
                transition: {
                  opacity: { duration: 0.62, delay: 0.08, ease: 'easeOut' },
                  y: { duration: 0.58, delay: 0.06, ease: EDITORIAL_EASE },
                },
              }
              : {
                opacity: 1,
                y: 0,
                transition: {
                  opacity: { duration: 0.6, ease: 'easeOut' },
                  y: { duration: 0.54, ease: EDITORIAL_EASE },
                },
              }
        }
        onAnimationComplete={() => {
          syncScrollLayout();
          if (!isLoginRoute && shouldAnimateEntry) {
            consumeEntryAnimation();
          }
        }}
        exit={
          isTransitioning && isLoginRoute
            ? { opacity: 1, transition: { duration: 0 } }
            : {
              opacity: 0,
              y: -5,
              transition: { duration: 0.18, ease: EDITORIAL_EASE },
            }
        }
      >
        <Suspense fallback={<PageRouteSkeleton />}>
          <Routes location={location}>
            <Route path="/" element={<HomePage />} />
            <Route path="/feed" element={<FeedPage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/aispark" element={<AiSparksPage />} />
            <Route path="/work-with-us" element={<WorkWithUsPage />} />
            <Route path="/campus-ambassadors" element={<CampusAmbassadorsPage />} />
            <Route path="/buddykid" element={<BuddyKidPage />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <AppProvider>
          <BrowserRouter>
            <LoginTransitionProvider>
              <Layout>
                <AnimatedRoutes />
              </Layout>
            </LoginTransitionProvider>
          </BrowserRouter>
        </AppProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}

export default App;
