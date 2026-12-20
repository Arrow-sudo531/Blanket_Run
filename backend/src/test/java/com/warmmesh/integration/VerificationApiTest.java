package com.warmmesh.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.support.DispatchApiTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class VerificationApiTest extends DispatchApiTest {

    private Map<String, String> volunteer;
    private Map<String, String> manager;

    @BeforeEach
    void preparePeople() {
        volunteer = volunteer(50);
        manager = managerOf(shelterId);
    }

    private String arrived(int quantity) {
        String id = collected(volunteer, quantity);
        assertStatus("AWAITING_VERIFICATION", step(volunteer, id, "arrived", Map.of()));
        return id;
    }

    private Reply issue(Map<String, String> user, String id) {
        return send("POST", "/deliveries/" + id + "/qr-token", null, null, user);
    }

    private String code(String id) {
        Reply reply = issue(volunteer, id);
        assertEquals(200, reply.status(), reply.body().toString());
        return reply.body().get("verificationCode").asText();
    }

    private static Reply validate(Map<String, String> user, String code) {
        return send("POST", "/verification/validate", Map.of("verificationCode", code), null, user);
    }

    private Map<String, Object> confirmation(String id, String code, int received) {
        return Map.of("verificationCode", code, "receivedQuantity", received,
                "expectedDeliveryVersion", delivery(id).get("version").asLong());
    }

    private Reply confirm(Map<String, String> user, String id, String code, int received) {
        return send("POST", "/verification/confirm", confirmation(id, code, received), key(), user);
    }

    private Reply report(String id, String code, int counted, String reason) {
        return send("POST", "/verification/discrepancies", Map.of("verificationCode", code,
                "expectedDeliveryVersion", delivery(id).get("version").asLong(), "reportedQuantity", counted,
                "reason", reason, "custody", "AT_SHELTER"), key(), manager);
    }

    private Reply resolve(String discrepancyId, String resolution) {
        return patch("/verification/discrepancies/" + discrepancyId,
                Map.of("resolution", resolution, "details", "Checked by telephone", "version", 1));
    }

    private void assertCounters(long available, long inTransit, long delivered) {
        Map<String, AttributeValue> stock = stored(centreId, "BLANKETS");
        assertEquals(List.of(available, 0L, inTransit, delivered), List.of(counter(stock, "available"),
                counter(stock, "reserved"), counter(stock, "inTransit"), counter(stock, "delivered")));
        assertInvariant(stock);
    }

    private void assertRequest(String status, long open, long committed, long fulfilled) {
        JsonNode r = get("/requests/" + requestId).body();
        assertEquals(List.of(status, open, committed, fulfilled), List.of(r.get("status").asText(),
                r.get("openQuantity").asLong(), r.get("committedQuantity").asLong(),
                r.get("fulfilledQuantity").asLong()));
        assertEquals(r.get("requestedQuantity").asLong(), open + committed + fulfilled);
    }

    private JsonNode onSite() {
        for (JsonNode item : get("/shelters/" + shelterId + "/stock").body().get("items")) {
            if (item.get("itemType").asText().equals("BLANKETS")) {
                return item;
            }
        }
        throw new AssertionError("No blankets");
    }

    private static Map<String, AttributeValue> storedToken(String id) {
        return DB.getItem(r -> r.tableName(CONFIG.verificationTokensTable()).consistentRead(true)
                .key(Map.of("deliveryId", AttributeValue.fromS(id)))).item();
    }

    private void assertUntouched() {
        assertCounters(60, 40, 0);
        assertRequest("PARTIALLY_COMMITTED", 30, 40, 0);
        assertEquals(15, onSite().get("usableQuantity").asLong());
        assertTrue(allPages("/verification/receipts?limit=50").isEmpty());
    }

    @Test
    void completesTheSpecifiedScenario() {
        String id = arrived(40);
        String code = code(id);
        assertUntouched();

        Reply shown = validate(manager, code);
        assertEquals(200, shown.status(), shown.body().toString());
        assertEquals(40, shown.body().get("expectedQuantity").asInt());
        assertEquals("Centre A", shown.body().get("centreName").asText());
        assertEquals("Test Volunteer", shown.body().get("volunteerName").asText());
        assertEquals("AWAITING_VERIFICATION", delivery(id).get("status").asText());
        assertUntouched();

        Reply done = confirm(manager, id, code, 40);
        assertEquals(201, done.status(), done.body().toString());
        assertCounters(60, 0, 40);
        assertRequest("PARTIALLY_FULFILLED", 30, 0, 40);
        assertEquals(55, onSite().get("usableQuantity").asLong());

        JsonNode delivery = delivery(id);
        assertEquals("DELIVERED", delivery.get("status").asText());
        assertEquals(40, delivery.get("receivedQuantity").asInt());
        assertEquals(done.body().get("verifiedAt"), delivery.get("completedAt"));
        Map<String, AttributeValue> token = storedToken(id);
        assertEquals("USED", token.get("status").s());
        assertEquals(manager.get("sub"), token.get("usedBy").s());
        assertTrue(send("GET", "/volunteers/me", null, null, volunteer).body().get("activeDeliveryIds").isEmpty());

        List<String> actions = allPages("/deliveries/" + id + "/history?limit=50").stream()
                .map(e -> e.get("action").asText()).toList();
        assertEquals(1, actions.stream().filter("DELIVERY_VERIFIED"::equals).count());
        JsonNode summary = get("/verification/summary").body();
        assertEquals(0, summary.get("awaitingVerification").asInt());
        assertEquals(1, summary.get("verifiedDeliveries").asInt());
        assertEquals(40, summary.at("/verifiedItems/0/quantity").asInt() + summary.at("/verifiedItems/1/quantity").asInt()
                + summary.at("/verifiedItems/2/quantity").asInt());

        assertRefused("ALREADY_VERIFIED", validate(manager, code));
        assertRefused("ALREADY_VERIFIED", confirm(manager, id, code, 40));
        assertRefused("INVALID_STATUS", issue(volunteer, id));
        assertCounters(60, 0, 40);
        assertEquals(55, onSite().get("usableQuantity").asLong());
    }

    @Test
    void theReceiptIsReadableByThoseConcernedOnly() {
        String id = arrived(40);
        String code = code(id);
        JsonNode receipt = confirm(manager, id, code, 40).body();
        assertEquals("QR", receipt.get("verificationMethod").asText());
        assertFalse(receipt.toString().contains(code.substring(code.lastIndexOf(':') + 1)));

        assertEquals(receipt, send("GET", "/deliveries/" + id + "/receipt", null, null, volunteer).body());
        assertEquals(receipt, get("/deliveries/" + id + "/receipt").body());
        assertEquals(receipt, send("GET", "/verification/receipts/" + id, null, null, manager).body());
        assertEquals(404, send("GET", "/deliveries/" + id + "/receipt", null, null, volunteer(50)).status());

        Map<String, String> other = managerOf(registerShelter("Shelter B"));
        assertEquals(404, send("GET", "/verification/receipts/" + id, null, null, other).status());
        Reply listed = send("GET", "/verification/receipts?shelterId=" + shelterId, null, null, other);
        assertEquals(200, listed.status());
        assertTrue(listed.body().get("items").isEmpty());
        assertEquals(1, send("GET", "/verification/receipts", null, null, manager).body().get("items").size());
        for (String filter : List.of("shelterId=" + shelterId, "centreId=" + centreId, "itemType=BLANKETS",
                "volunteerId=" + receipt.get("volunteerId").asText(), "from=2026-01-15T00:00:00Z")) {
            assertEquals(1, allPages("/verification/receipts?" + filter).size(), filter);
        }
        assertTrue(allPages("/verification/receipts?itemType=JACKETS").isEmpty());
        assertTrue(allPages("/verification/receipts?to=2026-01-14T00:00:00Z").isEmpty());
    }

    @Test
    void onlyTheVolunteerOfAnArrivedDeliveryGetsACode() {
        String id = collected(volunteer, 40);
        assertRefused("INVALID_STATUS", issue(volunteer, id));
        assertStatus("AWAITING_VERIFICATION", step(volunteer, id, "arrived", Map.of()));
        assertEquals(404, issue(volunteer(50), id).status());
        assertEquals(403, issue(administrator(), id).status());
        assertEquals(403, issue(manager, id).status());

        Reply reply = issue(volunteer, id);
        String code = reply.body().get("verificationCode").asText();
        assertTrue(code.matches("WARMESH:v1:" + id + ":[A-Za-z0-9_-]{43}"), code);
        assertEquals("2026-01-15T09:40:00.000Z", reply.body().get("expiresAt").asText());
        assertEquals(600, reply.body().get("validForSeconds").asInt());
        assertFalse(storedToken(id).toString().contains(code.substring(code.lastIndexOf(':') + 1)));
    }

    @Test
    void refusesWrongReplacedAndExpiredCodes() {
        String id = arrived(40);
        String first = code(id);
        String second = code(id);
        assertNotEquals(first, second);
        assertRefused("CODE_NOT_VALID", validate(manager, first));
        assertRefused("CODE_NOT_VALID", confirm(manager, id, first, 40));
        assertRefused("CODE_NOT_VALID", validate(manager, "WARMESH:v1:" + id + ":" + "A".repeat(43)));
        assertRefused("CODE_NOT_VALID", validate(manager, second.replace(id, "DEL-0000000000000000")));
        for (String text : List.of("", id, "https://example.com", second + "A")) {
            assertEquals(400, validate(manager, text).status(), text);
        }

        DB.updateItem(r -> r.tableName(CONFIG.verificationTokensTable())
                .key(Map.of("deliveryId", AttributeValue.fromS(id))).updateExpression("SET expiresAt = :t")
                .expressionAttributeValues(Map.of(":t", AttributeValue.fromS(TODAY + "T09:30:00.000Z"))));
        assertRefused("CODE_EXPIRED", validate(manager, second));
        assertRefused("CODE_EXPIRED", confirm(manager, id, second, 40));
        assertUntouched();
        assertEquals(201, confirm(manager, id, code(id), 40).status());
    }

    @Test
    void nobodyElseCanConfirm() {
        String id = arrived(40);
        String code = code(id);
        Map<String, String> other = managerOf(registerShelter("Shelter B"));
        assertEquals("WRONG_SHELTER", validate(other, code).errorCode());
        assertEquals(403, confirm(other, id, code, 40).status());
        assertEquals(403, confirm(volunteer, id, code, 40).status());
        assertEquals(403, confirm(administrator(), id, code, 40).status());
        assertEquals(403, validate(administrator(), code).status());
        assertEquals(401, validate(null, code).status());
        assertEquals(403, send("GET", "/verification/discrepancies", null, null, manager).status());
        assertEquals(403, send("GET", "/verification/summary", null, null, volunteer).status());

        // Another organization cannot even tell that the delivery exists.
        Map<String, String> stranger = claims(user("SHELTER", "org-other"), "SHELTER");
        assertRefused("CODE_NOT_VALID", validate(stranger, code));
        assertUntouched();
    }

    @Test
    void anotherQuantityOrVersionIsRefused() {
        String id = arrived(40);
        String code = code(id);
        assertRefused("QUANTITY_MISMATCH", confirm(manager, id, code, 35));
        assertRefused("QUANTITY_MISMATCH", confirm(manager, id, code, 41));
        assertEquals(400, confirm(manager, id, code, -1).status());
        Map<String, Object> outdated = new HashMap<>(confirmation(id, code, 40));
        outdated.put("expectedDeliveryVersion", 1);
        assertEquals(409, send("POST", "/verification/confirm", outdated, key(), manager).status());
        assertEquals(400, send("POST", "/verification/confirm", confirmation(id, code, 40), null, manager).status());
        assertUntouched();
    }

    @Test
    void aRetryReturnsTheSameReceipt() {
        String id = arrived(40);
        Map<String, Object> body = confirmation(id, code(id), 40);
        String key = key();
        Reply first = send("POST", "/verification/confirm", body, key, manager);
        Reply again = send("POST", "/verification/confirm", body, key, manager);
        assertEquals(201, first.status(), first.body().toString());
        assertEquals(200, again.status());
        assertEquals(first.body(), again.body());
        assertCounters(60, 0, 40);
        assertEquals(55, onSite().get("usableQuantity").asLong());

        Map<String, Object> changed = new HashMap<>(body);
        changed.put("receivedQuantity", 39);
        assertRefused("IDEMPOTENCY_KEY_REUSED", send("POST", "/verification/confirm", changed, key, manager));
    }

    @Test
    void ofSimultaneousConfirmationsExactlyOneSucceeds() throws Exception {
        String id = arrived(40);
        Map<String, Object> body = confirmation(id, code(id), 40);
        List<Callable<Reply>> calls = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            Map<String, String> someone = managerOf(shelterId);
            calls.add(() -> send("POST", "/verification/confirm", body, key(), someone));
        }
        List<Reply> replies = together(calls);
        assertEquals(1, replies.stream().filter(r -> r.status() == 201).count(), replies.toString());
        replies.stream().filter(r -> r.status() != 201).forEach(r -> assertRefused("ALREADY_VERIFIED", r));
        assertCounters(60, 0, 40);
        assertRequest("PARTIALLY_FULFILLED", 30, 0, 40);
        assertEquals(55, onSite().get("usableQuantity").asLong());
        assertEquals(1, allPages("/verification/receipts?limit=50").size());
    }

    @Test
    void aStockReportStartedBeforeTheReceiptIsOutdated() {
        long version = onSite().get("version").asLong();
        String id = arrived(40);
        assertEquals(201, confirm(manager, id, code(id), 40).status());
        Map<String, Object> report = Map.of("items",
                List.of(Map.of("itemType", "BLANKETS", "usableQuantity", 55, "version", version)));
        assertEquals(409, send("PATCH", "/shelters/" + shelterId + "/stock", report, null, manager).status());
        assertEquals(55, onSite().get("usableQuantity").asLong());
    }

    @Test
    void aWholeRequestBecomesFulfilledAndStockCanStartAtNothing() {
        requestId = request(shelterId, "JACKETS", 10);
        donate(centreId, "JACKETS", 10);
        String id = arrived(10);
        assertEquals(201, confirm(manager, id, code(id), 10).status());
        assertRequest("FULFILLED", 0, 0, 10);
        for (JsonNode item : get("/shelters/" + shelterId + "/stock").body().get("items")) {
            if (item.get("itemType").asText().equals("JACKETS")) {
                assertEquals(10, item.get("usableQuantity").asLong());
            }
        }
    }

    @Test
    void aDiscrepancyStopsVerificationAndMovesNothing() {
        String id = arrived(40);
        String code = code(id);
        assertEquals(400, report(id, code, 40, "MISSING").status());
        Reply reported = report(id, code, 35, "MISSING");
        assertEquals(201, reported.status(), reported.body().toString());
        assertEquals(-5, reported.body().get("difference").asInt());
        assertUntouched();

        JsonNode delivery = delivery(id);
        assertEquals("REQUIRES_REVIEW", delivery.get("status").asText());
        assertEquals("RECEIPT_DISCREPANCY", delivery.at("/issue/kind").asText());
        assertEquals("REVOKED", storedToken(id).get("status").s());
        assertRefused("DELIVERY_UNDER_REVIEW", validate(manager, code));
        assertRefused("INVALID_STATUS", issue(volunteer, id));
        // The general way out of a review would hide the open report.
        assertRefused("DISCREPANCY_OPEN", step(administrator(), id, "resolve", Map.of("reason", "It is fine")));
        assertEquals(1, allPages("/verification/discrepancies?status=OPEN").size());
        assertEquals(1, get("/verification/summary").body().get("openDiscrepancies").asInt());
    }

    @Test
    void aRecountLeadsBackToTheShelter() {
        String id = arrived(40);
        String old = code(id);
        String report = report(id, old, 35, "COUNTING").body().get("discrepancyId").asText();
        Reply resolved = resolve(report, "RECOUNT");
        assertEquals(200, resolved.status(), resolved.body().toString());
        assertEquals("AWAITING_VERIFICATION", resolved.body().get("deliveryStatus").asText());
        assertRefused("CODE_REVOKED", validate(manager, old));
        assertUntouched();
        assertEquals(409, resolve(report, "RECOUNT").status());
        assertEquals(201, confirm(manager, id, code(id), 40).status());
        assertCounters(60, 0, 40);
    }

    @Test
    void missingItemsAreWrittenOffAndNeededAgain() {
        String id = arrived(40);
        String report = report(id, code(id), 35, "MISSING").body().get("discrepancyId").asText();
        assertEquals(200, resolve(report, "QUANTITY_CORRECTED").status());
        assertCounters(60, 35, 0);
        assertEquals(-5, counter(stored(centreId, "BLANKETS"), "netAdjustments"));
        assertRequest("PARTIALLY_COMMITTED", 35, 35, 0);
        assertEquals("AWAITING_VERIFICATION", delivery(id).get("status").asText());

        assertEquals(201, confirm(manager, id, code(id), 35).status());
        assertCounters(60, 0, 35);
        assertRequest("PARTIALLY_FULFILLED", 35, 0, 35);
        assertEquals(50, onSite().get("usableQuantity").asLong());
    }

    @Test
    void extraItemsAndEmptyHandsCannotBeCorrected() {
        String id = arrived(40);
        String report = report(id, code(id), 45, "UNEXPECTED_ADDITIONAL").body().get("discrepancyId").asText();
        assertRefused("CANNOT_CORRECT_QUANTITY", resolve(report, "QUANTITY_CORRECTED"));
        assertEquals(400, resolve(report, "RETURNED").status());
        assertEquals(200, resolve(report, "RECOUNT").status());
        report = report(id, code(id), 0, "DAMAGED").body().get("discrepancyId").asText();
        assertRefused("CANNOT_CORRECT_QUANTITY", resolve(report, "QUANTITY_CORRECTED"));

        assertStatus("CANCELLED", step(administrator(), id, "confirm-return",
                Map.of("quantityReturned", 38, "reason", "Wet, back at the centre")));
        JsonNode closed = get("/verification/discrepancies/" + report).body();
        assertEquals("RESOLVED", closed.get("status").asText());
        assertEquals("RETURNED", closed.get("resolution").asText());
        assertCounters(98, 0, 0);
        assertRequest("OPEN", 70, 0, 0);
    }

    @Test
    void codesOfReplacedDeliveriesStopWorkingAndTheOthersStayActive() {
        String id = arrived(40);
        String old = code(id);
        String second = request(registerShelter("Shelter B"), "BLANKETS", 15);
        // A volunteer cannot undo the arrival; an administrator can, when the shelter is unable to verify.
        assertRefused("INVALID_STATUS", step(volunteer, id, "report-disruption", Map.of("reason", "Shelter closed")));
        assertStatus("REQUIRES_REVIEW", step(administrator(), id, "report-disruption", Map.of("reason", "Shelter closed")));
        assertRefused("DELIVERY_UNDER_REVIEW", validate(manager, old));

        Reply plan = post("/reallocation-plans", Map.of("deliveryId", id, "reason", "Shelter B needs some",
                "version", delivery(id).get("version").asLong(), "destinations", List.of(
                        Map.of("requestId", requestId, "quantity", 25), Map.of("requestId", second, "quantity", 15))), key());
        assertEquals(201, plan.status(), plan.body().toString());
        Reply accepted = send("POST", "/reallocation-plans/" + plan.body().get("planId").asText() + "/accept",
                Map.of("version", 1), key(), volunteer);
        assertEquals(200, accepted.status(), accepted.body().toString());
        assertRefused("CODE_REVOKED", validate(manager, old));
        assertRefused("INVALID_STATUS", issue(volunteer, id));

        List<JsonNode> children = allPages("/deliveries?status=IN_TRANSIT");
        assertEquals(2, children.size());
        String own = children.stream().filter(d -> d.at("/shelter/id").asText().equals(shelterId)).findFirst()
                .orElseThrow().get("deliveryId").asText();
        assertStatus("AWAITING_VERIFICATION", step(volunteer, own, "arrived", Map.of()));
        Reply receipt = confirm(manager, own, code(own), 25);
        assertEquals(201, receipt.status(), receipt.body().toString());
        assertEquals(id, receipt.body().get("parentDeliveryId").asText());
        assertCounters(60, 15, 25);
        assertEquals(1, send("GET", "/volunteers/me", null, null, volunteer).body().get("activeDeliveryIds").size());
    }

    @Test
    void closingAReviewAfterArrivalWaitsForVerificationAgain() {
        String id = arrived(40);
        assertStatus("REQUIRES_REVIEW", step(administrator(), id, "report-disruption", Map.of("reason", "Nobody there")));
        assertStatus("AWAITING_VERIFICATION", step(administrator(), id, "resolve", Map.of("reason", "They are back")));
        assertEquals(201, confirm(manager, id, code(id), 40).status());
    }
}
