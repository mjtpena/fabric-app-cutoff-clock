import { useCallback, useMemo, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { useApp } from '@x10/shared/runtime';
import { useAsync, usePolling } from '@x10/shared/lib';
import {
  Dialog,
  FilterSelect,
  IconButton,
  Kbd,
  Legend,
  LensBar,
  StageMessage,
  StagePage,
  TodayPanel,
  useHotkeys,
  useThemeColors,
  ViewAsSwitch,
  ViewToggle,
  type LegendItem,
  type LensOption,
} from '@x10/shared/ui';

import { AstronomicalDial } from '../dial/AstronomicalDial';
import { DialInspector } from '../dial/DialInspector';
import { DialList } from '../dial/DialList';
import { loadCutoffData } from '../domain/cutoff';
import { formatShortDate } from '../domain/rules';
import { buildTodayItems, type CutoffTodayItem, type DialLens, type DialRole } from '../domain/today';
import type { Schema } from '../model';

const LENSES: LensOption<DialLens>[] = [
  { value: 'cutoff', label: 'Last ship day', description: 'Open shipping window & drifted banners' },
  { value: 'capacity', label: 'Capacity', description: 'Peak daily booked share (85% warn, 95% full)' },
  { value: 'risk', label: 'Transit risk', description: 'p90 − p50 transit spread in business days' },
  { value: 'surcharge', label: 'Surcharge', description: 'Peak carrier surcharge tier' },
  { value: 'region', label: 'Region', description: 'Metro, regional, and remote lanes' },
];

const ROLES: { value: DialRole; label: string }[] = [
  { value: 'planner', label: 'Planner' },
  { value: 'manager', label: 'Manager' },
];

export function HomePage() {
  const { store } = useApp<Schema>();
  const colors = useThemeColors();

  const [view, setView] = useState<'stage' | 'list'>('stage');
  const [lens, setLens] = useState<DialLens>('cutoff');
  const [role, setRole] = useState<DialRole>('planner');
  const [focusId, setFocusId] = useState<string | null>(null);
  const [sideOpen, setSideOpen] = useState(true);
  const [viewerOffsetH, setViewerOffsetH] = useState(-3);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const loader = useCallback(() => loadCutoffData(store), [store]);
  const state = useAsync(loader, [loader]);
  usePolling(state.reload, 5000);

  const schedules = state.data?.schedules ?? [];
  const capacities = state.data?.capacities ?? [];
  const todayKey = state.data?.todayKey ?? '';
  const deadlineKey = state.data?.deadlineKey ?? '';

  const today = useMemo(() => buildTodayItems(schedules, role), [schedules, role]);
  const focusedSched = useMemo(
    () => (focusId ? schedules.find((s) => s.service.id === focusId) ?? null : null),
    [schedules, focusId],
  );

  useHotkeys({
    escape: () => {
      if (shortcutsOpen) setShortcutsOpen(false);
      else setFocusId(null);
    },
    'shift+?': () => setShortcutsOpen((o) => !o),
  });

  const legendItems = useMemo<LegendItem[]>(() => {
    const brass = colors.dark ? '#d4a85b' : '#9a7128';
    switch (lens) {
      case 'cutoff':
        return [
          { label: 'Open window', color: colors.accent[9], shape: 'line' },
          { label: 'Capacity-shifted', color: colors.bad, shape: 'dash' },
          { label: 'p50–p90 spread', color: brass, shape: 'line' },
          { label: 'Blackout notch', color: colors.text, shape: 'square' },
        ];
      case 'capacity':
        return [
          { label: 'Full (≥95%)', color: colors.bad, shape: 'dot' },
          { label: 'Tight (≥85%)', color: colors.warn, shape: 'dot' },
          { label: 'Available', color: colors.accent[9], shape: 'dot' },
        ];
      case 'risk':
        return [
          { label: 'Spread ≥3d', color: colors.bad, shape: 'dot' },
          { label: 'Spread 2d', color: colors.warn, shape: 'dot' },
          { label: 'Spread ≤1d', color: colors.accent[9], shape: 'dot' },
        ];
      case 'surcharge':
        return [
          { label: '≥ $6.00', color: colors.bad, shape: 'dot' },
          { label: '$3.50–$5.99', color: colors.warn, shape: 'dot' },
          { label: '< $3.50', color: colors.accent[9], shape: 'dot' },
        ];
      case 'region':
        return [
          { label: 'Metro', color: colors.accent[9], shape: 'dot' },
          { label: 'Regional', color: colors.info, shape: 'dot' },
          { label: 'Remote', color: brass, shape: 'dot' },
        ];
    }
  }, [lens, colors]);

  const driftedCount = useMemo(() => schedules.filter((s) => s.isDrifted).length, [schedules]);
  const shiftedCount = useMemo(() => schedules.filter((s) => s.capacityShifted).length, [schedules]);

  const stageBg = colors.dark
    ? 'radial-gradient(ellipse at 40% 42%, #14223b 0%, #09101e 100%)'
    : 'radial-gradient(ellipse at 40% 42%, #f8fbff 0%, #e4edf7 100%)';

  const handleTodaySelect = (item: CutoffTodayItem) => {
    setFocusId(item.serviceId);
    setLens(item.targetLens);
    if (view === 'list') setView('stage');
  };

  return (
    <>
      <StagePage
        label="Astronomical cutoff dial"
        view={view}
        title="The astronomical dial"
        meta={`${schedules.length} services · deadline ${deadlineKey ? formatShortDate(deadlineKey) : '—'} · ${driftedCount} drifted · ${shiftedCount} shifted`}
        background={stageBg}
        breadcrumb={[
          { label: 'Dial', onClick: () => setFocusId(null) },
          { label: focusedSched ? focusedSched.service.code : 'All 8 services' },
        ]}
        topRight={
          <div className="flex items-center gap-1.5">
            <div className="hidden md:block">
              <FilterSelect
                label="Customer TZ"
                value={String(viewerOffsetH)}
                onChange={(v) => setViewerOffsetH(Number(v))}
                options={[
                  { value: '-3', label: 'DC −3h (West)' },
                  { value: '0', label: 'DC +0h (Local)' },
                  { value: '2', label: 'DC +2h (East)' },
                ]}
              />
            </div>
            <IconButton
              label="Keyboard shortcuts"
              icon={<HelpCircle className="h-4 w-4" />}
              size="sm"
              onClick={() => setShortcutsOpen(true)}
            />
            <ViewToggle value={view} onChange={setView} stageLabel="Dial" listLabel="List" glass={view === 'stage'} />
          </div>
        }
        lenses={<LensBar lenses={LENSES} value={lens} onChange={setLens} glass />}
        legend={<Legend title={LENSES.find((l) => l.value === lens)?.label ?? 'Key'} items={legendItems} collapsible />}
        bottomRight={<ViewAsSwitch options={ROLES} value={role} onChange={setRole} glass />}
        sideOpen={sideOpen}
        onSideOpenChange={setSideOpen}
        sideCount={today.length}
        side={
          <TodayPanel
            bare
            title="Today"
            items={today}
            activeId={today.find((t) => t.serviceId === focusId)?.id ?? null}
            onSelect={(item) => handleTodaySelect(item as CutoffTodayItem)}
          />
        }
        stage={
          state.loading && schedules.length === 0 ? (
            <StageMessage title="Calibrating the astronomical dial…">Computing carrier transit windows and capacity limits.</StageMessage>
          ) : state.error ? (
            <StageMessage title="Unable to load dial">{state.error.message}</StageMessage>
          ) : (
            <div className="relative h-full w-full">
              <AstronomicalDial
                schedules={schedules}
                capacities={capacities}
                todayKey={todayKey}
                deadlineKey={deadlineKey}
                lens={lens}
                role={role}
                focusId={focusId}
                onSelect={setFocusId}
              />
              {focusedSched && (
                <div className="pointer-events-none absolute left-4 top-20 z-20 md:left-6">
                  <DialInspector
                    schedule={focusedSched}
                    viewerOffsetH={viewerOffsetH}
                    onClose={() => setFocusId(null)}
                  />
                </div>
              )}
            </div>
          )
        }
        list={
          <DialList
            schedules={schedules}
            viewerOffsetH={viewerOffsetH}
            focusId={focusId}
            onSelect={(id) => {
              setFocusId(id);
              setView('stage');
            }}
          />
        }
      />

      <Dialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} title="Keyboard shortcuts">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt><Kbd>1</Kbd>–<Kbd>5</Kbd></dt><dd className="text-muted">Switch dial lens</dd>
          <dt><Kbd>V</Kbd></dt><dd className="text-muted">Switch View as (Planner / Manager)</dd>
          <dt><Kbd>L</Kbd></dt><dd className="text-muted">Toggle Dial / List view</dd>
          <dt><Kbd>Esc</Kbd></dt><dd className="text-muted">Clear focused ring or close dialog</dd>
          <dt><Kbd>?</Kbd></dt><dd className="text-muted">Show or hide this sheet</dd>
        </dl>
      </Dialog>
    </>
  );
}
