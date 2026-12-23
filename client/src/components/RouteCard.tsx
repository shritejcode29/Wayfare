import type { ScoredRoute, TransportMode } from '../types/route.ts';

interface RouteCardProps {
  route: ScoredRoute;
  isSelected: boolean;
  recalculatingLegIndex: number | null;
  budgetWarning?: boolean;
  onSelect: () => void;
  onSwitchLeg: (legIndex: number, newMode: TransportMode) => void;
}

const MODE_CHIP_STYLES: Record<TransportMode, string> = {
  train: 'bg-mode-trainBg text-mode-trainText',
  metro: 'bg-mode-metroBg text-mode-metroText',
  cab: 'bg-mode-cabBg text-mode-cabText',
  bus: 'bg-mode-busBg text-mode-busText',
  walk: 'bg-mode-walkBg text-mode-walkText',
  auto: 'bg-mode-cabBg text-mode-cabText',
  flight: 'bg-mode-metroBg text-mode-metroText',
  'self-drive': 'bg-mode-trainBg text-mode-trainText',
};

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}

function formatModeLabel(mode: TransportMode): string {
  if (mode === 'self-drive') return 'Self-drive';
  return mode.charAt(0).toUpperCase() + mode.slice(1);
}

function formatFareRange(min: number, max: number): string {
  if (min === 0 && max === 0) return 'approx. ₹0';
  if (min === max) return `approx. ₹${min.toLocaleString('en-IN')}`;
  return `approx. ₹${min.toLocaleString('en-IN')}–₹${max.toLocaleString('en-IN')}`;
}

