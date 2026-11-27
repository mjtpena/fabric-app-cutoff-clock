import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion, useThemeColors } from '@x10/shared/ui';

import { FULL_AT, WARN_AT } from '../domain/config';
import { addUtcDays, formatShortDate, toDayKey, type ServiceSchedule } from '../domain/rules';
import type { DialLens, DialRole } from '../domain/today';
import type { CapacityDay } from '../model';

export interface AstronomicalDialProps {
  schedules: ServiceSchedule[];
  capacities: CapacityDay[];
  todayKey: string;
  deadlineKey: string;
  lens: DialLens;
  role: DialRole;
  focusId: string | null;
  onSelect(serviceId: string | null): void;
}

const CX = 410;
const CY = 360;
const START_DEG = -62; // Today sits at upper-right; sweeps 290° clockwise to Deadline
const SWEEP_DEG = 284;

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  if (endDeg <= startDeg) return '';
  const p1 = polar(cx, cy, r, startDeg);
  const p2 = polar(cx, cy, r, endDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

export function AstronomicalDial({
  schedules,
  capacities,
  todayKey,
  deadlineKey,
  lens,
  role,
  focusId,
  onSelect,
}: AstronomicalDialProps) {
  const colors = useThemeColors();
  const reduced = useReducedMotion();
  const [tickSec, setTickSec] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setTickSec((s) => (s + 1) % 60);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [reduced]);

  // Build ordered list of calendar days from todayKey to deadlineKey inclusive
  const days = useMemo(() => {
    const out: string[] = [];
    let cur = todayKey;
    for (let i = 0; i <= 20; i++) {
      out.push(cur);
      if (cur === deadlineKey) break;
      cur = addUtcDays(cur, 1);
    }
    return out;
  }, [todayKey, deadlineKey]);

  const dayIndex = useMemo(() => new Map(days.map((d, i) => [d, i])), [days]);
  const totalSpan = Math.max(1, days.length - 1);
  const dayToDeg = (dayKey: string) => {
    const idx = dayIndex.get(dayKey);
    if (idx === undefined) {
      return dayKey < todayKey ? START_DEG : START_DEG + SWEEP_DEG;
    }
    return START_DEG + (idx / totalSpan) * SWEEP_DEG;
  };

  const capLookup = useMemo(() => {
    const map = new Map<string, CapacityDay>();
    for (const c of capacities) {
      map.set(`${c.serviceId}:${toDayKey(c.day)}`, c);
    }
    return map;
  }, [capacities]);

  const dark = colors.dark;
  const plateBg = dark ? '#0d1526' : '#f7f9fc';
  const plateRing = dark ? '#1e2f4d' : '#cfdbe8';
  const tickInk = dark ? '#64799a' : '#6c809a';
  const brass = dark ? '#d4a85b' : '#9a7128';

  const ringColor = (s: ServiceSchedule): string => {
    switch (lens) {
      case 'cutoff':
        if (s.isDrifted || s.closed) return colors.bad;
        if (s.capacityShifted || s.hoursUntilCutoff <= 48) return colors.warn;
        return colors.accent[9];
      case 'capacity':
        if (s.maxUtilization >= FULL_AT) return colors.bad;
        if (s.maxUtilization >= WARN_AT) return colors.warn;
        return colors.accent[9];
      case 'risk':
        if (s.transitSpreadDays >= 3) return colors.bad;
        if (s.transitSpreadDays >= 2) return colors.warn;
        return colors.accent[9];
      case 'surcharge':
        if (s.service.peakSurcharge >= 6) return colors.bad;
        if (s.service.peakSurcharge >= 3.5) return colors.warn;
        return colors.accent[9];
      case 'region':
        if (s.service.region === 'metro') return colors.accent[9];
        if (s.service.region === 'regional') return colors.info;
        return brass;
    }
  };

  const ringOpacity = (s: ServiceSchedule): number => {
    if (focusId && s.service.id !== focusId) return 0.35;
    if (role === 'manager') {
      const relevant = s.isDrifted || !!s.pendingPromise || s.capacityShifted;
      return relevant ? 1 : 0.48;
    }
    return 1;
  };

  const innerR = 96;
  const ringStep = 26;
  const outerR = innerR + Math.max(1, schedules.length - 1) * ringStep + 26;
  const handDeg = START_DEG + (reduced ? 0 : (tickSec / 60) * 1.4);
  const handTip = polar(CX, CY, outerR + 6, handDeg);

  return (
    <div
      className="flex h-full w-full items-center justify-center p-2 pb-16 pt-12 md:w-[calc(100%-var(--side-w,0px))]"
      data-testid="astronomical-dial"
    >
      <svg
        viewBox="0 0 820 720"
        role="img"
        aria-label="Astronomical cutoff dial showing carrier shipping windows, daily capacity bars, and blackout notches"
        className="max-h-full w-full max-w-[820px] select-none"
      >
        <defs>
          <radialGradient id="cc-plate" cx="50%" cy="50%" r="52%">
            <stop offset="0%" stopColor={dark ? '#16243d' : '#ffffff'} />
            <stop offset="85%" stopColor={plateBg} />
            <stop offset="100%" stopColor={dark ? '#090f1c' : '#e6eef7'} />
          </radialGradient>
        </defs>

        {/* Outer astrolabe bezel */}
        <circle cx={CX} cy={CY} r={outerR + 28} fill="url(#cc-plate)" stroke={plateRing} strokeWidth={1.5} />
        <circle cx={CX} cy={CY} r={outerR + 22} fill="none" stroke={brass} strokeOpacity={0.35} strokeWidth={1} strokeDasharray="3 5" />

        {/* Radial calendar day ticks & labels */}
        {days.map((dayKey, i) => {
          const deg = dayToDeg(dayKey);
          const pIn = polar(CX, CY, innerR - 14, deg);
          const pOut = polar(CX, CY, outerR + 6, deg);
          const pLabel = polar(CX, CY, outerR + 18, deg);
          const isDeadline = dayKey === deadlineKey;
          const isToday = i === 0;
          return (
            <g key={dayKey}>
              <line
                x1={pIn.x}
                y1={pIn.y}
                x2={pOut.x}
                y2={pOut.y}
                stroke={isDeadline ? brass : plateRing}
                strokeWidth={isDeadline || isToday ? 1.5 : 0.75}
                strokeDasharray={isDeadline ? 'none' : '2 3'}
                opacity={isDeadline || isToday ? 0.9 : 0.55}
              />
              {(i % 2 === 0 || isDeadline || isToday) && (
                <text
                  x={pLabel.x}
                  y={pLabel.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={isDeadline ? brass : tickInk}
                  fontSize={9.5}
                  fontFamily="var(--font-mono)"
                  fontWeight={isDeadline || isToday ? 700 : 500}
                >
                  {isToday ? 'NOW' : isDeadline ? `DUE ${formatShortDate(dayKey)}` : formatShortDate(dayKey)}
                </text>
              )}
            </g>
          );
        })}

        {/* Concentric carrier service rings */}
        {schedules.map((sched, idx) => {
          const r = innerR + idx * ringStep;
          const col = ringColor(sched);
          const op = ringOpacity(sched);
          const isFocused = focusId === sched.service.id;

          const effDeg = dayToDeg(sched.effectiveP90ShipDay);
          const p90Deg = dayToDeg(sched.p90ShipDay);
          const p50Deg = dayToDeg(sched.p50ShipDay);
          const labelPt = polar(CX, CY, r, START_DEG - 13);

          return (
            <g
              key={sched.service.id}
              opacity={op}
              role="button"
              tabIndex={0}
              aria-label={`${sched.service.serviceName} (${sched.service.code}), last ship ${formatShortDate(sched.effectiveP90ShipDay)}`}
              data-testid="dial-ring"
              data-code={sched.service.code}
              data-shifted={sched.capacityShifted ? 'true' : 'false'}
              data-drifted={sched.isDrifted ? 'true' : 'false'}
              className="cursor-pointer focus:outline-none"
              onClick={() => onSelect(isFocused ? null : sched.service.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(isFocused ? null : sched.service.id);
                }
              }}
            >
              {/* Faint full track */}
              <path
                d={arcPath(CX, CY, r, START_DEG, START_DEG + SWEEP_DEG)}
                fill="none"
                stroke={plateRing}
                strokeWidth={isFocused ? 11 : 8}
                strokeLinecap="round"
                opacity={0.45}
              />

              {/* Bright open shipping window arc (today -> effectiveP90ShipDay) */}
              {!sched.closed && effDeg > START_DEG && (
                <path
                  d={arcPath(CX, CY, r, START_DEG, effDeg)}
                  fill="none"
                  stroke={col}
                  strokeWidth={isFocused ? 10 : 7}
                  strokeLinecap="round"
                />
              )}

              {/* Capacity-shifted bridge showing BOTH effective earlier day and nominal full day (AC 3!) */}
              {sched.capacityShifted && p90Deg > effDeg && (
                <path
                  d={arcPath(CX, CY, r, effDeg, p90Deg)}
                  fill="none"
                  stroke={colors.bad}
                  strokeWidth={4}
                  strokeDasharray="4 4"
                />
              )}

              {/* p50–p90 spread caliper bracket at closing end */}
              {p50Deg > p90Deg && (
                <path
                  d={arcPath(CX, CY, r + 6, p90Deg, p50Deg)}
                  fill="none"
                  stroke={brass}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              )}

              {/* Daily radial capacity micro-bars + blackout notches */}
              {days.map((dayKey) => {
                const dDeg = dayToDeg(dayKey);
                if (sched.blackoutDays.includes(dayKey)) {
                  const n1 = polar(CX, CY, r - 6, dDeg);
                  const n2 = polar(CX, CY, r + 6, dDeg);
                  return (
                    <line
                      key={`bo-${dayKey}`}
                      x1={n1.x}
                      y1={n1.y}
                      x2={n2.x}
                      y2={n2.y}
                      stroke={dark ? '#060a14' : '#1e293b'}
                      strokeWidth={3.5}
                    />
                  );
                }
                const cap = capLookup.get(`${sched.service.id}:${dayKey}`);
                if (!cap || cap.capacity <= 0) return null;
                const util = Math.min(1, cap.booked / cap.capacity);
                const barLen = 3 + util * 9;
                const b1 = polar(CX, CY, r - 4, dDeg);
                const b2 = polar(CX, CY, r - 4 + barLen, dDeg);
                const barColor = util >= FULL_AT ? colors.bad : util >= WARN_AT ? colors.warn : col;
                return (
                  <line
                    key={`cap-${dayKey}`}
                    x1={b1.x}
                    y1={b1.y}
                    x2={b2.x}
                    y2={b2.y}
                    stroke={barColor}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    opacity={util >= WARN_AT ? 1 : 0.65}
                  />
                );
              })}

              {/* Effective last ship day marker */}
              {(() => {
                const pt = polar(CX, CY, r, effDeg);
                return <circle cx={pt.x} cy={pt.y} r={isFocused ? 5.5 : 4.2} fill={col} stroke={plateBg} strokeWidth={1.5} />;
              })()}

              {/* Nominal full day ring marker when capacity-shifted */}
              {sched.capacityShifted &&
                (() => {
                  const pt = polar(CX, CY, r, p90Deg);
                  return (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={4.2}
                      fill={plateBg}
                      stroke={colors.bad}
                      strokeWidth={2}
                      data-testid={`nominal-full-${sched.service.code}`}
                    />
                  );
                })()}

              {/* Engraved ring code label in the 76° radial wedge */}
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor="end"
                dominantBaseline="central"
                fill={isFocused ? col : colors.text}
                fontSize={9.5}
                fontFamily="var(--font-mono)"
                fontWeight={isFocused || sched.isDrifted ? 700 : 500}
              >
                {sched.service.code}
              </text>
            </g>
          );
        })}

        {/* Sweeping "now" clock hand & central observatory hub */}
        <line
          x1={CX}
          y1={CY}
          x2={handTip.x}
          y2={handTip.y}
          stroke={brass}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <circle cx={CX} cy={CY} r={54} fill={plateBg} stroke={brass} strokeWidth={1.5} />
        <circle cx={CX} cy={CY} r={4} fill={brass} />
        <text
          x={CX}
          y={CY - 14}
          textAnchor="middle"
          fill={tickInk}
          fontSize={9}
          fontFamily="var(--font-mono)"
          letterSpacing="0.08em"
        >
          DEADLINE
        </text>
        <text
          x={CX}
          y={CY + 14}
          textAnchor="middle"
          fill={colors.text}
          fontSize={13}
          fontFamily="var(--font-mono)"
          fontWeight={700}
        >
          {formatShortDate(deadlineKey)}
        </text>
      </svg>
    </div>
  );
}
