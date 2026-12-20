package com.warmmesh.service;

import java.util.List;
import java.util.Map;
import java.util.Set;

/** Delivers notifications to phones. */
public interface PushSender {

    /** @param data tells the app what to open; it loads the details itself, after signing in */
    record Message(String token, String title, String body, Map<String, String> data) {
    }

    /**
     * Sends them, in batches if there are many.
     *
     * @return the tokens that no longer belong to an installed app
     * @throws RuntimeException if nothing at all was sent, so that trying again is safe
     */
    Set<String> send(List<Message> messages);
}
