package com.mclavis.medcheck;

import static org.junit.Assert.assertEquals;

import java.time.LocalDateTime;
import org.junit.Test;

public class MessagesTest {
    @Test
    public void slotLabel() {
        assertEquals("오전 11시", Messages.slotLabel(660));
        assertEquals("오후 7시", Messages.slotLabel(1140));
        assertEquals("오후 7시 30분", Messages.slotLabel(1170));
        assertEquals("오전 12시", Messages.slotLabel(0));
        assertEquals("오후 12시", Messages.slotLabel(720));
    }

    @Test
    public void clock() {
        assertEquals("오전 11:03", Messages.clock(11, 3));
        assertEquals("오후 12:05", Messages.clock(12, 5));
        assertEquals("오전 12:07", Messages.clock(0, 7));
        assertEquals("오후 7:30", Messages.clock(19, 30));
    }

    @Test
    public void taken() {
        assertEquals("[약 알림] 어머니께서 오전 11시 약을 드셨어요. (10월 15일 오전 11:03 확인)",
                Messages.taken("어머니", 660, LocalDateTime.of(2026, 10, 15, 11, 3)));
    }

    @Test
    public void missed() {
        assertEquals("[약 알림] 어머니께서 오후 7시 약을 아직 안 드셨어요. 알람이 30분째 울리고 있어요. 전화로 확인해 주세요.",
                Messages.missed("어머니", 1140, 30));
    }
}
