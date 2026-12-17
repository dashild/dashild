import Link from "next/link";

import { definePage } from "@dashild/core";

import { prisma } from "../../lib/prisma";

function parseMonth(value: string | string[] | undefined): Date {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw && /^\d{4}-\d{2}$/.test(raw)) {
    const [year, month] = raw.split("-").map(Number);
    if (year && month && month >= 1 && month <= 12) {
      return new Date(year, month - 1, 1);
    }
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const STAFF_ROLES = new Set(["ADMIN", "VET", "RECEPTION"]);

export const calendarPage = definePage({
  slug: "calendar",
  label: "Calendar",
  icon: "calendar",
  group: "Clinic",
  canView: ({ user }) =>
    Boolean(
      user.organizationId &&
        user.roles?.some((role) => STAFF_ROLES.has(role)),
    ),

  async render({ user, locale, path, searchParams }) {
    const organizationId = user.organizationId;
    if (!organizationId) return null;

    const month = parseMonth(searchParams.month);
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    const previousMonth = new Date(month.getFullYear(), month.getMonth() - 1, 1);

    const appointments = await prisma.appointment.findMany({
      where: {
        organizationId,
        startsAt: { gte: month, lt: nextMonth },
      },
      include: {
        pet: { select: { name: true } },
        vet: { select: { name: true } },
      },
      orderBy: { startsAt: "asc" },
    });

    const byDay = new Map<string, typeof appointments>();
    for (const appointment of appointments) {
      const key = dayKey(appointment.startsAt);
      const list = byDay.get(key) ?? [];
      list.push(appointment);
      byDay.set(key, list);
    }

    const intlLocale = locale === "es" ? "es-ES" : "en-US";
    const title = new Intl.DateTimeFormat(intlLocale, {
      month: "long",
      year: "numeric",
    }).format(month);
    const weekdayFormat = new Intl.DateTimeFormat(intlLocale, {
      weekday: "short",
    });
    const timeFormat = new Intl.DateTimeFormat(intlLocale, {
      timeStyle: "short",
    });

    // Monday-first month grid.
    const firstWeekday = (month.getDay() + 6) % 7;
    const daysInMonth = new Date(
      month.getFullYear(),
      month.getMonth() + 1,
      0,
    ).getDate();
    const cells: (Date | null)[] = [
      ...Array.from({ length: firstWeekday }, () => null),
      ...Array.from(
        { length: daysInMonth },
        (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1),
      ),
    ];
    const weekdays = Array.from(
      { length: 7 },
      (_, index) => new Date(2024, 0, 1 + index),
    );

    const base = `${path}/calendar`;
    const today = dayKey(new Date());

    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
            <p className="text-sm text-muted-foreground">
              Appointments for the active clinic.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`${base}?month=${monthKey(previousMonth)}`}
              className="inline-flex min-h-11 items-center rounded-md border px-3 text-sm sm:min-h-9"
            >
              Previous
            </Link>
            <span className="min-w-32 text-center text-sm font-medium capitalize">
              {title}
            </span>
            <Link
              href={`${base}?month=${monthKey(nextMonth)}`}
              className="inline-flex min-h-11 items-center rounded-md border px-3 text-sm sm:min-h-9"
            >
              Next
            </Link>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border">
          <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-xs font-medium text-muted-foreground">
            {weekdays.map((weekday) => (
              <div key={weekday.toISOString()} className="px-1 py-2 capitalize">
                {weekdayFormat.format(weekday)}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((date, index) => {
              if (!date) {
                return (
                  <div
                    key={`empty-${index}`}
                    className="min-h-24 border-b border-r bg-muted/20 last:border-r-0"
                  />
                );
              }
              const key = dayKey(date);
              const dayAppointments = byDay.get(key) ?? [];
              return (
                <div
                  key={key}
                  className="min-h-24 min-w-0 border-b border-r p-1.5 last:border-r-0 sm:p-2"
                >
                  <div
                    className={`mb-1 text-xs font-medium ${
                      key === today ? "text-primary" : "text-muted-foreground"
                    }`}
                  >
                    {date.getDate()}
                  </div>
                  <div className="flex min-w-0 flex-col gap-1">
                    {dayAppointments.map((appointment) => (
                      <Link
                        key={appointment.id}
                        href={`${path}/appointments/${appointment.id}`}
                        className="block min-w-0 truncate rounded bg-primary/10 px-1 py-0.5 text-[11px] text-primary hover:bg-primary/20"
                        title={`${timeFormat.format(appointment.startsAt)} ${appointment.pet?.name ?? ""} — ${appointment.reason}`}
                      >
                        <span className="font-medium">
                          {timeFormat.format(appointment.startsAt)}
                        </span>{" "}
                        {appointment.pet?.name ?? appointment.reason}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  },
});
