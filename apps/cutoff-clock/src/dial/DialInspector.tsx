import { Bell, KeyRound, X } from 'lucide-react';
import { Badge, FloatingPanel, IconButton, LinkButton, Stat, StatStrip } from '@x10/shared/ui';

import { formatShortDate, formatShortDateTime, type ServiceSchedule } from '../domain/rules';

export interface DialInspectorProps {
  schedule: ServiceSchedule;
  viewerOffsetH: number;
  onClose(): void;
}

export function DialInspector({ schedule, viewerOffsetH, onClose }: DialInspectorProps) {
  const { service } = schedule;
  const offsetSign = viewerOffsetH >= 0 ? `+${viewerOffsetH}` : String(viewerOffsetH);

  return (
    <FloatingPanel
      title={`${service.code} · ${service.carrier}`}
      padding="md"
      className="pointer-events-auto w-[340px] max-w-[calc(100vw-2rem)]"
      actions={<IconButton label="Close service inspector" icon={<X className="h-4 w-4" />} size="sm" onClick={onClose} />}
    >
      <div className="space-y-3" data-testid="dial-inspector">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-fg">{service.serviceName}</h2>
            <p className="text-xs text-muted">
              {service.region} · {service.shipsWeekends ? 'Ships weekends' : 'Weekdays only'} · +${service.peakSurcharge.toFixed(2)}
            </p>
          </div>
          {schedule.isDrifted ? (
            <Badge tone="bad">Drifted</Badge>
          ) : schedule.closed ? (
            <Badge tone="bad">Closed</Badge>
          ) : schedule.capacityShifted ? (
            <Badge tone="warn">Shifted</Badge>
          ) : (
            <Badge tone="ok">Open</Badge>
          )}
        </div>

        <StatStrip columns={2} bare>
          <Stat
            label="Order-by (DC)"
            value={formatShortDateTime(schedule.effectiveOrderByIso, 0)}
            hint={`Customer (${offsetSign}h): ${formatShortDateTime(schedule.effectiveOrderByIso, viewerOffsetH)}`}
            size="sm"
          />
          <Stat
            label="p50 / p90 transit"
            value={`${service.transitP50}d / ${service.transitP90}d`}
            hint={`Spread +${schedule.transitSpreadDays}d`}
            size="sm"
          />
        </StatStrip>

        {schedule.capacityShifted && (
          <div className="rounded-lg border border-warn-line bg-warn-soft px-2.5 py-1.5 text-xs text-warn-text" data-testid="capacity-shift-note">
            Nominal last ship day <strong>{formatShortDate(schedule.p90ShipDay)}</strong> is ≥95% booked; effective ship day moved earlier to{' '}
            <strong>{formatShortDate(schedule.effectiveP90ShipDay)}</strong>.
          </div>
        )}

        {schedule.isDrifted && schedule.driftMinutes !== null && (
          <div className="rounded-lg border border-bad-line bg-bad-soft px-2.5 py-1.5 text-xs text-bad-text">
            Published banner drifts by {Math.abs(schedule.driftMinutes)} min from recomputed cutoff. Supersede in Chime.
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <LinkButton
            to={`/chime?code=${encodeURIComponent(service.code)}`}
            variant="primary"
            size="sm"
            icon={<Bell className="h-3.5 w-3.5" />}
            className="flex-1"
          >
            Chime promise
          </LinkButton>
          <LinkButton
            to={`/winding-key?code=${encodeURIComponent(service.code)}`}
            variant="secondary"
            size="sm"
            icon={<KeyRound className="h-3.5 w-3.5" />}
            className="flex-1"
          >
            Winding key
          </LinkButton>
        </div>
      </div>
    </FloatingPanel>
  );
}
