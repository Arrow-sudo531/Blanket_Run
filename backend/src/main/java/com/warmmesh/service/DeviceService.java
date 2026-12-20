package com.warmmesh.service;

import com.warmmesh.dto.DeviceRequest;
import com.warmmesh.exception.ApiException;
import com.warmmesh.repository.DeviceRepository;

import java.time.Clock;
import java.util.Map;
import java.util.regex.Pattern;

/** The phones that the caller gets notifications on. */
public final class DeviceService {

    private static final Pattern TOKEN = Pattern.compile("Expo(nent)?PushToken\\[[A-Za-z0-9_-]{10,100}]");

    private final DeviceRepository devices;
    private final Clock clock;

    public DeviceService(DeviceRepository devices, Clock clock) {
        this.devices = devices;
        this.clock = clock;
    }

    public Map<String, Boolean> register(String userId, DeviceRequest body) {
        devices.save(token(body), userId, clock.instant());
        return Map.of("registered", true);
    }

    public Map<String, Boolean> remove(String userId, DeviceRequest body) {
        devices.remove(token(body), userId);
        return Map.of("registered", false);
    }

    private static String token(DeviceRequest body) {
        if (body.token() == null || !TOKEN.matcher(body.token()).matches()) {
            throw ApiException.validation(Map.of("token", "Must be an Expo push token."));
        }
        return body.token();
    }
}
