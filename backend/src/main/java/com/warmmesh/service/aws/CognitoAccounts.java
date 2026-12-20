package com.warmmesh.service.aws;

import com.warmmesh.model.Role;
import com.warmmesh.service.AccountDirectory;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.services.cognitoidentityprovider.CognitoIdentityProviderClient;
import software.amazon.awssdk.services.cognitoidentityprovider.model.AttributeType;
import software.amazon.awssdk.services.cognitoidentityprovider.model.UserNotFoundException;

import java.util.Map;
import java.util.stream.Collectors;

/** The accounts in the Cognito user pool. The client is created on first use, to keep cold starts short. */
public final class CognitoAccounts implements AccountDirectory {

    private final String userPoolId;
    private CognitoIdentityProviderClient client;

    public CognitoAccounts(String userPoolId) {
        this.userPoolId = userPoolId;
    }

    /** In a pool that signs in by email, the user name is the same as the {@code sub} in the token. */
    @Override
    public Account find(String userId) {
        return account(attributes(userId));
    }

    /** The pool signs in by email, so it also accepts an address as the user name. */
    @Override
    public Account findByEmail(String email) {
        try {
            Map<String, String> attributes = attributes(email);
            return "true".equals(attributes.get("email_verified")) ? account(attributes) : null;
        } catch (UserNotFoundException e) {
            return null;
        }
    }

    private Map<String, String> attributes(String username) {
        return client().adminGetUser(r -> r.userPoolId(userPoolId).username(username)).userAttributes().stream()
                .collect(Collectors.toMap(AttributeType::name, AttributeType::value));
    }

    private static Account account(Map<String, String> attributes) {
        String email = attributes.get("email");
        return new Account(attributes.get("sub"), attributes.getOrDefault("name", email), email);
    }

    @Override
    public void grant(String userId, Role role) {
        client().adminAddUserToGroup(r -> r.userPoolId(userPoolId).username(userId).groupName(role.name()));
    }

    private synchronized CognitoIdentityProviderClient client() {
        if (client == null) {
            client = CognitoIdentityProviderClient.builder()
                    .httpClientBuilder(UrlConnectionHttpClient.builder()).build();
        }
        return client;
    }
}