function formatScheduleTime(value: string): string {
  return new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function getBadgeText(route: ScoredRoute): string {
  if (route.labels.includes('Recommended')) return 'EASIEST AND MOST COMFORTABLE';
  if (route.labels.includes('Cheapest')) return 'CHEAPEST';
  if (route.labels.includes('Fastest') || route.labels.includes('Fewest changes')) {
    return 'FASTEST DOOR TO DOOR';
  }
  return 'FLEXIBLE OPTION';
}

function getRouteTitle(route: ScoredRoute): string {
  if (route.legs.length === 1) {
    return `Direct ${formatModeLabel(route.legs[0].mode)}`;
  }
  return route.legs.map((leg) => formatModeLabel(leg.mode)).join(' + ');
}

export default function RouteCard({
  route,
  isSelected,
  recalculatingLegIndex,
  budgetWarning = false,
  onSelect,
  onSwitchLeg,
}: RouteCardProps) {
  const isRecommended = route.labels.includes('Recommended');
  const badgeText = getBadgeText(route);

  return (
    <article
      className={`rounded-card border bg-wayfare-surface p-5 shadow-sm transition-shadow sm:p-6 ${
        isSelected
          ? 'border-wayfare-teal ring-2 ring-wayfare-mintLight'
          : 'border-wayfare-mintBorder/80'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1.5">
          <span className="inline-block rounded-full bg-wayfare-amberBg px-3 py-1 text-[11px] font-semibold tracking-wide text-wayfare-amberText">
            {badgeText}
          </span>
          <h3 className="text-lg font-bold text-wayfare-text">{getRouteTitle(route)}</h3>
        </div>
        <span className="text-xs font-light text-wayfare-textSecondary">
          {route.changes === 0 ? 'Direct · 0 changes' : `${route.changes} change(s)`}
        </span>
      </div>

      <ol className="mt-4 space-y-3">
        {route.legs.map((leg, index) => {
          const modeOptions = Array.from(new Set([leg.mode, ...leg.switchableModes]));
          const isUpdating = recalculatingLegIndex === index;

          return (
            <li
              key={`${leg.fromPlace.name}-${leg.toPlace.name}-${index}`}
              className="rounded-input border border-wayfare-borderSubtle bg-wayfare-bg/60 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${MODE_CHIP_STYLES[leg.mode]}`}
                  >
                    {formatModeLabel(leg.mode)}
                  </span>
                  <span
                    className={`rounded-full px-2 py-1 text-[11px] font-medium ${
                      leg.dataConfidence === 'scheduled'
                        ? 'bg-mode-trainBg text-mode-trainText'
                        : leg.dataConfidence === 'unverified'
                          ? 'bg-orange-100 text-orange-800 ring-1 ring-orange-300'
                          : 'bg-wayfare-amberBg text-wayfare-amberText'
                    }`}
                  >
                    {leg.dataConfidence === 'scheduled'
                      ? 'Scheduled'
                      : leg.dataConfidence === 'unverified'
                        ? 'Unverified'
                        : 'Estimated'}
                  </span>
                  <span className="text-sm font-normal text-wayfare-text">
                    {leg.fromPlace.name} to {leg.toPlace.name}
                  </span>
                </div>
                <div className="text-right text-xs text-wayfare-textSecondary">
                  <span className="font-medium text-wayfare-text">
                    {formatDuration(leg.durationMin)}
                  </span>
                  {' · '}
                  <span>{formatFareRange(leg.fareMin, leg.fareMax)}</span>
                </div>
              </div>

              {leg.scheduledDepartureAt && leg.scheduledArrivalAt && (
                <p className="mt-2 text-xs text-wayfare-textSecondary">
                  Departs {formatScheduleTime(leg.scheduledDepartureAt)} · arrives{' '}
                  {formatScheduleTime(leg.scheduledArrivalAt)}
                </p>
              )}
              {leg.scheduledFrequency && (
                <p className="mt-2 text-xs text-wayfare-textSecondary">
                  Service hours {leg.scheduledFrequency.firstTrain}–
                  {leg.scheduledFrequency.lastTrain}
                  {' · '}Peak every {leg.scheduledFrequency.headwayPeakMin[0]}–
                  {leg.scheduledFrequency.headwayPeakMin[1]} min
                  {' · '}Off-peak every {leg.scheduledFrequency.headwayOffPeakMin[0]}–
                  {leg.scheduledFrequency.headwayOffPeakMin[1]} min
                </p>
              )}
              {leg.nextDepartures && leg.nextDepartures.length > 0 && (
                <div className="mt-2 text-xs text-wayfare-textSecondary">
                  Next departures:{' '}
                  {leg.nextDepartures
                    .map(
                      (departure) =>
                        `${formatScheduleTime(departure.departureAt)} (${departure.serviceName})`,
                    )
                    .join(' · ')}
                </div>
              )}
              {leg.bookingUrl && (
                <a
                  href={leg.bookingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block text-xs font-medium text-wayfare-teal underline"
                >
                  Check availability / book
                </a>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs font-light text-wayfare-textSecondary">
                  Switch this leg:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {modeOptions.map((optionMode) => {
                    const active = optionMode === leg.mode;
                    return (
                      <button
                        key={optionMode}
                        type="button"
                        disabled={active || isUpdating}
                        onClick={() => onSwitchLeg(index, optionMode)}
                        aria-pressed={active}
                        className={`min-h-touch rounded-input px-3 text-xs font-medium transition-colors ${
                          active
                            ? 'bg-wayfare-text text-white'
                            : 'border border-wayfare-border bg-wayfare-surface text-wayfare-text hover:border-wayfare-teal hover:bg-wayfare-mintSoft'
                        } disabled:cursor-default`}
                      >
                        {isUpdating && !active ? '...' : formatModeLabel(optionMode)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {budgetWarning && (
        <div
          role="alert"
          className="mt-3 rounded-input border border-wayfare-amberBg bg-wayfare-amberBg/70 px-3.5 py-2.5 text-xs font-medium text-wayfare-amberText"
        >
          Switching this leg pushed the route total over your max budget per person.
        </div>
      )}

      <footer className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-wayfare-borderSubtle pt-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-base font-bold text-wayfare-text">
              {formatDuration(route.totalDurationMin)}
            </span>
            <span className="text-sm font-medium text-wayfare-teal">
              {formatFareRange(route.totalFareMin, route.totalFareMax)} / person
            </span>
          </div>
          <div>
            <span
              className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${
                route.withinBudget
                  ? 'bg-mode-trainBg text-mode-trainText'
                  : 'bg-wayfare-amberBg text-wayfare-amberText'
              }`}
            >
              {route.withinBudget ? 'WITHIN YOUR BUDGET' : 'OVER YOUR BUDGET'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onSelect}
          className={`min-h-touch rounded-input px-4 py-2 text-sm font-medium transition-colors ${
            isRecommended
              ? 'bg-wayfare-teal text-white hover:opacity-95'
              : 'border border-wayfare-teal bg-wayfare-surface text-wayfare-teal hover:bg-wayfare-mintSoft'
          }`}
        >
          {isSelected ? 'Selected route' : 'Select this route'}
        </button>
      </footer>
    </article>
  );
}
