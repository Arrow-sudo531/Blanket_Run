package com.warmmesh.security;

import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.Role;
import com.warmmesh.model.UserProfile;
import com.warmmesh.repository.UserRepository;

import java.util.Arrays;
import java.util.Map;
import java.util.Set;

/**
 * Turns claims that API Gateway has already verified into a user. Both the Cognito group in the
 * token and the server-side profile must agree on the role, so neither one alone grants access.
 */
public final class Authenticator {

    private final UserRepository users;

    public Authenticator(UserRepository users) {
        this.users = users;
    }

    /** The ID of whoever signed in, who may not have any access to WarmMesh. */
    public String subject(APIGatewayV2HTTPEvent event) {
        Map<String, String> claims = claims(event);
        String subject = claims.get("sub");
        if (subject == null || subject.isBlank() || !"access".equals(claims.get("token_use"))) {
            throw ApiException.unauthorized("Sign in to continue.");
        }
        return subject;
    }

    public UserProfile authenticate(APIGatewayV2HTTPEvent event) {
        UserProfile profile = users.find(subject(event));
        if (profile == null) {
            throw ApiException.forbidden("NOT_PROVISIONED",
                    "Your account has not been set up for WarmMesh. Contact an administrator.");
        }
        if (!groups(claims(event).get("cognito:groups")).contains(profile.role().name())) {
            throw ApiException.forbidden("FORBIDDEN", "Your account does not have the role it needs.");
        }
        return profile;
    }

    public void authorize(UserProfile user, Set<Role> allowed) {
        if (!allowed.contains(user.role())) {
            throw ApiException.forbidden("FORBIDDEN", "You do not have permission to do this.");
        }
    }

    private static Map<String, String> claims(APIGatewayV2HTTPEvent event) {
        var context = event.getRequestContext();
        if (context == null || context.getAuthorizer() == null || context.getAuthorizer().getJwt() == null
                || context.getAuthorizer().getJwt().getClaims() == null) {
            throw ApiException.unauthorized("Sign in to continue.");
        }
        return context.getAuthorizer().getJwt().getClaims();
    }

    /** HTTP APIs flatten an array claim to text such as {@code [ADMIN VOLUNTEER]}. */
    private static Set<String> groups(String claim) {
        return claim == null ? Set.of()
                : Set.copyOf(Arrays.stream(claim.split("[\\[\\],\\s]+")).distinct().toList());
    }
}
