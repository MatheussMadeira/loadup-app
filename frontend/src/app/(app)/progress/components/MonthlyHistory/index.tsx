"use client";

import { useState } from "react";

import CalendarGrid from "@/components/CalendarGrid";
import DayDetailContent from "@/components/DayDetailContent";
import EmptyState from "@/components/EmptyState";
import Modal from "@/components/Modal";
import { strings } from "@/constants/strings";
import { useDayDetails, useMonthlyCalendar } from "@/hooks/useCalendar";
import { formatFullDate } from "@/lib/formatDate";

import { Card, Eyebrow, Skeleton } from "@/components/ui";

function DayModalBody({ date }: { date: string }) {
  const dayDetails = useDayDetails(date);

  if (dayDetails.isLoading) {
    return <Skeleton $h={160} $radius={14} />;
  }

  if (dayDetails.error || !dayDetails.data) {
    return <p>{strings.common.error}</p>;
  }

  const records = dayDetails.data.recordedSession?.records ?? [];

  if (records.length === 0) {
    return (
      <EmptyState
        title={strings.sessionHistory.missedDayTitle}
        description={strings.sessionHistory.missedDaySubtitle}
      />
    );
  }

  return (
    <DayDetailContent
      plannedExercises={dayDetails.data.plannedWorkout?.exercises}
      records={records}
    />
  );
}

export default function MonthlyHistory() {
  const now = new Date();
  const [cursor, setCursor] = useState({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const monthly = useMonthlyCalendar(cursor.year, cursor.month);

  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <Eyebrow as="h2" style={{ margin: 0 }}>
        {strings.progression.monthlyHistoryTitle}
      </Eyebrow>

      {monthly.isLoading || !monthly.data ? (
        <Skeleton $h={320} $radius={14} />
      ) : (
        <CalendarGrid
          calendar={monthly.data}
          onMonthChange={(year, month) => setCursor({ year, month })}
          onDaySelect={setSelectedDate}
        />
      )}

      <Modal
        isOpen={selectedDate !== null}
        onClose={() => setSelectedDate(null)}
        title={selectedDate ? formatFullDate(selectedDate) : undefined}
      >
        {selectedDate && <DayModalBody date={selectedDate} />}
      </Modal>
    </Card>
  );
}
