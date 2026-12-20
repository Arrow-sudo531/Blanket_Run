package com.warmmesh.unit;

import com.warmmesh.model.RequestStatus;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.junit.jupiter.api.Assertions.assertEquals;

class RequestStatusTest {

    @ParameterizedTest
    @CsvSource({
            "10, 0, 0, OPEN",
            "10, 4, 0, PARTIALLY_COMMITTED",
            "10, 10, 0, FULLY_COMMITTED",
            "10, 6, 4, PARTIALLY_FULFILLED",
            "10, 0, 10, FULFILLED",
    })
    void theStatusFollowsFromTheQuantities(long requested, long committed, long fulfilled, RequestStatus expected) {
        assertEquals(expected, RequestStatus.of(requested, committed, fulfilled));
    }
}
