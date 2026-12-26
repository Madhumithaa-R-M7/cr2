import React from 'react';
import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="font-mono text-6xl font-extrabold text-[#00D09C]">404</p>
      <h1 className="mt-3 text-xl font-bold text-white">Page not found</h1>
      <p className="mt-1.5 text-sm text-[#94A3B8]">
        Looks like that ball sailed right out of the stadium.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#00D09C] px-5 py-2.5 text-sm font-bold text-[#080D18] transition hover:bg-[#00e6ac]"
      >
        <Home className="h-4 w-4" />
        Back to Home
      </Link>
    </div>
  );
}
