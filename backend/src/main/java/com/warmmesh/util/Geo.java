package com.warmmesh.util;

public final class Geo {

    private static final double EARTH_RADIUS_KM = 6371;

    private Geo() {
    }

    /** The distance in a straight line, to 0.1 km. The way by road is longer. */
    public static double straightLineKm(double latitude1, double longitude1, double latitude2, double longitude2) {
        double lat = Math.toRadians(latitude2 - latitude1) / 2;
        double lon = Math.toRadians(longitude2 - longitude1) / 2;
        double a = Math.pow(Math.sin(lat), 2) + Math.pow(Math.sin(lon), 2)
                * Math.cos(Math.toRadians(latitude1)) * Math.cos(Math.toRadians(latitude2));
        return Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a))) * 10) / 10.0;
    }
}
