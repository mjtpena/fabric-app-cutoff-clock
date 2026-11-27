import { Callout, Card, PageHeader, Section, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import { DRIFT_THRESHOLD_MIN, EXTEND_LIMIT_H, FULL_AT, PICK_LEAD_H, WARN_AT } from '../domain/config';

export function AboutPage() {
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="About Cutoff Clock"
        subtitle="Evidence-based carrier cutoffs, capacity-aware last ship days, and banner drift guards."
      />

      <Card>
        <div className="space-y-3 text-sm leading-relaxed text-fg">
          <p>
            Storefront holiday banners are often typed into a CMS weeks in advance and forgotten. When a carrier adds a
            weekend blackout, a distribution centre runs past 95% capacity, or shoppers misread DC local cutoffs,
            promised delivery dates quietly break.
          </p>
          <p>
            <strong>Cutoff Clock</strong> computes an evidence-based order-by timestamp for every carrier service from
            p50/p90 transit days, blackout dates, and daily DC capacity, and gates banner promises behind manager
            approval while flagging any published banner that drifts by more than an hour.
          </p>
        </div>
      </Card>

      <Section title="Rules & thresholds (config.ts)">
        <TableWrap label="Cutoff Clock rules">
          <Table density="compact">
            <thead>
              <tr>
                <Th>Rule / constant</Th>
                <Th numeric>Value</Th>
                <Th>Formula & effect</Th>
              </tr>
            </thead>
            <tbody>
              <Tr>
                <Td className="font-medium">Last ship day</Td>
                <Td numeric>p50 / p90</Td>
                <Td className="font-mono text-xs">
                  subBusinessDays(deadline, transit, blackouts, shipsWeekends)
                </Td>
              </Tr>
              <Tr>
                <Td className="font-medium">Order-by pick lead</Td>
                <Td numeric>{PICK_LEAD_H} hours</Td>
                <Td className="font-mono text-xs">lastShipDay at (cutoffHour − {PICK_LEAD_H}h) DC local</Td>
              </Tr>
              <Tr>
                <Td className="font-medium">Capacity shift</Td>
                <Td numeric>
                  {(WARN_AT * 100).toFixed(0)}% / {(FULL_AT * 100).toFixed(0)}%
                </Td>
                <Td>
                  Amber warning ≥{(WARN_AT * 100).toFixed(0)}%; ≥{(FULL_AT * 100).toFixed(0)}% moves effective last ship day to latest earlier open day.
                </Td>
              </Tr>
              <Tr>
                <Td className="font-medium">Evidence guard</Td>
                <Td numeric>±{EXTEND_LIMIT_H}h</Td>
                <Td>
                  Promises after p90 are refused. Extending later (with note) or tightening &gt;{EXTEND_LIMIT_H}h requires manager approval.
                </Td>
              </Tr>
              <Tr>
                <Td className="font-medium">Banner drift</Td>
                <Td numeric>&gt;{DRIFT_THRESHOLD_MIN} min</Td>
                <Td>Published banners differing &gt;1 hour from recomputed cutoff appear in Today as drifted.</Td>
              </Tr>
            </tbody>
          </Table>
        </TableWrap>
      </Section>

      <Callout tone="info" title="Operational decision support">
        Cutoff Clock supports e-commerce logistics planning and storefront promise governance. It is an operational
        planning aid and not legal, consumer-protection, or carrier SLA advice.
      </Callout>
    </div>
  );
}
