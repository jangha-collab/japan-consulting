package com.mclavis.medcheck;

import static org.junit.Assert.assertEquals;

import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.junit.Test;

public class ScheduleTest {
    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final int[] SLOTS = {11 * 60, 19 * 60};

    private static ZonedDateTime at(int h, int m) {
        return ZonedDateTime.of(2026, 10, 15, h, m, 0, 0, SEOUL);
    }

    @Test
    public void nextOccurrenceLaterToday() {
        assertEquals(at(11, 0), Schedule.nextOccurrence(at(9, 30), 660));
    }

    @Test
    public void nextOccurrenceTomorrowWhenPassedOrEqual() {
        assertEquals(at(11, 0).plusDays(1), Schedule.nextOccurrence(at(11, 0), 660));
        assertEquals(at(11, 0).plusDays(1), Schedule.nextOccurrence(at(20, 0), 660));
    }

    @Test
    public void dueSlot() {
        assertEquals(-1, Schedule.dueSlot(LocalTime.of(10, 59), SLOTS));
        assertEquals(0, Schedule.dueSlot(LocalTime.of(11, 0), SLOTS));
        assertEquals(0, Schedule.dueSlot(LocalTime.of(18, 59), SLOTS));
        assertEquals(1, Schedule.dueSlot(LocalTime.of(23, 0), SLOTS));
    }

    @Test
    public void dueSlotWithUnorderedTimes() {
        int[] slots = {19 * 60, 11 * 60};
        assertEquals(1, Schedule.dueSlot(LocalTime.of(12, 0), slots));
        assertEquals(0, Schedule.dueSlot(LocalTime.of(20, 0), slots));
    }

    @Test
    public void conflicts() {
        assertEquals(true, Schedule.conflicts(SLOTS, 0, 19 * 60));
        assertEquals(false, Schedule.conflicts(SLOTS, 0, 11 * 60));
        assertEquals(false, Schedule.conflicts(SLOTS, 1, 20 * 60));
    }

    @Test
    public void missedRemaining() {
        long start = 1_000_000L;
        assertEquals(30 * 60_000L, Schedule.missedRemainingMs(start, start, 30));
        assertEquals(20 * 60_000L, Schedule.missedRemainingMs(start, start + 10 * 60_000L, 30));
        assertEquals(0L, Schedule.missedRemainingMs(start, start + 40 * 60_000L, 30));
    }
}
