import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, FilterSelect, SearchInput, Table, TableWrap, Td, Th, Toolbar, Tr } from '@x10/shared/ui';

import { formatShortDate, formatShortDateTime, type ServiceSchedule } from '../domain/rules';
import type { ServiceRegion } from '../model';

export interface DialListProps {
  schedules: ServiceSchedule[];
  viewerOffsetH: number;
  focusId: string | null;
  onSelect(serviceId: string): void;
}

export function DialList({ schedules, viewerOffsetH, focusId, onSelect }: DialListProps) {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<'all' | ServiceRegion>('all');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return schedules
      .filter((s) => (region === 'all' ? true : s.service.region === region))
      .filter(
        (s) =>
          !q ||
          s.service.code.toLowerCase().includes(q) ||
          s.service.serviceName.toLowerCase().includes(q) ||
          s.service.carrier.toLowerCase().includes(q),
      );
  }, [schedules, query, region]);

  return (
    <div className="space-y-4" data-testid="dial-list">
      <Toolbar>
        <SearchInput value={query} onChange={setQuery} label="Filter services" placeholder="Carrier, service, or code…" />
        <FilterSelect
          label="Region"
          value={region}
          onChange={(v) => setRegion(v as 'all' | ServiceRegion)}
          options={[
            { value: 'all', label: 'All regions' },
            { value: 'metro', label: 'Metro' },
            { value: 'regional', label: 'Regional' },
            { value: 'remote', label: 'Remote' },
          ]}
        />
      </Toolbar>

      <TableWrap label="Carrier service cutoff schedule">
        <Table stickyHeader>
          <thead>
            <tr>
              <Th>Code</Th>
              <Th>Service</Th>
              <Th>Region</Th>
              <Th numeric>p50 / p90</Th>
              <Th>Last ship day</Th>
              <Th>Order-by (DC)</Th>
              <Th>Customer local</Th>
              <Th numeric>Max cap</Th>
              <Th>Banner</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <Tr key={s.service.id} selected={focusId === s.service.id} onClick={() => onSelect(s.service.id)}>
                <Td className="font-mono text-xs">{s.service.code}</Td>
                <Td>
                  <Link
                    to={`/chime?code=${encodeURIComponent(s.service.code)}`}
                    className="font-medium text-fg hover:text-accent-11 hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {s.service.serviceName}
                  </Link>
                  <div className="text-xs text-muted">{s.service.carrier}</div>
                </Td>
                <Td>{s.service.region}</Td>
                <Td numeric>
                  {s.service.transitP50}d / {s.service.transitP90}d
                </Td>
                <Td className="font-mono text-xs">
                  {formatShortDate(s.effectiveP90ShipDay)}
                  {s.capacityShifted && (
                    <span className="ml-1 text-warn-text">(was {formatShortDate(s.p90ShipDay)})</span>
                  )}
                </Td>
                <Td className="font-mono text-xs">{formatShortDateTime(s.effectiveOrderByIso, 0)}</Td>
                <Td className="font-mono text-xs text-muted">
                  {formatShortDateTime(s.effectiveOrderByIso, viewerOffsetH)}
                </Td>
                <Td numeric>{Math.round(s.maxUtilization * 100)}%</Td>
                <Td>
                  {s.isDrifted ? (
                    <Badge tone="bad">Drifted ({Math.abs(s.driftMinutes ?? 0)}m)</Badge>
                  ) : s.pendingPromise ? (
                    <Badge tone="warn">Pending</Badge>
                  ) : s.publishedPromise ? (
                    <Badge tone="ok">Published</Badge>
                  ) : (
                    <Badge tone="neutral">None</Badge>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </TableWrap>
    </div>
  );
}
