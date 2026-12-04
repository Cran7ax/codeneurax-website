import React from 'react';
import { useLocation } from 'react-router-dom';
import { SmoothScrollProvider } from '../../context/ScrollContext';
import { BroadcastToast } from '../ui/BroadcastToast';
import { ToastContainer } from '../ui/ToastContainer';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const isAdminRoute = pathname.startsWith('/admin');

  return (
    <SmoothScrollProvider>
      <div className="min-h-screen flex flex-col bg-[#0E0E10] text-white relative">
        {!isAdminRoute && <Navbar />}
        <main id="cnx-main-content" className="flex-1">
          {children}
        </main>
        {!isAdminRoute && <Footer />}
        {!isAdminRoute && <BroadcastToast />}
        <ToastContainer />
      </div>
    </SmoothScrollProvider>
  );
};
