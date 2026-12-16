import React from 'react';

interface SkeletonProps {
  className?: string;
  tone?: 'dark' | 'light';
}

export const Skeleton: React.FC<SkeletonProps> = ({
  className = '',
  tone = 'dark',
}) => (
  <div
    aria-hidden="true"
    className={`${tone === 'light' ? 'cnx-skeleton-light' : 'cnx-skeleton'} rounded-xl ${className}`}
  />
);

export const PageRouteSkeleton: React.FC = () => (
  <div
    aria-busy="true"
    aria-label="Loading section"
    className="min-h-screen bg-[#0E0E10] text-white"
  >
    <div className="mx-auto max-w-[1200px] px-5 sm:px-8 pt-28 pb-16 space-y-12">
      <div className="space-y-4 max-w-2xl">
        <Skeleton className="h-3 w-28 rounded-md" />
        <Skeleton className="h-11 w-4/5" />
        <Skeleton className="h-5 w-3/5" />
      </div>

      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-24 rounded-full" />
        <Skeleton className="h-9 w-28 rounded-full" />
        <Skeleton className="h-9 w-24 rounded-full" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-white/[0.06] bg-[#14151A] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-4 w-24 rounded-md" />
              <Skeleton className="h-4 w-16 rounded-md" />
            </div>
            <Skeleton className="h-6 w-11/12" />
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-full rounded-md" />
              <Skeleton className="h-3.5 w-4/5 rounded-md" />
            </div>
            <div className="pt-2 flex items-center justify-between">
              <Skeleton className="h-3.5 w-20 rounded-md" />
              <Skeleton className="h-8 w-24 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const AdminOverviewSkeleton: React.FC = () => (
  <div aria-busy="true" aria-label="Loading console overview" className="space-y-6">
    <div className="rounded-2xl border border-white/[0.07] bg-[#14151A] p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-2.5">
        <Skeleton className="h-3 w-28 rounded-md" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-3.5 w-80 max-w-full rounded-md" />
      </div>
      <Skeleton className="h-9 w-36 rounded-xl" />
    </div>

    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-white/[0.07] bg-[#14151A] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-3.5 w-12 rounded-md" />
          </div>
          <Skeleton className="h-8 w-16" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32 rounded-md" />
            <Skeleton className="h-3 w-40 rounded-md" />
          </div>
        </div>
      ))}
    </div>

    <div className="rounded-2xl border border-white/[0.07] bg-[#14151A] p-6 space-y-4">
      <div className="space-y-2">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3 w-56 rounded-md" />
      </div>
      <div className="divide-y divide-white/[0.06]">
        {Array.from({ length: 5 }, (_, i) => (
          <div
            key={i}
            className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-3.5 w-24 rounded-md" />
              <Skeleton className="h-4 w-28 rounded-md" />
              <Skeleton className="h-3.5 w-20 rounded-md" />
            </div>
            <Skeleton className="h-3 w-32 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const AdminListSkeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div aria-busy="true" aria-label="Loading records" className="space-y-3">
    {Array.from({ length: rows }, (_, i) => (
      <div
        key={i}
        className="rounded-2xl border border-white/[0.07] bg-[#14151A] p-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
      >
        <div className="space-y-2.5 flex-1 min-w-0">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-4 w-44 rounded-md" />
            <Skeleton className="h-5 w-20 rounded-md" />
          </div>
          <Skeleton className="h-3.5 w-3/4 max-w-md rounded-md" />
          <Skeleton className="h-3 w-48 rounded-md" />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Skeleton className="h-8 w-20 rounded-xl" />
          <Skeleton className="h-8 w-8 rounded-xl" />
        </div>
      </div>
    ))}
  </div>
);

export const StatusCardSkeleton: React.FC<{ tone?: 'dark' | 'light' }> = ({
  tone = 'light',
}) => (
  <div aria-busy="true" aria-label="Checking application status" className="space-y-2.5 py-0.5">
    <div className="flex items-center justify-between gap-3">
      <Skeleton tone={tone} className="h-5 w-36 rounded-full" />
      <Skeleton tone={tone} className="h-7 w-20 rounded-xl" />
    </div>
    <Skeleton tone={tone} className="h-4 w-3/4 rounded-md" />
    <Skeleton tone={tone} className="h-3 w-1/2 rounded-md" />
  </div>
);
