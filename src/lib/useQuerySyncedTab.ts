import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Synchronizes local tab state with `?tab=` / `?filter=` URL search params so
 * direct navigation and same-route links update the active tab without locking state.
 */
export function useQuerySyncedTab<T extends string>(
  paramMap: Readonly<Record<string, T>>,
  categoryToParam: Readonly<Record<T, string | null>>,
  defaultTab: T,
): [T, (nextTab: T) => void] {
  const [searchParams, setSearchParams] = useSearchParams();

  const resolvedTab = useMemo(() => {
    const raw = (searchParams.get('tab') ?? searchParams.get('filter') ?? '')
      .trim()
      .toLowerCase();
    return raw ? (paramMap[raw] ?? defaultTab) : defaultTab;
  }, [searchParams, paramMap, defaultTab]);

  const [activeTab, setActiveTab] = useState<T>(resolvedTab);

  useEffect(() => {
    setActiveTab(resolvedTab);
  }, [resolvedTab]);

  const handleTabChange = useCallback(
    (nextTab: T) => {
      setActiveTab(nextTab);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('filter');
      const nextParam = categoryToParam[nextTab];
      if (nextParam) {
        nextParams.set('tab', nextParam);
      } else {
        nextParams.delete('tab');
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams, categoryToParam],
  );

  return [activeTab, handleTabChange];
}
