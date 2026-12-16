import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CAREER_ROLES } from '../data/careers';
import {
  AmbassadorStatusResult,
  fetchApplicationStatus,
  readApplicationReceipt,
} from '../lib/api';
import type { CareerRole } from '../types';
import { AmbassadorStatusCard } from '../components/shared/AmbassadorStatusCard';
import { RoleApplicationModal } from '../components/shared/RoleApplicationModal';
import { Drawer } from '../components/ui/Drawer';
import { HeroMount, RevealBlock } from '../components/ui/MotionPrimitives';
import { SlidingTabs } from '../components/ui/SlidingTabs';

type DeptFilter = 'All' | CareerRole['department'];

const GENERAL_CORE_TEAM_TARGET = {
  id: 'role-core-team-general',
  title: 'CodeNeuraX Core Team',
};

export const WorkWithUsPage: React.FC = () => {
  const { user, isSignedIn, appliedRoles } = useApp();
  const [department, setDepartment] = useState<DeptFilter>('All');
  const [detailRole, setDetailRole] = useState<CareerRole | null>(null);
  const [applyTarget, setApplyTarget] = useState<{ id: string; title: string } | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusResult, setStatusResult] = useState<AmbassadorStatusResult | null>(null);
  const [checkedEmail, setCheckedEmail] = useState('');

  const runCoreStatusLookup = useCallback(
    async (email: string, id?: string, token?: string, signal?: AbortSignal) => {
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return;
      setStatusLoading(true);
      try {
        const res = await fetchApplicationStatus({
          track: 'core-team',
          email: email.trim(),
          id,
          statusToken: token,
          signal,
        });
        if (signal?.aborted || res.aborted) return;
        setCheckedEmail(email.trim());
        setStatusResult(res);
      } finally {
        if (!signal?.aborted) {
          setStatusLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (applyTarget) return;
    const controller = new AbortController();
    const receipt = readApplicationReceipt('core-team');
    if (receipt) {
      void runCoreStatusLookup(receipt.email, receipt.id, receipt.statusToken, controller.signal);
    } else if (isSignedIn && user?.email) {
      void runCoreStatusLookup(user.email, undefined, undefined, controller.signal);
    }
    return () => controller.abort();
  }, [applyTarget, isSignedIn, user, runCoreStatusLookup]);

  const departments: DeptFilter[] = ['All', 'Community', 'Engineering', 'Design', 'Content'];

  const filteredRoles = useMemo(() => {
    if (department === 'All') return CAREER_ROLES;
    return CAREER_ROLES.filter((r) => r.department === department);
  }, [department]);

  return (
    <div className="cnx-light-page bg-[#F3F4F8] text-[#0E0E10] min-h-screen">
      {/* Clean Typographic Prism Hero */}
      <section className="cnx-prism-hero text-white border-b border-white/[0.08]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-28 pb-16 sm:pt-32 sm:pb-20">
          <HeroMount className="space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
              <div className="max-w-2xl">
                <h1 className="text-[clamp(2.35rem,4.6vw,3.75rem)] font-bold tracking-[-0.035em] text-white leading-[1.08]">
                  Build India&apos;s student{' '}
                  <span className="cnx-accent-gradient-dark">engineering</span> infrastructure.
                </h1>
                <p className="mt-3.5 text-[15px] sm:text-base text-neutral-300 leading-relaxed">
                  Open core team tracks and campus ambassador roles.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setApplyTarget(GENERAL_CORE_TEAM_TARGET)}
                className="cnx-clay-btn-white inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold w-fit shrink-0"
              >
                Join Core Team
                <ArrowUpRight className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="max-w-2xl">
              <AmbassadorStatusCard
                track="core-team"
                statusResult={statusResult}
                checkedEmail={checkedEmail}
                loading={statusLoading}
                tone="dark"
                compact
                onRefresh={() => {
                  const receipt = readApplicationReceipt('core-team');
                  const target = checkedEmail || receipt?.email || user?.email;
                  if (target) {
                    void runCoreStatusLookup(
                      target,
                      target === receipt?.email ? receipt.id : undefined,
                      target === receipt?.email ? receipt.statusToken : undefined,
                    );
                  }
                }}
                onLookupEmail={(email) => runCoreStatusLookup(email)}
                onOpenModal={() => setApplyTarget(GENERAL_CORE_TEAM_TARGET)}
              />
            </div>
          </HeroMount>
        </div>
      </section>

      {/* Porcelain Ceramic Clay Open Roles Directory */}
      <section className="cnx-light-band py-20 bg-[#F3F4F8] text-[#0E0E10]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6">
            <SlidingTabs
              value={department}
              onChange={setDepartment}
              options={departments.map((d) => ({ id: d, label: d }))}
            />

            <span className="text-xs font-semibold text-neutral-500">
              {filteredRoles.length} open role{filteredRoles.length === 1 ? '' : 's'}
            </span>
          </div>

          <RevealBlock className="rounded-[28px] cnx-clay-light-static divide-y divide-black/[0.07] overflow-hidden">
            {filteredRoles.map((role) => {
              const isApplied = appliedRoles.includes(role.id);
              return (
                <div
                  key={role.id}
                  className="p-6 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center hover:bg-white/75 transition-colors group"
                >
                  <div className="lg:col-span-5 space-y-1.5">
                    <h2 className="text-lg font-bold text-[#0E0E10] tracking-[-0.015em] group-hover:text-[#4353FF] transition-colors">
                      {role.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                      {role.summary}
                    </p>
                    
                  </div>

                  <div className="lg:col-span-2 text-xs">
                    <p className="font-semibold text-[#0E0E10]">{role.department}</p>
                    <p className="text-neutral-500 mt-0.5">{role.location}</p>
                  </div>

                  <div className="lg:col-span-2 text-xs space-y-0.5">
                    <p className="text-neutral-600">{role.type}</p>
                    <p className="font-semibold text-[#4353FF]">By {role.deadline}</p>
                  </div>

                  <div className="lg:col-span-3 flex items-center lg:justify-end gap-4">
                    <button
                      type="button"
                      onClick={() => setDetailRole(role)}
                      className="text-xs font-semibold text-neutral-600 hover:text-[#0E0E10] transition-colors"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => setApplyTarget({ id: role.id, title: role.title })}
                      className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold ${
                        isApplied
                          ? 'bg-[#EEF0FF] text-[#4353FF] border border-[#4353FF]/25'
                          : 'cnx-clay-btn-dark'
                      }`}
                    >
                      {isApplied ? (
                        <>
                          <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                          Applied
                        </>
                      ) : (
                        <>
                          Apply Now
                          <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </RevealBlock>
        </div>
      </section>

      <Drawer
        open={Boolean(detailRole)}
        onClose={() => setDetailRole(null)}
        subtitle={detailRole ? `${detailRole.department} · ${detailRole.type}` : ""}
        title={detailRole?.title || ""}
        footer={
          detailRole && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-neutral-600">
                Apply by {detailRole.deadline}
              </span>
              <button
                type="button"
                onClick={() => {
                  const target = detailRole;
                  setDetailRole(null);
                  setApplyTarget({ id: target.id, title: target.title });
                }}
                className="cnx-clay-btn-primary inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold"
              >
                <span>Apply Now</span>
                <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.85} />
              </button>
            </div>
          )
        }
      >
        {detailRole && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div className="lg:col-span-5 flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[18px] cnx-bento-accent p-3.5">
                  <p className="text-[11px] font-medium text-white/75">Deadline</p>
                  <p className="mt-1 text-xs font-bold text-white">{detailRole.deadline}</p>
                </div>
                <div className="rounded-[18px] cnx-bento-tile p-3.5">
                  <p className="text-[11px] font-semibold text-neutral-500">Team</p>
                  <p className="mt-1 text-xs font-bold text-[#0E111B]">{detailRole.department}</p>
                </div>
              </div>

              <div className="rounded-[18px] cnx-bento-tile p-4">
                <p className="text-[11px] font-semibold text-neutral-500 mb-1">Overview</p>
                <p className="text-xs sm:text-[13px] text-neutral-700 leading-relaxed">
                  {detailRole.summary}
                </p>
              </div>

              <div className="flex-1 rounded-[16px] cnx-bento-well p-4">
                <p className="text-[11px] font-semibold text-neutral-600 mb-1.5">Eligibility</p>
                <ul className="space-y-1 text-xs text-neutral-700 leading-relaxed">
                  {detailRole.eligibility.slice(0, 3).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="rounded-[18px] cnx-bento-tile p-4 sm:p-5">
                <p className="text-[11px] font-semibold text-neutral-500 mb-2">Responsibilities</p>
                <ul className="divide-y divide-black/[0.07] text-xs sm:text-[13px] text-neutral-700 leading-relaxed">
                  {detailRole.responsibilities.map((item) => (
                    <li key={item} className="py-2 first:pt-0 last:pb-0">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex-1 rounded-[16px] cnx-bento-well p-4">
                <p className="text-[11px] font-semibold text-neutral-600 mb-1.5">Perks</p>
                <ul className="space-y-1 text-xs text-neutral-700 leading-relaxed">
                  {detailRole.perks.slice(0, 3).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <RoleApplicationModal
        open={Boolean(applyTarget)}
        roleId={applyTarget?.id || ''}
        roleTitle={applyTarget?.title || ''}
        onClose={() => setApplyTarget(null)}
      />
    </div>
  );
};
