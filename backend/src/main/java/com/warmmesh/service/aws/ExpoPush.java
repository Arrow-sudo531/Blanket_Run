package com.warmmesh.service.aws;

import com.fasterxml.jackson.databind.JsonNode;
import com.warmmesh.service.PushSender;
import com.warmmesh.util.Json;
import com.warmmesh.util.Log;

import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Expo's push service, which passes Android notifications on to Firebase Cloud Messaging. */
public final class ExpoPush implements PushSender {

    private static final URI SEND = URI.create("https://exp.host/--/api/v2/push/send");
    private static final int BATCH = 100;
    private static final int TIMEOUT_MILLIS = 8_000;

    private final URI address;

    public ExpoPush() {
        this(SEND);
    }

    /** @param address for tests */
    public ExpoPush(URI address) {
        this.address = address;
    }

    @Override
    public Set<String> send(List<Message> messages) {
        Set<String> gone = new HashSet<>();
        for (int start = 0; start < messages.size(); start += BATCH) {
            List<Message> batch = messages.subList(start, Math.min(messages.size(), start + BATCH));
            try {
                read(batch, post(batch), gone);
            } catch (IOException | RuntimeException e) {
                if (start == 0) {
                    throw new IllegalStateException("The push service could not be reached", e);
                }
                // Trying again would repeat the batches that went out. The app also asks for changes itself.
                Log.error("Some notifications were not sent", Map.of("count", messages.size() - start), e);
                break;
            }
        }
        return gone;
    }

    private JsonNode post(List<Message> batch) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) address.toURL().openConnection();
        connection.setConnectTimeout(TIMEOUT_MILLIS);
        connection.setReadTimeout(TIMEOUT_MILLIS);
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        connection.setRequestProperty("Content-Type", "application/json");
        connection.setRequestProperty("Accept", "application/json");
        try (var out = connection.getOutputStream()) {
            out.write(Json.write(batch.stream().map(m -> Map.of("to", m.token(), "title", m.title(),
                    "body", m.body(), "data", m.data(), "channelId", "deliveries", "priority", "high",
                    "sound", "default")).toList()).getBytes(StandardCharsets.UTF_8));
        }
        if (connection.getResponseCode() != 200) {
            throw new IOException("Status " + connection.getResponseCode());
        }
        try (var in = connection.getInputStream()) {
            return Json.readTree(new String(in.readAllBytes(), StandardCharsets.UTF_8)).path("data");
        }
    }

    /** One ticket for each message, in the same order. */
    private static void read(List<Message> batch, JsonNode tickets, Set<String> gone) {
        for (int i = 0; i < batch.size(); i++) {
            JsonNode ticket = tickets.path(i);
            if ("ok".equals(ticket.path("status").asText())) {
                continue;
            }
            String error = ticket.at("/details/error").asText("unknown");
            if ("DeviceNotRegistered".equals(error)) {
                gone.add(batch.get(i).token());
            } else {
                Log.info("notification refused", Map.of("error", error));
            }
        }
    }
}
