import { Suspense, lazy, useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AppProvider, POST_LOGIN_REDIRECT_KEY, useApp } from './context/AppContext';
import { useSmoothScroll } from './context/ScrollContext';
import { Layout } from './components/layout/Layout';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { EDITORIAL_EASE } from './components/ui/MotionPrimitives';
import { SiteIntroCurtain } from './components/ui/SiteIntroCurtain';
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
  loadServicesPage,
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
  '/admin': 'Admin Console | CodeNeuraX',
};

function AnimatedRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  const { authReady, isSignedIn, isGuest } = useApp();
  const { scrollToTopInstant, scrollToElement, syncScrollLayout } = useSmoothScroll();
  const {
    isTransitioning,
    shouldAnimateEntry,
    consumePendingReveal,
    consumeEntryAnimation,
  } = useLoginTransition();
  const prevPathRef = useRef(location.pathname);

  const isAdminRoute = location.pathname.startsWith('/admin');
  const isLoginRoute = location.pathname === '/login' || location.pathname.startsWith('/login/');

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
  }, [authReady, isSignedIn, isAdminRoute, location.pathname, location.search, location.hash, navigate]);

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

  // Never gate /admin behind user login
  if (!isAdminRoute) {
    if (!authReady) {
      return (
        <div
          aria-busy="true"
          className="min-h-screen bg-[#090A0F] flex items-center justify-center"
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

  const seamlessFromLogin = isTransitioning || shouldAnimateEntry;

  return (
    <AnimatePresence
      mode="wait"
      initial={false}
      onExitComplete={() => {
        if (!location.hash) {
          scrollToTopInstant();
        }
      }}
    >
      <motion.div
        key={location.pathname}
        className={seamlessFromLogin ? 'overflow-x-clip' : undefined}
        initial={seamlessFromLogin ? { opacity: 1, scale: 1.024 } : { opacity: 0, y: 10 }}
        animate={
          seamlessFromLogin
            ? {
                opacity: 1,
                scale: 1,
                transition: { duration: 0.72, ease: EDITORIAL_EASE },
              }
            : {
                opacity: 1,
                y: 0,
                transition: { duration: 0.34, ease: EDITORIAL_EASE },
              }
        }
        onAnimationComplete={() => {
          syncScrollLayout();
          if (shouldAnimateEntry) {
            consumeEntryAnimation();
          }
        }}
        exit={
          seamlessFromLogin
            ? { opacity: 1, transition: { duration: 0 } }
            : {
                opacity: 0,
                y: -5,
                transition: { duration: 0.18, ease: EDITORIAL_EASE },
              }
        }
      >
        <Suspense fallback={<div className="min-h-screen bg-[#0E0E10]" />}>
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
            <Route path="/login" element={<LoginPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
}

function SiteIntroGate() {
  const { pathname } = useLocation();
  return <SiteIntroCurtain disabled={pathname.startsWith('/admin')} />;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <AppProvider>
          <BrowserRouter>
            <LoginTransitionProvider>
              <SiteIntroGate />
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
