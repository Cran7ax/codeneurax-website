import React from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { SmoothScrollProvider } from '../../context/ScrollContext';
import { BroadcastToast } from '../ui/BroadcastToast';
import { ToastContainer } from '../ui/ToastContainer';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const { authReady, isSignedIn, isGuest } = useApp();
  const isLegalRoute = pathname === '/privacy' || pathname === '/terms';
  const isChromeHidden =
    pathname.startsWith('/admin') ||
    pathname === '/login' ||
    pathname.startsWith('/login/') ||
    (isLegalRoute && (!authReady || (!isSignedIn && !isGuest)));

  return (
    <SmoothScrollProvider>
      <div className="min-h-screen flex flex-col bg-[#0E0E10] text-white relative">
        {!isChromeHidden && <Navbar />}
        <main id="cnx-main-content" className="flex-1">
          {children}
        </main>
        {!isChromeHidden && <Footer />}
        {!isChromeHidden && <BroadcastToast />}
        <ToastContainer />
      </div>
    </SmoothScrollProvider>
  );
};
